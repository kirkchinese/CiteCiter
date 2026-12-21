import { n as SERVICE } from "./host-protocol.js";
import { join } from "node:path";
import z from "@deepseek-ai/schemastery";
import { SessionId, checkSessionLog, interruptedTurnClosers } from "@deepseek-ai/dsh-session";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { installModelSelection } from "@deepseek-ai/dsh-agent";
import { setSandboxMode } from "@deepseek-ai/dsh-sandbox-policy";
import { HarnessError } from "@deepseek-ai/dsh-error";
import { ReadonlyArraySessionData, SESSION_DATA_SERVICE_UNAVAILABLE } from "@deepseek-ai/dsh-session-data";
import * as JsonlSessionPersistence from "@deepseek-ai/dsh-session-persistence-jsonl";

//#region .build/host/host/config.js
/** Host configuration of the Citer row (see `cordis.patch.yml`). */
/** Loader schema of the Citer row. */
const Config = z.object({
	root: z.string().required().description("Citer data root; Topic logs live in its topics folder."),
	residencyGraceMs: z.natural().default(3e4).description("Milliseconds a Topic stays resident after its last tab closed.")
});
/**
* Root of the private Topic JSONL backend.
* @param root - Citer's data root.
* @returns `<root>/topics`.
*/
function topicsRoot(root) {
	return join(root, "topics");
}

//#endregion
//#region .build/host/host/residency.js
/**
* Residency of Topic agents. A Topic is resident while a lease holds it (an open tab's `attach` stream) or a turn
* runs; otherwise it is disposed after a grace period and lives only in Citer's root until the next lease restores it.
* The module is free of DSH imports: the Host supplies agent start/stop through {@link ResidencyDriver}.
*/
/** Error of a lease requested after {@link TopicResidency.close}. */
var ResidencyClosedError = class extends Error {
	name = "ResidencyClosedError";
};
function isAbort(error) {
	return error instanceof Error && error.name === "AbortError";
}
/** Lease-counted residency of every Topic agent one Host instance owns. */
var TopicResidency = class {
	#driver;
	#graceMs;
	#entries = /* @__PURE__ */ new Map();
	#closed = false;
	/**
	* @param driver - agent operations.
	* @param graceMs - delay before an unleased, idle agent is disposed; 0 disposes at once.
	*/
	constructor(driver, graceMs) {
		this.#driver = driver;
		this.#graceMs = graceMs;
	}
	/**
	* Hold a Topic resident, restoring it when cold. Concurrent leases share one restore.
	* @param topicId - Topic to hold.
	* @param signal - lease lifetime; an abort before the agent is resident rejects and holds nothing.
	* @returns the lease; release it when the holder goes away.
	*/
	async acquire(topicId, signal) {
		if (this.#closed) throw new ResidencyClosedError("Topic residency is closed");
		const entry = this.#entry(topicId);
		entry.leases++;
		this.#cancelGrace(entry);
		let released = false;
		const release = () => {
			if (released) return;
			released = true;
			entry.leases--;
			this.#settle(topicId, entry);
		};
		try {
			const { handle, restored } = await this.#resident(topicId, entry, signal);
			return {
				handle,
				restored,
				release
			};
		} catch (error) {
			release();
			throw error;
		}
	}
	/**
	* Take over an agent created elsewhere (a new Topic); without a lease it is disposed after the grace period.
	* @param topicId - the new Topic.
	* @param handle - its resident agent.
	*/
	adopt(topicId, handle) {
		const entry = this.#entry(topicId);
		if (entry.handle !== void 0 || entry.starting !== void 0) throw new Error(`Topic "${topicId}" is already resident`);
		entry.handle = handle;
		this.#settle(topicId, entry);
	}
	/**
	* Re-evaluate one Topic after its agent started or finished a turn.
	* @param topicId - the Topic whose agent status changed.
	*/
	statusChanged(topicId) {
		const entry = this.#entries.get(topicId);
		if (entry !== void 0) this.#settle(topicId, entry);
	}
	/**
	* Resident agent of a Topic.
	* @param topicId - Topic id.
	* @returns the handle, or `undefined` while cold, starting or stopping.
	*/
	get(topicId) {
		return this.#entries.get(topicId)?.handle;
	}
	/** Number of Topics with an entry (resident, starting, stopping or leased). */
	get size() {
		return this.#entries.size;
	}
	/** Refuse new leases and dispose every resident agent. */
	async close() {
		this.#closed = true;
		await Promise.all([...this.#entries].map(async ([topicId, entry]) => {
			this.#cancelGrace(entry);
			if (entry.starting !== void 0) await entry.starting.catch((_startFailed) => {});
			await this.#stop(topicId, entry);
			if (entry.stopping !== void 0) await entry.stopping;
		}));
	}
	#entry(topicId) {
		let entry = this.#entries.get(topicId);
		if (entry === void 0) {
			entry = {
				handle: void 0,
				starting: void 0,
				stopping: void 0,
				leases: 0,
				cancelGrace: void 0
			};
			this.#entries.set(topicId, entry);
		}
		return entry;
	}
	async #resident(topicId, entry, signal) {
		for (;;) {
			signal.throwIfAborted();
			if (entry.stopping !== void 0) {
				await entry.stopping;
				continue;
			}
			if (entry.handle !== void 0) return {
				handle: entry.handle,
				restored: false
			};
			if (entry.starting !== void 0) try {
				return {
					handle: await entry.starting,
					restored: false
				};
			} catch (error) {
				if (signal.aborted || !isAbort(error)) throw error;
				continue;
			}
			const starting = this.#driver.start(topicId, signal);
			entry.starting = starting;
			try {
				const handle = await starting;
				entry.handle = handle;
				return {
					handle,
					restored: true
				};
			} finally {
				if (entry.starting === starting) entry.starting = void 0;
			}
		}
	}
	#cancelGrace(entry) {
		entry.cancelGrace?.();
		entry.cancelGrace = void 0;
	}
	/** Dispose an unleased idle agent after the grace period, and forget an entry that holds nothing. */
	#settle(topicId, entry) {
		this.#cancelGrace(entry);
		if (entry.leases > 0 || entry.starting !== void 0 || entry.stopping !== void 0) return;
		const handle = entry.handle;
		if (handle === void 0) {
			this.#entries.delete(topicId);
			return;
		}
		if (this.#driver.running(handle)) return;
		if (this.#graceMs === 0 || this.#closed) {
			this.#stop(topicId, entry);
			return;
		}
		entry.cancelGrace = this.#driver.schedule(() => {
			entry.cancelGrace = void 0;
			if (entry.leases === 0 && entry.handle === handle && !this.#driver.running(handle)) this.#stop(topicId, entry);
		}, this.#graceMs);
	}
	async #stop(topicId, entry) {
		this.#cancelGrace(entry);
		const handle = entry.handle;
		if (handle === void 0) return;
		entry.handle = void 0;
		const stopping = this.#driver.stop(topicId, handle).catch((error) => {
			this.#driver.stopFailed(topicId, error);
		});
		entry.stopping = stopping;
		await stopping;
		if (entry.stopping === stopping) entry.stopping = void 0;
		if (entry.leases === 0 && entry.handle === void 0 && entry.starting === void 0 && this.#entries.get(topicId) === entry) this.#entries.delete(topicId);
	}
};

//#endregion
//#region .build/host/host/topic-agent.js
/**
* Follow the host default model until the Topic records its own selection, as the host session controller does.
* @param ctx - context that injects `agentDefaultModel`.
* @returns live agent options.
*/
function topicAgentOptions(ctx) {
	const defaults = ctx.agentDefaultModel;
	return {
		get provider() {
			return defaults.currentSelection().provider;
		},
		get model() {
			return defaults.currentSelection().model;
		},
		get reasoningEffort() {
			return defaults.currentSelection().reasoningEffort;
		}
	};
}
/**
* Compose a Topic agent: model selection, the agent preset its header records, the read-only default and status
* reporting. Citer tools and prompt sections are added here by the Topic runtime.
* @param ctx - context that injects `agentPresets`.
* @param options - fresh flag and status callback.
* @returns the `createFromData` setup.
*/
function topicAgentSetup(ctx, options) {
	return async (agentCtx, agent) => {
		installModelSelection(agentCtx);
		const preset = agent.session.header.agentPreset;
		if (preset !== void 0) await ctx.agentPresets.mount(agentCtx, preset);
		if (options.fresh) setSandboxMode(agent.session, "read-only");
		agentCtx.on("agent/status", () => {
			options.statusChanged();
		});
	};
}

//#endregion
//#region .build/host/host/topic-catalog.js
/** In-memory Topic rows grouped by source Session. */
var TopicCatalog = class {
	#rows = /* @__PURE__ */ new Map();
	#active = /* @__PURE__ */ new Map();
	#listeners = /* @__PURE__ */ new Set();
	/**
	* Insert or replace one row.
	* @param topic - the complete row.
	*/
	upsert(topic) {
		const previous = this.#rows.get(topic.topicId);
		if (previous !== void 0 && previous.sourceId !== topic.sourceId) throw new Error(`Topic "${topic.topicId}" cannot move to another source`);
		this.#rows.set(topic.topicId, topic);
		this.#emit({
			type: "upsert",
			topic,
			previous
		});
	}
	/**
	* Remove one row; the source's active Topic is cleared when it was this one.
	* @param topicId - Topic to forget.
	*/
	remove(topicId) {
		const topic = this.#rows.get(topicId);
		if (topic === void 0) return;
		this.#rows.delete(topicId);
		if (this.#active.get(topic.sourceId) === topicId) this.setActive(topic.sourceId, null);
		this.#emit({
			type: "remove",
			topic
		});
	}
	/**
	* Choose the Topic that `prepare({ target: 'active' })` reuses for a source.
	* @param sourceId - source Session.
	* @param topicId - a Topic of that source, or `null` for none.
	*/
	setActive(sourceId, topicId) {
		if (topicId !== null && this.#rows.get(topicId)?.sourceId !== sourceId) throw new Error(`Topic "${topicId}" does not belong to "${sourceId}"`);
		if ((this.#active.get(sourceId) ?? null) === topicId) return;
		if (topicId === null) this.#active.delete(sourceId);
		else this.#active.set(sourceId, topicId);
		this.#emit({
			type: "active",
			sourceId,
			topicId
		});
	}
	/**
	* One row.
	* @param topicId - Topic id.
	* @returns the row, or `undefined` when unknown.
	*/
	get(topicId) {
		return this.#rows.get(topicId);
	}
	/**
	* Rows of one source.
	* @param sourceId - source Session.
	* @param includeArchived - whether archived Topics are listed.
	* @returns the matching rows in insertion order.
	*/
	list(sourceId, includeArchived) {
		return [...this.#rows.values()].filter((topic) => topic.sourceId === sourceId && (includeArchived || !topic.archived));
	}
	/**
	* Follow one source: a baseline, then one frame per change, until `signal` aborts.
	* @param input - source and archive filter.
	* @param signal - stream lifetime.
	* @yields `baseline`, then `upsert`, `remove` and `active` frames.
	*/
	async *follow(input, signal) {
		const visible = (topic) => topic.sourceId === input.sourceId && (input.includeArchived || !topic.archived);
		const queue = [];
		let wake;
		const push = (frame) => {
			queue.push(frame);
			wake?.();
		};
		const listener = (change) => {
			switch (change.type) {
				case "upsert":
					if (visible(change.topic)) push({
						type: "upsert",
						topic: change.topic
					});
					else if (change.previous !== void 0 && visible(change.previous)) push({
						type: "remove",
						topicId: change.topic.topicId
					});
					return;
				case "remove":
					if (visible(change.topic)) push({
						type: "remove",
						topicId: change.topic.topicId
					});
					return;
				case "active": if (change.sourceId === input.sourceId) push({
					type: "active",
					topicId: change.topicId
				});
			}
		};
		const aborted = () => {
			wake?.();
		};
		this.#listeners.add(listener);
		signal.addEventListener("abort", aborted, { once: true });
		try {
			yield {
				type: "baseline",
				topics: this.list(input.sourceId, input.includeArchived),
				activeTopicId: this.#active.get(input.sourceId) ?? null
			};
			while (!signal.aborted) {
				const frame = queue.shift();
				if (frame !== void 0) {
					yield frame;
					continue;
				}
				await new Promise((resolve) => {
					wake = resolve;
				});
				wake = void 0;
			}
		} finally {
			this.#listeners.delete(listener);
			signal.removeEventListener("abort", aborted);
		}
	}
	#emit(change) {
		for (const listener of [...this.#listeners]) listener(change);
	}
};

//#endregion
//#region .build/host/host/topic-session-data.js
/**
* Host adaptation: Topic Session data. Events stay in memory and are stored through one write handle of Citer's
* private JSONL backend, while state reads go to the HOST `sessionData` service the data is bound to, so every
* host-registered State and projection serves the Topic. Mirrors `@deepseek-ai/dsh-session-data-persisted`
* (`createData`/`openWrite`, `flush`/`close`) without its fork, which would store through the host root.
*/
/** Writable Topic data owning one write handle of Citer's backend. */
var TopicSessionData = class extends ReadonlyArraySessionData {
	#handle;
	#storedCount;
	#queue = Promise.resolve();
	#closing;
	/**
	* @param log - validated log; the data takes ownership of `log.events`.
	* @param service - the HOST `sessionData` service whose State Map serves this data.
	* @param handle - owned write handle of Citer's backend, released by {@link close}.
	* @param storedCount - number of leading events the handle already stores.
	*/
	constructor(log, service, handle, storedCount) {
		super(log, service);
		this.#handle = handle;
		this.#storedCount = storedCount;
	}
	get writable() {
		return true;
	}
	/**
	* Store the buffered prefix the handle has not received (construction and resume markers). The Agent Loop calls
	* this before store entry; later events reach the handle through the backend's `session/event` route.
	*/
	flush() {
		return this.#serial(async () => {
			const suffix = this.events.slice(this.#storedCount);
			if (suffix.length > 0) await this.#handle.append(suffix);
			this.#storedCount += suffix.length;
		});
	}
	close() {
		return this.#closing ??= this.#serial(() => this.#handle.close());
	}
	/** Topics never fork through the host `sessionData` service: its `create` would store in the host root. */
	fork(_childId, _options) {
		return Promise.reject(new HarnessError(`Topic "${this.header.id}" does not fork`, SESSION_DATA_SERVICE_UNAVAILABLE));
	}
	#serial(operation) {
		const run = this.#queue.then(operation);
		this.#queue = run.then(() => void 0, () => void 0);
		return run;
	}
};
/**
* Open a stored Topic for writing: read it, close an interrupted final turn, and store the closers.
* @param persistence - Citer's backend.
* @param service - the host `sessionData` service.
* @param id - stored Topic Session id.
* @param signal - optional cancellation.
* @returns writable data owning the write handle, and the number of closers written.
*/
async function openTopicData(persistence, service, id, signal) {
	const handle = await persistence.open(id, "write", signal === void 0 ? {} : { signal });
	try {
		const read = await handle.read(0, void 0, signal === void 0 ? {} : { signal });
		signal?.throwIfAborted();
		const closers = interruptedTurnClosers(read.events);
		const log = checkSessionLog(id, structuredClone(handle.header), [...read.events, ...closers], handle.inheritedEventCount, read.eventState);
		if (closers.length > 0) await handle.append(closers);
		return {
			data: new TopicSessionData(log, service, handle, log.events.length),
			closers: closers.length
		};
	} catch (error) {
		await handle.close().catch((_closeError) => {});
		throw error;
	}
}

//#endregion
//#region .build/host/host/remote.js
var __runInitializers = void 0 && (void 0).__runInitializers || function(thisArg, initializers, value) {
	var useValue = arguments.length > 2;
	for (var i = 0; i < initializers.length; i++) value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
	return useValue ? value : void 0;
};
var __esDecorate = void 0 && (void 0).__esDecorate || function(ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
	function accept(f) {
		if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected");
		return f;
	}
	var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
	var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
	var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
	var _, done = false;
	for (var i = decorators.length - 1; i >= 0; i--) {
		var context = {};
		for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
		for (var p in contextIn.access) context.access[p] = contextIn.access[p];
		context.addInitializer = function(f) {
			if (done) throw new TypeError("Cannot add initializers after decoration has completed");
			extraInitializers.push(accept(f || null));
		};
		var result = (0, decorators[i])(kind === "accessor" ? {
			get: descriptor.get,
			set: descriptor.set
		} : descriptor[key], context);
		if (kind === "accessor") {
			if (result === void 0) continue;
			if (result === null || typeof result !== "object") throw new TypeError("Object expected");
			if (_ = accept(result.get)) descriptor.get = _;
			if (_ = accept(result.set)) descriptor.set = _;
			if (_ = accept(result.init)) initializers.unshift(_);
		} else if (_ = accept(result)) {
			if (kind === "field") initializers.unshift(_);
			else descriptor[key] = _;
		}
	}
	if (target) Object.defineProperty(target, contextIn.name, descriptor);
	done = true;
};
/**
* Reject a method the Topic runtime has not implemented yet.
* @param method - method name.
* @returns a rejected promise.
*/
function notImplemented(method) {
	return Promise.reject(/* @__PURE__ */ new Error(`citeciter.${method} is not implemented`));
}
/**
* Resolve when `signal` aborts.
* @param signal - stream lifetime.
* @returns a promise that settles on abort.
*/
function aborted(signal) {
	return new Promise((resolve) => {
		if (signal.aborted) resolve();
		else signal.addEventListener("abort", () => {
			resolve();
		}, { once: true });
	});
}
/** Remote service owning every Topic agent this Host instance restores. */
let CiteciterRemote = (() => {
	let _classSuper = TypertRemoteService;
	let _instanceExtraInitializers = [];
	let _topics_decorators;
	let _prepare_decorators;
	let _attach_decorators;
	let _deliver_decorators;
	let _rename_decorators;
	let _archive_decorators;
	let _delete_decorators;
	return class CiteciterRemote extends _classSuper {
		static {
			const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
			_topics_decorators = [Remote({
				name: "topics",
				mode: "stream"
			})];
			_prepare_decorators = [Remote("prepare")];
			_attach_decorators = [Remote({
				name: "attach",
				mode: "stream"
			})];
			_deliver_decorators = [Remote("deliver")];
			_rename_decorators = [Remote("rename")];
			_archive_decorators = [Remote("archive")];
			_delete_decorators = [Remote("delete")];
			__esDecorate(this, null, _topics_decorators, {
				kind: "method",
				name: "topics",
				static: false,
				private: false,
				access: {
					has: (obj) => "topics" in obj,
					get: (obj) => obj.topics
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _prepare_decorators, {
				kind: "method",
				name: "prepare",
				static: false,
				private: false,
				access: {
					has: (obj) => "prepare" in obj,
					get: (obj) => obj.prepare
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _attach_decorators, {
				kind: "method",
				name: "attach",
				static: false,
				private: false,
				access: {
					has: (obj) => "attach" in obj,
					get: (obj) => obj.attach
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _deliver_decorators, {
				kind: "method",
				name: "deliver",
				static: false,
				private: false,
				access: {
					has: (obj) => "deliver" in obj,
					get: (obj) => obj.deliver
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _rename_decorators, {
				kind: "method",
				name: "rename",
				static: false,
				private: false,
				access: {
					has: (obj) => "rename" in obj,
					get: (obj) => obj.rename
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _archive_decorators, {
				kind: "method",
				name: "archive",
				static: false,
				private: false,
				access: {
					has: (obj) => "archive" in obj,
					get: (obj) => obj.archive
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _delete_decorators, {
				kind: "method",
				name: "delete",
				static: false,
				private: false,
				access: {
					has: (obj) => "delete" in obj,
					get: (obj) => obj.delete
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			if (_metadata) Object.defineProperty(this, Symbol.metadata, {
				enumerable: true,
				configurable: true,
				writable: true,
				value: _metadata
			});
		}
		static inject = [
			"agents",
			"sessionData",
			"sessionPersistence",
			"agentPresets",
			"agentDefaultModel"
		];
		catalog = (__runInitializers(this, _instanceExtraInitializers), new TopicCatalog());
		residency;
		/**
		* @param ctx - context inside the private persistence domain.
		* @param config - validated row configuration.
		*/
		constructor(ctx, config) {
			super(ctx, SERVICE);
			this.residency = new TopicResidency({
				start: (topicId, signal) => this.restore(topicId, signal),
				stop: (_topicId, handle) => handle.dispose(),
				running: (handle) => handle.agent.status === "running",
				schedule: (callback, delayMs) => {
					const timer = setTimeout(callback, delayMs);
					timer.unref();
					return () => {
						clearTimeout(timer);
					};
				},
				stopFailed: (topicId, error) => {
					ctx.logger.warn("disposing Topic %s failed: %s", topicId, error);
				}
			}, config.residencyGraceMs);
			ctx.effect(() => () => this.residency.close(), "citeciter: resident Topics");
		}
		/**
		* Topic list of one source Session.
		* @param input - source and archive filter.
		* @param signal - stream lifetime.
		* @yields a baseline, then one frame per change.
		*/
		async *topics(input, signal) {
			yield* this.catalog.follow(input, signal);
		}
		/** Find or create the Topic a draft goes to. */
		prepare(_input, _signal) {
			return notImplemented("prepare");
		}
		/**
		* Residency lease: the Topic agent stays resident while the stream is open, and is restored when cold.
		* @param input - the Topic to hold.
		* @param signal - lease lifetime; closing the stream releases the lease.
		* @yields `ready` once the agent is resident.
		*/
		async *attach(input, signal) {
			const lease = await this.residency.acquire(input.topicId, signal);
			try {
				yield {
					type: "ready",
					topicId: input.topicId,
					restored: lease.restored
				};
				await aborted(signal);
			} finally {
				lease.release();
			}
		}
		/** Run an explicit preset action in a Topic. */
		deliver(_input, _signal) {
			return notImplemented("deliver");
		}
		/** Rename a Topic. */
		rename(_input, _signal) {
			return notImplemented("rename");
		}
		/** Archive or restore a Topic. */
		archive(_input, _signal) {
			return notImplemented("archive");
		}
		/** Delete a Topic's Citer-owned files. */
		delete(_input, _signal) {
			return notImplemented("delete");
		}
		/** Restore a cold Topic from Citer's root onto the host runtime. */
		async restore(topicId, signal) {
			const id = SessionId(topicId);
			const { data } = await openTopicData(this.ctx.sessionPersistence, this.ctx.sessionData, id, signal);
			try {
				return await this.ctx.agents.createFromData(data, {
					mode: "restore",
					agentOptions: topicAgentOptions(this.ctx),
					setup: topicAgentSetup(this.ctx, {
						fresh: false,
						statusChanged: () => {
							this.residency.statusChanged(topicId);
						}
					})
				});
			} catch (error) {
				await data.close().catch((_closeFailed) => {});
				throw error;
			}
		}
	};
})();

//#endregion
//#region .build/host/host/topic-persistence.js
/**
* Mount the private backend and run `body` inside its domain once the backend is ready.
* Topic logs stay uncompressed so they remain readable for migration and support.
* @param ctx - plugin context; the domain and everything in it are released with it.
* @param root - directory of the Topic logs.
* @param body - registers the plugin parts that must store through the private backend.
*/
function mountTopicPersistence(ctx, root, body) {
	const domain = ctx.isolate("sessionPersistence");
	domain.plugin(JsonlSessionPersistence, {
		root,
		compression: "none",
		listConcurrency: 3
	});
	domain.inject(["sessionPersistence"], body);
}

//#endregion
//#region .build/host/host/index.js
/** Plugin label. */
const name = "citeciter";
/**
* Mount the private Topic backend, then the Remote service inside its domain.
* @param ctx - plugin context.
* @param config - validated row configuration.
*/
function apply(ctx, config) {
	mountTopicPersistence(ctx, topicsRoot(config.root), (scope) => {
		scope.plugin(CiteciterRemote, config);
	});
}

//#endregion
export { Config, apply, name };
