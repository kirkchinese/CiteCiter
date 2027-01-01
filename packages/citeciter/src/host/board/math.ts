/** The Host's math provider for board layout: MathJax, loaded as its own chunk on the first lecture. */
import { textMathProvider, type MathProvider } from '@citeciter/lecture-engine'

let loading: Promise<MathProvider> | null = null

/**
 * The math provider every Topic shares. MathJax stays out of the Host's startup path; when it cannot load, layout falls
 * back to the plain-text provider so lectures still work, and the failure is reported once.
 * @param warn - reports a load failure.
 * @returns the provider.
 */
export function hostMath(warn: (message: string) => void): Promise<MathProvider> {
  loading ??= import('@citeciter/lecture-engine/math').then(
    module => module.mathJaxProvider(),
    (error: unknown) => {
      warn(`MathJax failed to load, so board formulas fall back to plain text: ${error instanceof Error ? error.message : String(error)}`)
      return textMathProvider
    },
  )
  return loading
}
