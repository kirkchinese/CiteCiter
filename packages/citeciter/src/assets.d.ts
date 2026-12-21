/** Modules the client build compiles from non-script files (see `scripts/client-bundle.ts`). */

/** CSS Module: local class names to their hashed names; the text reaches the page through bundle metadata. */
declare module '*.module.css' {
  const classes: Readonly<Record<string, string>>
  export default classes
}

/** Package asset: the browser reference of the content-revisioned file under `lib/assets/`. */
declare module '*.png' {
  const reference: string
  export default reference
}

declare module '*.svg' {
  const reference: string
  export default reference
}

declare module '*.woff2' {
  const reference: string
  export default reference
}

/** File text, such as a worker source built by a workspace package. Import it only from a lazy chunk. */
declare module '*?raw' {
  const text: string
  export default text
}
