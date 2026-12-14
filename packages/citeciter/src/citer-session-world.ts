import type { Context, Fiber } from '@deepseek-ai/cordis'
import type { AgentHandle } from '@deepseek-ai/dsh-agent'
import type { Session } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-session-title'
import { CiterAgentRegistry } from './citer-agent-registry.ts'
import { createCiterSessionData, createCiterSessionStore } from './citer-session-store.ts'
import { loadHostAgentModules } from './host-agent-modules.ts'
import type { CiterSessionAccess } from './citer-session-access.ts'

/**
 * DSH starts automatic first-prompt titles only for sessions without a parent, and a
 * Topic's parent is its source session. When a Topic request starts while its title is
 * still the fallback, ask the registered provider once, as the host does for its own
 * sessions. Explicit renames are never replaced.
 */
const requestTopicTitles = {
  name: 'citeciter-topic-titles',
  inject: ['sessionTitle', 'sessions'],
  apply(ctx: Context) {
    const requested = new WeakSet<Session>()
    ctx.on('session/event', (session, event) => {
      if (event.type !== 'request/header' || requested.has(session)) return
      const title = ctx.sessionTitle.get(session)
      if (title !== undefined && title.source.kind !== 'fallback') return
      requested.add(session)
      ctx.sessionTitle.refresh(session).catch((error: unknown) => {
        ctx.logger.warn(`CiteCiter could not title Topic ${session.id}`, error)
      })
    })
  },
}

/** A Topic-owned DSH factory and JSONL backend; live conversation APIs stay shared, disk ownership does not. */
export class CiterSessionWorld {
  private fiber: Fiber | undefined
  private readonly started: Promise<Context>
  private disposal: Promise<void> | undefined
  private readonly handles = new Set<AgentHandle>()
  private release: (() => Promise<void>) | undefined
  private closing = false

  /** @param host - owning plugin context. @param root - verified Topic-owned JSONL directory. */
  constructor(host: Context, root: string, access: CiterSessionAccess) {
    this.started = this.start(host, root, access)
  }

  /** Wait for the isolated factory before creating or restoring a Topic. */
  context(): Promise<Context> { return this.started }

  /** Retain the native handle so Agents settle while their persistence listeners are still mounted. */
  async own(handle: AgentHandle): Promise<AgentHandle> {
    if (this.closing) {
      await handle.dispose()
      throw new Error('Citer Session world is closing')
    }
    let disposal: Promise<void> | undefined
    const owned: AgentHandle = {
      agent: handle.agent,
      dispose: () => disposal ??= handle.dispose().finally(() => { this.handles.delete(owned) }),
    }
    this.handles.add(owned)
    return owned
  }

  private async start(host: Context, root: string, access: CiterSessionAccess): Promise<Context> {
    const modules = await loadHostAgentModules()
    const ready = Promise.withResolvers<Context>()
    const base = host.isolate('agents').isolate('sessions').isolate('sessionTitle').isolate('agentLoop')
      .isolate('sessionPersistence').isolate('sessionData').isolate('settings').isolate('typert')
    const world = this
    this.release = host.effect(function* () {
      const fiber = world.fiber = base.plugin({
        name: 'citeciter-session-world',
        apply: async (ctx: Context) => {
          await ctx.plugin(CiterAgentRegistry, { registry: host.agents })
          await ctx.plugin(createCiterSessionStore(modules.SessionStore, access), { store: host.sessions })
          await ctx.plugin(modules.SessionPersistence, { root, compression: 'none' })
          await ctx.plugin(createCiterSessionData(modules.SessionData, host.sessionData))
          // Title writes require membership in the service's own SessionStore.
          // Resolve the class from this host so shared projection definitions
          // have exactly the installed official host's schema versions.
          await ctx.plugin(modules.SessionTitleService, {
            fallbackMaxWords: 5,
            fallbackMaxBytes: 40,
            maxTitleBytes: 80,
          })
          // The same first-prompt model provider and policy that dsh-base mounts for
          // host sessions, so Topics get summary titles; a user rename still pins the title.
          await ctx.plugin(modules.SessionTitleProvider, {
            targetWords: 5,
            targetCjkCharacters: 10,
            maxInputBytes: 4096,
            maxOutputTokens: 64,
            timeoutMs: 60000,
          })
          await ctx.plugin(requestTopicTitles)
          await ctx.plugin({
            name: 'citeciter-session-factory',
            inject: ['agents', 'sessionPersistence', 'sessionData', 'llm', 'sessions', 'sessionTitle', 'systemPrompt', 'tools', 'sessionProjections'],
            apply: async (services: Context) => {
              // Factory variables receive their own registration scope. Agents still
              // join the Host's standing preset and inherit its global variables.
              const scope = modules.createScope(services, {})
              services.effect(() => () => scope.dispose(), 'citeciter: factory registration scope')
              // The native Agent creates a child scope with no inject map. Carry
              // the explicitly injected owned store in that context view so its
              // publication boundary cannot fall back to a root Session API.
              // The store is traced to whichever context reads it, as a Host service
              // lookup would be: an Agent entering its Session then tags that Session's
              // events with the Agent's own scope, so DSH's Agent-scoped listeners
              // (such as the runtime-context "only when changed" dedupe) receive them.
              // A value traced once to this factory context would route them to
              // unscoped listeners only.
              const store: unknown = Reflect.get(services.sessions, Symbol.for('cordis.original')) ?? services.sessions
              const loopCtx = scope.ctx.extend({})
              Object.defineProperty(loopCtx, 'sessions', {
                configurable: true,
                get(this: Context) { return this.reflect.trace(store) },
              })
              await loopCtx.plugin(modules.AgentLoop, {})
              ready.resolve(services)
            },
          })
        },
      })
      // Yielding the child's disposer transfers it into this ordered effect.
      // Sibling teardown must not remove persistence before the final end-frame.
      let failure: unknown
      yield () => { if (failure !== undefined) throw failure }
      yield fiber.dispose
      yield async () => {
        world.closing = true
        const results = await Promise.allSettled([...world.handles].map(handle => handle.dispose()))
        const errors = results.flatMap(result => result.status === 'rejected' ? [result.reason] : [])
        if (errors.length > 0) failure = new AggregateError(errors, 'Citer Agent drain failed')
      }
    }, 'citeciter: drain Agents before Session services')
    try { await this.fiber; return await ready.promise }
    catch (error) { await this.release?.(); throw error }
  }

  /** Stop and drain all factory-owned Agents before the caller can delete this Topic's files. */
  dispose(): Promise<void> {
    return this.disposal ??= (async () => {
      await this.started.catch(() => undefined)
      await this.release?.()
      while (this.fiber?.inertia !== undefined) await this.fiber.inertia
    })()
  }
}
