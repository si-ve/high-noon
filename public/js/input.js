const SENSITIVITY = 0.0022;
const PITCH_LIMIT = 1.5;
import { wheelStep } from './logic.js';

const MOVE_KEYS = { KeyW: 'f', KeyS: 'b', KeyA: 'l', KeyD: 'r', Space: 'j', ShiftLeft: 'walk', ShiftRight: 'walk' };

export function createInput(canvas) {
  const down = new Set();
  const listeners = [], wheelListeners = [], wheel = {};
  let yaw = 0, pitch = 0, moved = 0, firing = false, aiming = false, reloadEdge = false, drinkEdge = false, slotEdge = 0, override = null, sens = 1, zoomFactor = 1;
  let remap = {};                                       // other keys for the same actions (from the settings)
  const real = e => remap[e.code] ?? e.code;
  let aimLatch = false, aimTapAt = 0;                 // a short tap on C keeps the sights up until the next tap (for trackpads)
  const locked = () => document.pointerLockElement === canvas;

  canvas.addEventListener('click', () => { if (!locked()) canvas.requestPointerLock?.(); });
  document.addEventListener('mousemove', e => {
    if (!locked()) return;
    const k = SENSITIVITY * sens * zoomFactor;
    yaw -= e.movementX * k;
    const before = pitch; pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch - e.movementY * k)); moved += pitch - before;
  });
  document.addEventListener('mousedown', e => { if (!locked()) return; if (e.button === 1) { e.preventDefault(); handleKey('MouseMiddle'); } if (e.button === 0) firing = true; if (e.button === 2) aiming = true; });
  document.addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2) aiming = false; });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('wheel', e => {
    if (!locked() || !e.deltaY) return;
    const dir = wheelStep(wheel, e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY, performance.now());   // Firefox counts lines
    if (dir) wheelListeners.forEach(fn => fn(dir));
  }, { passive: true });
  addEventListener('blur', () => { down.clear(); firing = false; aiming = false; aimLatch = false; listeners.forEach(fn => fn('Tab', false)); });
  document.addEventListener('pointerlockchange', () => { if (!locked()) { firing = false; aiming = false; aimLatch = false; } });
  addEventListener('keydown', e => {
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;   // typing a name, not a focused slider
    if (e.code === 'Tab') e.preventDefault();   // also for auto-repeat, or focus escapes the page while the scoreboard is held
    if (e.repeat) return;
    const code = real(e);
    if (handleKey(code)) return;
    down.add(code);
    if (code === 'KeyC') { if (aimLatch) { aimLatch = false; aimTapAt = 0; } else aimTapAt = performance.now(); }
    if (code === 'KeyR') reloadEdge = true;
    if (code === 'KeyQ') drinkEdge = true;
  });
  addEventListener('keyup', e => { const code = real(e); if (code === 'KeyC') { if (aimTapAt && performance.now() - aimTapAt < 250) aimLatch = true; aimTapAt = 0; } down.delete(code); listeners.forEach(fn => fn(code, false)); });

  // Key press dispatcher, also used by the debug hook. Listeners get (code, true) and may consume the key by returning true.
  function handleKey(code) {
    for (const fn of listeners) if (fn(code, true) === true) return true;
    const m = /^Digit([1-4])$/.exec(code);
    if (m) { slotEdge = Number(m[1]); return true; }
    return false;
  }

  return {
    look: () => ({ yaw: override?.yaw ?? yaw, pitch: override?.pitch ?? pitch }),
    setLook(y, p) { yaw = y; pitch = p; },
    addPitch(d) { pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch + d)); },       // recoil
    takeMousePitch() { const m = moved; moved = 0; return m; },
    aimKey: () => down.has('KeyC') || aimLatch || !!override?.aim,
    locked, lock: () => canvas.requestPointerLock?.(), unlock: () => document.exitPointerLock?.(),
    onKey: fn => listeners.push(fn), onWheel: fn => wheelListeners.push(fn), press: handleKey,
    selectSlot: n => { slotEdge = n; },
    setOverride: o => { override = o; },
    setSensitivity: v => { sens = v; },
    setBindings: map => { remap = map ?? {}; down.clear(); },
    setZoomFactor: v => { zoomFactor = v; },
    aiming: () => aiming || !!override?.zoom,
    using: () => down.has('KeyE') || !!override?.use,
    moveKeys() { const keys = {}; for (const [code, k] of Object.entries(MOVE_KEYS)) if (down.has(code)) keys[k] = true; return { ...keys, ...override?.keys }; },
    sample() {
      const keys = { f: false, b: false, l: false, r: false, j: false, walk: false };
      for (const [code, k] of Object.entries(MOVE_KEYS)) if (down.has(code)) keys[k] = true;
      const o = override;
      if (o?.keys) Object.assign(keys, o.keys);
      const s = {
        keys, yaw: o?.yaw ?? yaw, pitch: o?.pitch ?? pitch,
        fire: firing || !!o?.fire, alt: aiming || !!o?.alt, reload: reloadEdge || !!o?.reload, slot: o?.slot || slotEdge, use: down.has('KeyE') || !!o?.use, drink: drinkEdge || !!o?.drink,
      };
      reloadEdge = false; drinkEdge = false; slotEdge = 0;
      return s;
    },
  };
}
