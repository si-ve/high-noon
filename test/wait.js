// Waits until something is true instead of for a guessed number of milliseconds: quick on a fast machine, patient on a slow one.
export async function waitFor(check, { timeout = 5000, step = 5, what = 'the awaited condition' } = {}) {
  const until = Date.now() + timeout;
  for (;;) {
    const got = await check();
    if (got) return got;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise(r => setTimeout(r, step));
  }
}
