// The keys of the game, apart from walking and shooting (input.js): shop, shouts, marks, duel, settings, and the wheel.
import { spotAhead } from '../../shared/marking.js';
import { WEAPONS } from '../../shared/weapons.js';
import { SHOUTS } from './calls.js';
import { ballotLines, nextSlot } from './logic.js';

// S: the state of the page (main.js); openedAt(): when the settings last opened by themselves.
export function bindKeys({ S, input, calls, hostMenu, endScreen, buyMenu, settings, hud, freecam, requestTeamSwitch, canFly, longGun, walls, openedAt, BUY_ERRORS }) {
  input.onKey((code, isDown) => {
    if (!S.connected) return false;
    if (code === 'Tab') { S.tabDown = isDown; return isDown; }
    if (!isDown) return false;
    const digit = /^Digit(\d)$/.exec(code);
    if (digit && hostMenu.isOpen()) { hostMenu.press(Number(digit[1])); return true; }
    if (hostMenu.isOpen() && (code === 'KeyP' || code === 'Escape')) { hostMenu.close(); return true; }
    if (code === 'KeyP' && S.host) { hostMenu.toggle(); return true; }
    if (digit && calls.menuOpen() && Number(digit[1]) >= 1 && Number(digit[1]) <= SHOUTS.length) {
      S.conn.send({ t: 'shout', n: Number(digit[1]) }); calls.closeMenu(); return true;
    }
    if (digit && endScreen.isOpen() && S.snap?.vote) { const card = ballotLines(S.snap.vote, S.id).flatMap(r => r.cards).find(c => c.key === Number(digit[1])); if (card) S.conn.send({ t: 'vote', q: card.q, n: card.n }); return true; }
    if (digit && buyMenu.handleDigit(Number(digit[1]))) return true;
    // The Esc that released the mouse opened the panel; only a later one closes it.
    if (code === 'Escape' && settings.isOpen() && performance.now() - openedAt() > 250) { settings.close(); return true; }
    if (code === 'Escape' && buyMenu.isOpen()) { buyMenu.close(); return true; }
    if (code === 'Escape' && calls.guideOpen()) { calls.closeGuide(); return true; }
    if (code === 'Escape' && calls.menuOpen()) { calls.closeMenu(); return true; }
    if (endScreen.isOpen() && (code === 'Enter' || code === 'Escape' || code === 'Space')) { endScreen.hide(); return true; }
    if (code === 'KeyM') { requestTeamSwitch(); return true; }
    // KeyY as well: on a German keyboard the key labelled Z sits there.
    if (code === 'KeyZ' || code === 'KeyY') { if (S.snap?.me.alive) S.conn.send({ t: 'smoke' }); return true; }
    if (code === 'KeyT' || code === 'MouseMiddle') {
      if (S.snap?.me.alive) S.conn.send({ t: 'ping' });
      else if (S.snap?.me.mark) { const at = spotAhead(S.cam, S.view.yaw, S.view.pitch, walls()); if (at) S.conn.send({ t: 'ping', at }); }      // the dead: one a round, where they look
      return true;
    }
    if (code === 'KeyV') { if (S.snap?.me.alive) calls.toggleMenu(); return true; }
    if (code === 'KeyH') { calls.toggleGuide(); return true; }
    if (code === 'F9') { settings.set('fps', !settings.values().fps); return true; }
    if (code === 'F8') { const next = hud.nextStyle(); settings.set('hud', next); hud.center(`HUD: ${next}`, 1.5); return true; }
    if (code === 'KeyG') {                       // a duel in the warm-up, otherwise your long gun for a comrade
      if (!S.snap?.me.alive) return true;
      if (S.phase === 'lobby') S.conn.send({ t: 'duel' }); else if (longGun(S.snap.me)) S.conn.send({ t: 'give' }); else hud.center('You have no long gun to give away', 2);
      return true;
    }
    if (code === 'KeyX') { if (S.snap?.me.alive) { if (S.snap.me.lasso) S.conn.send({ t: 'lasso' }); else hud.center('No lasso – buy one with B', 2); } return true; }
    if (code === 'KeyF') { if (canFly()) freecam.toggle(S.cam); else if (S.snap?.me.alive && !S.snap.me.riding) input.toggleCrouch(); return true; }
    if (code === 'KeyO') { settings.toggle(); if (settings.isOpen()) input.unlock(); else input.lock(); return true; }
    if (code === 'KeyB') {
      if (S.snap?.me.shop) buyMenu.toggle(); else hud.center(S.snap?.mode === 'gungame' ? 'Nothing is sold in a Gun Game – every kill gives the next gun' : BUY_ERRORS['not-buy-time'], 2);
      return true;
    }
    return false;
  });
  // Quick notches step on from the slot just asked for, not from the (delayed) server answer.
  let wanted = { slot: 0, until: 0 };
  input.onWheel(dir => {
    const me = S.snap?.me; if (!me?.alive) return;
    const current = performance.now() < wanted.until ? Object.keys(me.weapons).find(id => WEAPONS[id].slot === wanted.slot) ?? me.current : me.current;
    wanted = { slot: nextSlot(me.weapons, current, dir), until: performance.now() + 400 };
    input.selectSlot(wanted.slot);
  });
}
