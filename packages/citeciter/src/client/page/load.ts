/**
 * A bridge chunk with no dependencies: the entry script imports this one, so the long list of the shell's chunks lives
 * here and not in the budgeted entry script.
 */
export const loadShell = () => import('./shell.tsx')
