// A dropped connection (Wi-Fi, a locked phone) is answered with new tries: the server knows this browser by its token and gives
// back the team and the money. Only a kick ends it for good; after several minutes of silence it waits for the player to come back.
const later = ms => new Promise(r => setTimeout(r, ms));
export const RECONNECT_TRIES = 40;
// The server sends many snapshots a second. A connection that has said nothing for this long is dead, even if the browser
// never heard it close: a phone that slept or changed Wi-Fi keeps such a socket "open" for minutes.
export const STALL_MS = 3000;

export function stalled({ now, lastMessageAt, graceUntil, hidden }) {
  return !hidden && now >= graceUntil && now - lastMessageAt > STALL_MS;
}

// connect(): a new connection or a rejection (a kick has `reason: 'kicked'`). onLost() when the tries begin, onBack(connection)
// when one worked, onGiveUp(text) when none will be made any more. retry() starts again after giving up, unless it was a kick.
export function createReconnect({ connect, onLost, onBack, onGiveUp, finalText, maxTries = RECONNECT_TRIES, wait = later }) {
  let tries = null;                                   // null: connected, a number: trying, Infinity: given up
  let final = false;                                  // sent away by the host: no retry
  function giveUp(text, { final: isFinal = false } = {}) { tries = Infinity; final = isFinal; onGiveUp(text); }
  async function start() {
    if (tries !== null) return;
    tries = 0; onLost();
    while (tries < maxTries) {
      await wait(Math.min(500 * 2 ** tries, 4000)); tries++;
      try { const c = await connect(); tries = null; onBack(c); return; }
      catch (err) { if (err.reason === 'kicked') return giveUp(err.message, { final: true }); }
    }
    giveUp(finalText);
  }
  async function retry() {
    if (tries !== Infinity || final) return false;
    tries = null; await start(); return true;
  }
  return { start, retry, giveUp, get tries() { return tries; } };
}
