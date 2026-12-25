// Phone controls, the glass: a floating stick under the left thumb, swipe to look, buttons under the right.
// Everything ends up in input.touch or in the same key handlers the keyboard uses (input.press).
import { runLocks, stickPush } from './touch.js';

const STICK_ZONE = { width: 0.42, top: 0.35 };       // the lower left of the screen belongs to the stick
const TAP = { moved: 10, ms: 300 };

// [action, what the button shows]. Where each sits is in touch.css.
const NAMES = {
  fire: 'Fire', fire2: 'Fire', aim: 'Aim', fan: 'Fan the hammer', jump: 'Jump', crouch: 'Crouch', reload: 'Reload', use: 'Use or ride', shop: 'Shop', duel: 'Duel', give: 'Give your gun away',
  fly: 'Fly', smoke: 'Smoke', lasso: 'Lasso', whiskey: 'Drink whiskey', menu: 'Menu',
};
const BUTTONS = [
  ['fire', '🔥'], ['fire2', '🔥'], ['aim', '🎯'], ['fan', '💥'], ['jump', '⤒'], ['crouch', '⤓'], ['reload', '↻'], ['use', ''],
  ['shop', '🛒'], ['duel', '⚔'], ['give', '🤝'], ['fly', '🕊'], ['smoke', '🚬'], ['lasso', '➰'], ['whiskey', '🥃'],
  ['menu', '☰'],
];
// Behind the ☰: seldom needed, so they need not be on the screen all the time, and with room for their names.
const MENU = [['scores', 'Scores'], ['help', 'Guide'], ['settings', 'Settings']];
const HOLD = { fire: 'fire', fire2: 'fire', fan: 'alt', jump: 'jump', use: 'use' };
const KEY = { shop: 'KeyB', duel: 'KeyG', give: 'KeyG', fly: 'KeyF', crouch: 'KeyF', smoke: 'KeyZ', lasso: 'KeyX', help: 'KeyH', settings: 'KeyO' };

export function createTouchControls(root, { input, slots, onTap }) {
  const make = (cls, parent = root) => { const e = document.createElement('div'); e.className = cls; parent.append(e); return e; };
  const pad = make('look'), stick = make('stick'), knob = make('knob', stick);
  stick.hidden = true;
  const row = make('menu'); row.hidden = true;
  // An entry vanishes under the finger that chose it: without this the browser's click would land on whatever has just opened there.
  row.addEventListener('touchend', e => e.preventDefault());
  const buttons = Object.fromEntries([...BUTTONS, ...MENU].map(([act, face]) => { const b = make(`btn btn-${act}`, MENU.some(m => m[0] === act) ? row : root); b.dataset.act = act; b.textContent = face; b.setAttribute('role', 'button'); if (NAMES[act]) b.setAttribute('aria-label', NAMES[act]); return [act, b]; }));
  const fingers = new Map();                          // pointer id -> what that finger is doing
  let scoresShown = false, locked = false, last = {};

  const holding = act => [...fingers.values()].some(f => f.act && HOLD[f.act] === HOLD[act]);
  function press(act) {
    if (HOLD[act]) input.touch.button(HOLD[act], true);
    else if (KEY[act]) input.press(KEY[act]);
    else if (act === 'reload') input.touch.reload();
    else if (act === 'whiskey') input.touch.drink();
    else if (act === 'aim') buttons.aim.classList.toggle('on', input.touch.toggleAim());
    else if (act === 'scores') showScores(!scoresShown);
    else if (act === 'menu') {                          // it also puts away what it opened
      if (scoresShown) showScores(false); else if (last.guide) input.press(KEY.help); else if (last.settings) input.press(KEY.settings); else { row.hidden = !row.hidden; return; }
    }
    row.hidden = true;
  }
  function showScores(on) { scoresShown = on; if (on) input.press('Tab'); else input.unpress('Tab'); }
  function steer(f, e) {
    const dx = e.clientX - f.x0, dy = e.clientY - f.y0, radius = stick.offsetWidth / 2;
    input.touch.move(stickPush(dx, dy, radius));
    const out = Math.min(1, radius / (Math.hypot(dx, dy) || 1));
    knob.style.transform = `translate(${dx * out}px, ${dy * out}px)`;
    f.lock = runLocks(dx, dy, radius); stick.classList.toggle('lock', f.lock);
  }
  function restStick() {
    stick.hidden = true; locked = false; stick.classList.remove('lock'); knob.style.transform = ''; input.touch.move({});
  }

  root.addEventListener('pointerdown', e => {
    e.preventDefault(); input.touch.pointer(e.pointerType);
    const act = e.target.dataset?.act, f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: performance.now() };
    e.target.setPointerCapture?.(e.pointerId);
    if (act) { f.act = act; f.el = e.target; fingers.set(e.pointerId, f); e.target.classList.add('down'); press(act); return; }
    row.hidden = true;
    const taken = [...fingers.values()].some(o => o.stick);
    if (!taken && e.clientX < innerWidth * STICK_ZONE.width && e.clientY > innerHeight * STICK_ZONE.top) {
      f.stick = true; restStick();
      stick.hidden = false; stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`;
    }
    fingers.set(e.pointerId, f);
  });
  root.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return;
    if (f.stick) steer(f, e);
    // Swiping looks around; so does dragging a fire button, to follow a target while shooting.
    else if (!f.act || HOLD[f.act] === 'fire') input.touch.turn(e.clientX - f.x, e.clientY - f.y);
    f.x = e.clientX; f.y = e.clientY;
  });
  function lift(e) {
    const f = fingers.get(e.pointerId); if (!f) return;
    fingers.delete(e.pointerId);
    if (f.act) {
      if (HOLD[f.act] && !holding(f.act)) input.touch.button(HOLD[f.act], false);
      f.el.classList.remove('down');
    } else if (f.stick) {
      if (f.lock) { locked = true; knob.style.transform = ''; input.touch.move({ f: true }); } else restStick();
    } else if (e.type === 'pointerup' && performance.now() - f.at < TAP.ms && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) < TAP.moved) onTap();
  }
  for (const type of ['pointerup', 'pointercancel']) root.addEventListener(type, lift);
  // The weapon bar (part of the HUD) is the slot switch.
  slots.addEventListener('pointerdown', e => { const n = Number(e.target.closest('[data-slot]')?.dataset.slot); if (n) { e.preventDefault(); input.selectSlot(n); } });

  function release() {
    for (const f of fingers.values()) f.el?.classList.remove('down');
    fingers.clear(); restStick(); input.touch.release();
    buttons.aim.classList.remove('on');
  }
  addEventListener('blur', release);
  pad.addEventListener('contextmenu', e => e.preventDefault());

  return {
    release,
    // v: what is possible right now; call every frame.
    update(v) {
      if (last.alive && !v.alive) release();
      const show = (act, on) => { if (buttons[act].hidden === !!on) buttons[act].hidden = !on; };
      for (const act of ['fire', 'fire2', 'aim', 'jump', 'crouch', 'reload', 'smoke']) show(act, v.alive);
      show('give', v.alive && !v.lobby && v.longGun);
      show('fan', v.alive && v.current === 'revolver');
      show('use', v.alive && v.use);
      if (v.use && buttons.use.textContent !== v.use) buttons.use.textContent = v.use;
      const face = (act, text) => { if (text && buttons[act].textContent !== text) buttons[act].textContent = text; };
      face('smoke', v.smoke); face('whiskey', v.bottle ? '🔥' : '🥃');                // the price of the next cigarette; while smoking a burning bottle
      show('whiskey', v.alive && (v.whiskey || v.bottle));
      show('lasso', v.alive && v.lasso);
      show('duel', v.alive && v.lobby); show('shop', v.alive && v.shop); show('fly', v.canFly);
      buttons.aim.classList.toggle('on', !!v.aiming); buttons.crouch.classList.toggle('on', input.crouched());
      if (!v.scores) scoresShown = false;
      buttons.menu.classList.toggle('on', !row.hidden || scoresShown || !!v.guide || !!v.settings);
      last = v;
    },
    autoRunning: () => locked,
  };
}
