// Keeps a phone's screen on while you play: a phone that dims and sleeps drops the connection. Over HTTPS the browser has a lock
// for that. Over plain HTTP it does not, and a playing video does the job: silent, looping, and full size behind the game, because
// a browser ignores small or hidden ones. A lock is taken away whenever the page is hidden, so it is asked for again each time.
export function createWakeKeeper({ nav = navigator, doc = document, makeVideo = awakeVideo } = {}) {
  let wanted = false, lock = null, asking = false, video = null;
  async function hold() {
    if (!wanted || doc.hidden || asking || (lock && !lock.released)) return;
    asking = true;
    try { lock = nav.wakeLock ? await nav.wakeLock.request('screen') : null; } catch { lock = null; }      // refused: battery saver, for one
    asking = false;
    if (lock) { if (!wanted) letGo(); return; }
    try { video ??= makeVideo(); await video.play(); } catch { /* then the phone sleeps when it likes */ }
  }
  function letGo() { const l = lock; lock = null; l?.release?.()?.catch?.(() => {}); video?.pause(); }
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) hold(); });
  return { keep() { wanted = true; hold(); }, release() { wanted = false; letGo(); } };
}
function awakeVideo() {
  const v = document.createElement('video');
  Object.assign(v, { src: '/awake.webm', muted: true, loop: true, playsInline: true, id: 'awake' });
  v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
  document.body.prepend(v);
  return v;
}
