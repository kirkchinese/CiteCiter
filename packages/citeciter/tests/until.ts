/**
 * Wait until work the product does on its own shows, instead of a fixed time a busy disk can exceed. A read that fails counts
 * as "not yet". It counts tries, not time, because a PC in standby lets the clock run on. When the tries run out it returns
 * all the same: the assertion after it says what is missing.
 * @param check - what the test is about to assert.
 */
export async function until(check: () => unknown): Promise<void> {
  for (let i = 0; i < 1000; i++) {
    try { if (await check()) return } catch (_notYet: unknown) { /* e.g. the file does not exist yet */ }
    await new Promise(resolve => setTimeout(resolve, 10))
  }
}
