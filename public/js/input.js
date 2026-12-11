const SENSITIVITY = 0.0022;
const PITCH_LIMIT = 1.5;
const MOVE_KEYS = { KeyW: 'f', KeyS: 'b', KeyA: 'l', KeyD: 'r', Space: 'j' };

export function createInput(canvas) {
  const down = new Set();
  const listeners = [];
  let yaw = 0, pitch = 0, firing = false, reloadEdge = false, slotEdge = 0, override = null;
  const locked = () => document.pointerLockElement === canvas;

  canvas.addEventListener('click', () => { if (!locked()) canvas.requestPointerLock?.(); });
  document.addEventListener('mousemove', e => {
    if (!locked()) return;
    yaw -= e.movementX * SENSITIVITY;
    pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch - e.movementY * SENSITIVITY));
  });
  document.addEventListener('mousedown', e => { if (e.button === 0 && locked()) firing = true; });
  document.addEventListener('mouseup', e => { if (e.button === 0) firing = false; });
  addEventListener('blur', () => { down.clear(); firing = false; });
  document.addEventListener('pointerlockchange', () => { if (!locked()) firing = false; });
  addEventListener('keydown', e => {
    if (e.code === 'Tab') e.preventDefault();   // also for auto-repeat, or focus escapes the page while the scoreboard is held
    if (e.repeat) return;
    if (handleKey(e.code)) return;
    down.add(e.code);
    if (e.code === 'KeyR') reloadEdge = true;
  });
  addEventListener('keyup', e => { down.delete(e.code); listeners.forEach(fn => fn(e.code, false)); });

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
    locked, onKey: fn => listeners.push(fn), press: handleKey,
    setOverride: o => { override = o; },
    sample() {
      const keys = { f: false, b: false, l: false, r: false, j: false };
      for (const [code, k] of Object.entries(MOVE_KEYS)) if (down.has(code)) keys[k] = true;
      const o = override;
      if (o?.keys) Object.assign(keys, o.keys);
      const s = {
        keys, yaw: o?.yaw ?? yaw, pitch: o?.pitch ?? pitch,
        fire: firing || !!o?.fire, reload: reloadEdge || !!o?.reload, slot: o?.slot || slotEdge,
      };
      reloadEdge = false; slotEdge = 0;
      return s;
    },
  };
}
