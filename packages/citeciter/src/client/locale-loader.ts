import type { Context } from '@deepseek-ai/cordis'
import type { LocaleDictOf, LocaleKeysOf, LocaleNamespaceMap, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'

type Namespace = keyof LocaleNamespaceMap & string

/** Register on chunk resolution, before rendering. Multiple lazy seats may share the same namespace. */
export function lazyLocale<N extends Namespace, P extends Namespace = 'citeciter'>(ctx: Context, name: N, parent?: P) {
  let disposed = false
  let translate: TranslateNS<N | P> | undefined
  ctx.effect(() => () => { disposed = true }, `${name}: locale lifetime`)
  return (dictionaries: Record<'en' | 'zh', LocaleDictOf<N>>): TranslateNS<N | P> => {
    if (disposed) throw new Error(`${name} was unloaded`)
    if (translate) return translate
    ctx.effect(() => ctx.locale.register(name, dictionaries), `${name}: dictionary`)
    const common = ctx.locale.bind(parent ?? 'citeciter')
    const local = ctx.locale.bind(name)
    const own = (key: string): key is LocaleKeysOf<N> => Object.hasOwn(dictionaries.en, key)
    // TypeScript cannot subtract a generic key union from a concrete union in the fallback branch.
    translate = (key, params) => own(key) ? local(key, params) : common(key as LocaleKeysOf<P | 'citeciter'>, params)
    return translate
  }
}
