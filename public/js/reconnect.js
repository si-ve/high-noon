// A dropped connection (Wi-Fi, a locked phone) is answered with new tries: the server knows this browser by its token and gives
// back the team and the money. Only a kick ends it for good; after several minutes of silence it waits for the player to come back.
const later = ms => new Promise(r => setTimeout(r, ms));
export const RECONNECT_TRIES = 40;
// The server sends many snapshots a second. A connection that has said nothing for this long is dead, even if the browser
// never heard it close: a phone that slept or changed Wi-Fi keeps such a socket "open" for minutes.
export const STALL_MS = 3000;

// `lastCheckAt`: when this check last ran. A page whose own timer ran seconds late was blocked, and the messages that arrived
// meanwhile are still waiting in its queue, so its silence proves nothing.
export function stalled({ now, lastMessageAt, graceUntil, hidden, lastCheckAt }) {
  if (lastCheckAt !== undefined && now - lastCheckAt > STALL_MS / 2) return false;
  return !hidden && now >= graceUntil && now - lastMessageAt > STALL_MS;
}

// The server was updated while this page stayed open: old code against a new server. `reloadedFor` is the version the page was last
// reloaded for; if that did not help, once is enough.
export const outdated = (mine, theirs, reloadedFor) => !!mine && !!theirs && mine !== theirs && theirs !== reloadedFor;

// A phone on Wi-Fi comes back within a second or two, so the pauses stay short; a LAN needs no slow backoff.
export const PAUSE_FIRST_MS = 300, PAUSE_MAX_MS = 1500;
// How long one try may wait for the server's welcome (the first join still waits longer, see net.js).
export const RECONNECT_TRY_MS = 3500;
// A try younger than this is left alone when several wake-up events arrive together (visible, online, pageshow).
export const FRESH_TRY_MS = 800;

// connect({ signal }): a new connection or a rejection (a kick has `reason: 'kicked'`; a try stopped through the signal has
// `reason: 'aborted'`). onLost() when the tries begin, onTry(n) before each, onBack(connection) when one worked, onGiveUp(text) when none will be made
// any more. retry() starts again after giving up, unless it was a kick. nudge(): "the network may be back, try now": it
// cuts the pause short and stops a try that hangs, so waking the phone does not wait for a timer.
export function createReconnect({ connect, onLost, onTry = () => {}, onBack, onGiveUp, finalText, maxTries = RECONNECT_TRIES, wait = later, now = () => Date.now() }) {
  let tries = null;                                   // null: connected, a number: trying, Infinity: given up
  let final = false;                                  // sent away by the host: no retry
  let wake = null;                                    // ends the pause that is running
  let attempt = null;                                 // the try that is running: { ctl, at }
  function giveUp(text, { final: isFinal = false } = {}) { tries = Infinity; final = isFinal; onGiveUp(text); }
  const pause = ms => new Promise(resolve => { wake = resolve; wait(ms).then(resolve, resolve); }).finally(() => { wake = null; });
  async function start() {
    if (tries !== null) return;
    tries = 0; onLost();
    let skipPause = false;
    while (tries < maxTries) {
      if (!skipPause) await pause(Math.min(PAUSE_FIRST_MS * 2 ** tries, PAUSE_MAX_MS));
      skipPause = false; tries++; onTry(tries);
      const ctl = new AbortController(); attempt = { ctl, at: now() };
      try { const c = await connect({ signal: ctl.signal }); attempt = null; tries = null; onBack(c); return; }
      catch (err) {
        attempt = null;
        if (err.reason === 'kicked') return giveUp(err.message, { final: true });
        if (err.reason === 'aborted') { tries--; skipPause = true; }          // stopped on purpose: not a failure, and no waiting
      }
    }
    giveUp(finalText);
  }
  async function retry() {
    if (tries !== Infinity || final) return false;
    tries = null; await start(); return true;
  }
  async function nudge() {
    if (tries === Infinity) return retry();
    if (tries === null) return false;
    wake?.();
    if (attempt && now() - attempt.at > FRESH_TRY_MS) attempt.ctl.abort();
    return true;
  }
  return { start, retry, nudge, giveUp, get tries() { return tries; } };
}
