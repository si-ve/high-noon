const SENSITIVITY = 0.0022;
const PITCH_LIMIT = 1.5;
const TOUCH_LOOK = 0.0052;             // radians per swiped pixel: half a phone screen turns about 125 degrees
import { wheelStep } from './logic.js';

const MOVE_KEYS = { KeyW: 'f', KeyS: 'b', KeyA: 'l', KeyD: 'r', Space: 'j', ShiftLeft: 'walk', ShiftRight: 'walk' };

// touch: a phone. Its buttons feed the same commands (input.touch), and it has no mouse to capture.
export function createInput(canvas, { touch = false } = {}) {
  const down = new Set();
  const listeners = [], wheelListeners = [], wheel = {};
  let yaw = 0, pitch = 0, moved = 0, firing = false, aiming = false, reloadEdge = false, drinkEdge = false, slotEdge = 0, override = null, sens = 1, zoomFactor = 1;
  let remap = {};                                       // other keys for the same actions (from the settings)
  const real = e => remap[e.code] ?? e.code;
  let aimLatch = false, aimTapAt = 0;                 // a short tap on C keeps the sights up until the next tap (for trackpads)
  const locked = () => document.pointerLockElement === canvas;
  const lock = () => { if (!touch) canvas.requestPointerLock?.()?.catch?.(() => {}); };     // refused: the next click captures it
  // What the thumbs hold. `tapped` keeps a press that was over before the next input step.
  const finger = { move: {}, held: new Set(), tapped: new Set() };
  let crouching = false;                              // on until the next press, a jump or a death
  let touchSens = 1, swiped = [0, 0], fingers = true;      // how far a finger has turned the view since aim assist last asked; false: it was a mouse, on the touch page of a computer
  const on = name => finger.held.has(name) || finger.tapped.has(name);
  const letGo = () => { finger.move = {}; finger.held.clear(); finger.tapped.clear(); };
  const nudge = (dy, dp) => { yaw += dy; pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch + dp)); };
  const turn = (dx, dy, k) => { const before = pitch; nudge(-dx * k, -dy * k); moved += pitch - before; };
  const fingerKeys = keys => {
    if ('x' in finger.move) Object.assign(keys, finger.move); else for (const [k, down] of Object.entries(finger.move)) if (down) keys[k] = true;
    if (on('jump')) keys.j = true;
    return keys;
  };

  canvas.addEventListener('click', () => { if (!locked()) lock(); });
  document.addEventListener('mousemove', e => {
    if (!locked()) return;
    turn(e.movementX, e.movementY, SENSITIVITY * sens * zoomFactor);
  });
  document.addEventListener('mousedown', e => { if (!locked()) return; if (e.button === 1) e.preventDefault(); if (e.button === 0) firing = true; if (e.button === 2) aiming = true; });
  document.addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2) aiming = false; });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('wheel', e => {
    if (!locked() || !e.deltaY) return;
    const dir = wheelStep(wheel, e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY, performance.now());   // Firefox counts lines
    if (dir) wheelListeners.forEach(fn => fn(dir));
  }, { passive: true });
  addEventListener('blur', () => { down.clear(); letGo(); firing = false; aiming = false; aimLatch = false; listeners.forEach(fn => fn('Tab', false)); });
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
    nudge, addPitch: d => nudge(0, d),                  // the game itself turns the view: aim assist and recoil
    takeMousePitch() { const m = moved; moved = 0; return m; },
    aimKey: () => down.has('KeyC') || aimLatch || !!override?.aim,
    locked, lock, unlock: () => document.exitPointerLock?.(),
    onKey: fn => listeners.push(fn), onWheel: fn => wheelListeners.push(fn), press: handleKey,
    unpress: code => listeners.forEach(fn => fn(code, false)),
    setTouchSensitivity: v => { touchSens = v; },
    touch: {
      move: keys => { finger.move = keys; },
      button(name, held) { if (held) { finger.held.add(name); finger.tapped.add(name); } else finger.held.delete(name); },
      turn(dx, dy) {
        const [y, p] = [yaw, pitch]; turn(dx, dy, TOUCH_LOOK * touchSens * zoomFactor);
        if (fingers) swiped = [swiped[0] + yaw - y, swiped[1] + pitch - p];
      },
      swiped() { const s = swiped; swiped = [0, 0]; return s; },
      pointer: type => { fingers = type !== 'mouse'; }, byFinger: () => fingers,
      toggleAim() { aimLatch = !aimLatch; return aimLatch; },
      reload: () => { reloadEdge = true; }, drink: () => { drinkEdge = true; },
      release: () => { letGo(); aimLatch = false; },
    },
    toggleCrouch() { crouching = !crouching; return crouching; }, crouched: () => crouching || !!override?.keys?.c, stand() { crouching = false; },
    selectSlot: n => { slotEdge = n; },
    setOverride: o => { override = o; },
    setSensitivity: v => { sens = v; },
    setBindings: map => { remap = map ?? {}; down.clear(); },
    setZoomFactor: v => { zoomFactor = v; },
    aiming: () => aiming || on('alt') || !!override?.zoom,
    using: () => down.has('KeyE') || on('use') || !!override?.use,
    moveKeys() { const keys = {}; for (const [code, k] of Object.entries(MOVE_KEYS)) if (down.has(code)) keys[k] = true; return { ...fingerKeys(keys), ...override?.keys }; },
    sample() {
      const keys = { f: false, b: false, l: false, r: false, j: false, walk: false, c: false };
      for (const [code, k] of Object.entries(MOVE_KEYS)) if (down.has(code)) keys[k] = true;
      fingerKeys(keys); if (keys.j) crouching = false; keys.c = crouching;
      const o = override;
      if (o?.keys) Object.assign(keys, o.keys);
      const s = {
        keys, yaw: o?.yaw ?? yaw, pitch: o?.pitch ?? pitch,
        fire: firing || on('fire') || !!o?.fire, alt: aiming || on('alt') || !!o?.alt, reload: reloadEdge || !!o?.reload, slot: o?.slot || slotEdge, use: down.has('KeyE') || on('use') || !!o?.use, drink: drinkEdge || !!o?.drink,
      };
      reloadEdge = false; drinkEdge = false; slotEdge = 0; finger.tapped.clear();
      return s;
    },
  };
}
