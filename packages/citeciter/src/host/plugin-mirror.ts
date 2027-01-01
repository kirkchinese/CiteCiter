/**
 * Host adaptation: a second instance of a host plugin inside Citer's persistence domain. Some DSH plugins find a
 * conversation only through `sessionPersistence`, which at the host root cannot see a Topic's log. While the host's row
 * of such a plugin is active, the same plugin runs again in Citer's domain with that row's configuration, in a realm of
 * its own, so it never replaces or meets the host's service of that name. Nothing runs while the row is absent.
 */
import type { Context } from '@deepseek-ai/cordis'

/** `FiberState.ACTIVE` of Cordis, a `const enum` that erasable TypeScript cannot read. */
const ACTIVE = 2

/** The parts of a running fiber this module reads. */
interface FiberView { readonly state: number; readonly effectiveConfig: unknown; readonly entry?: EntryView | undefined }

/** The parts of a loader entry this module reads; another plugin owns it, so each field is checked before use. */
interface EntryView {
  readonly options: { readonly name?: unknown }
  readonly fiber?: FiberView | undefined
  readonly moduleNamespace?: unknown
}

/** The parts of the host's plugin loader this module reads. */
interface LoaderView {
  entries(): Iterable<EntryView>
  unwrapExports(exports: unknown): unknown
}

/** Citer's instance of one host plugin. */
export interface PluginMirror {
  /** Whether Citer's instance is running, because the host's row is active. */
  readonly running: boolean
  /**
   * Bring Citer's instance in step with the host's row. A restart for new configuration publishes the configuration
   * after its last state change, so a request calls this before it uses the instance.
   */
  sync(): Promise<void>
  /** @returns the service Citer's instance provides, while it runs. */
  service(): unknown
}

function loaderOf(ctx: Context): LoaderView | undefined {
  const loader = ctx.get('loader') as Partial<LoaderView> | undefined
  return typeof loader?.entries === 'function' && typeof loader.unwrapExports === 'function' ? loader as LoaderView : undefined
}

function activeEntry(loader: LoaderView | undefined, name: string): EntryView | undefined {
  if (loader === undefined) return undefined
  for (const entry of loader.entries()) if (entry.options.name === name && entry.fiber?.state === ACTIVE) return entry
  return undefined
}

/**
 * The configuration of the host's active row of a package.
 * @param ctx - any context of the host.
 * @param name - package of the row.
 * @returns the row's effective configuration, or `undefined` while no such row is active.
 */
export function activeConfig(ctx: Context, name: string): unknown {
  return activeEntry(loaderOf(ctx), name)?.fiber?.effectiveConfig
}

/**
 * Follow the host's row of a package and keep Citer's instance of it in step.
 * @param ctx - context inside Citer's persistence domain; Citer's instance and its listener are released with it.
 * @param name - package of the host's row.
 * @param service - name of the service the plugin provides; it gets a realm of its own.
 * @returns Citer's instance.
 */
export function mirrorPlugin(ctx: Context, name: string, service: string): PluginMirror {
  const domain = ctx.isolate(service)
  let mirrored: { source: FiberView; config: unknown; fiber: { dispose(): Promise<unknown> } } | undefined
  let queued = false
  // Steps run one after another, so an old instance has left before the next one registers the service name.
  let steps: Promise<void> = Promise.resolve()

  const step = async (): Promise<void> => {
    const entry = activeEntry(loaderOf(ctx), name)
    const source = entry?.fiber
    if (mirrored !== undefined && (mirrored.source !== source || mirrored.config !== source?.effectiveConfig)) {
      const old = mirrored
      mirrored = undefined
      await old.fiber.dispose()
    }
    if (ctx.fiber.uid === null || entry === undefined || source === undefined || mirrored !== undefined) return
    const plugin = loaderOf(ctx)?.unwrapExports(entry.moduleNamespace)
    if (typeof plugin !== 'function') return
    const fiber = domain.plugin(plugin as never, source.effectiveConfig as never)
    mirrored = { source, config: source.effectiveConfig, fiber }
    await fiber
  }
  const sync = (): Promise<void> => {
    queued = false
    return steps = steps.then(step).catch((error: unknown) => { ctx.logger.warn('citeciter: could not mirror %s: %s', name, String(error)) })
  }
  // State changes of any fiber arrive here; only the mirrored row matters, and the check runs once per microtask.
  ctx.on('internal/status', (fiber) => {
    if ((fiber as unknown as FiberView).entry?.options.name !== name || queued) return
    queued = true
    queueMicrotask(() => { void sync() })
  })
  void sync()

  return {
    get running() { return mirrored !== undefined && domain.get(service) !== undefined },
    sync,
    service: () => mirrored === undefined ? undefined : domain.get(service),
  }
}
