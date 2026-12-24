// The /check page: draws the town for a few seconds to see how fast this device is, times the host, and plays a
// sound on request. Nothing is sent anywhere else.
import { createRenderer } from './renderer.js';
import { createAudio } from './audio.js';
import { mapById } from '../../shared/maps.js';
import { preset } from './quality.js';
import { isTouchMode } from './touch.js';
import { judge } from './check-logic.js';

const $ = id => document.getElementById(id);
const WARMUP = 1500, MEASURE = 3000;

// Frames a second while the camera circles the town, or null if this browser cannot draw it.
function frameRate() {
  return new Promise(resolve => {
    let renderer;
    try {
      renderer = createRenderer($('game'));
      const touch = isTouchMode(location.search, matchMedia('(pointer: coarse)').matches), p = preset(touch ? 'medium' : 'high', { touch, dpr: window.devicePixelRatio || 1 });
      renderer.setResolution(p.ratio); renderer.setFancy(p.fancy); renderer.setLiveShadows(p.people); renderer.setPainted(p.art);
      renderer.buildMap(mapById('gulch'));
    } catch (err) { console.warn(err); resolve(null); return; }
    addEventListener('resize', () => renderer.resize());
    let from = null, last = null, frames = 0, angle = 0;
    function frame(now) {
      const dt = Math.min(0.1, (now - (last ?? now)) / 1000); last = now; angle += dt * 0.3;
      renderer.setCamera(Math.sin(angle) * 34, 14, Math.cos(angle) * 34, angle, -0.38);
      renderer.render(dt);
      if (from === null || document.hidden) { from = now + WARMUP; frames = 0; }
      else if (now >= from) frames++;
      if (now >= from + MEASURE) resolve(Math.round((frames - 1) * 1000 / (now - from)));      // and stop: it costs battery
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

// The middle of a few round trips to the host, or null if it does not answer.
async function pingTime() {
  const times = [];
  try {
    for (let i = 0; i < 9; i++) {
      const t = performance.now(), res = await fetch(`/api/ping?${i}`, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
      if (!res.ok) return null;
      await res.text(); times.push(performance.now() - t);
    }
  } catch { return null; }
  return Math.max(1, Math.round(times.sort((a, b) => a - b)[4]));
}

const audio = createAudio();
$('sound').addEventListener('click', () => { audio.unlock(); setTimeout(() => audio.shot('revolver'), 120); });

const webgl2 = !!document.createElement('canvas').getContext('webgl2');
const ping = await pingTime();                          // first, while the page is not yet busy drawing
const fps = webgl2 ? await frameRate() : null;
const { ready, lines } = judge({ webgl2, fps, ping });
$('lines').replaceChildren(...lines.map(l => { const li = document.createElement('li'); li.className = l.ok ? 'ok' : 'bad'; li.textContent = l.text; return li; }));
$('verdict').className = ready ? 'ready' : 'not-ready';
$('verdict').textContent = ready ? 'Ready to ride' : 'Not ready yet';
