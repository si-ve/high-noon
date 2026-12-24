// Hosting from inside the game, for whoever plays on the server's own machine (P). Everything else is on the admin page.
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };

// What can be done now: [{ key, do, text }]. `armed`: what was asked for once and ends a match, so it wants a second press.
export function hostLines({ phase, paused, voting, night, armed }) {
  const lobby = phase === 'lobby', sure = (what, key, text) => ({ key, do: what, text: armed === what ? `Really? ${key} again` : text });
  return [
    ...(lobby ? [{ key: 1, do: 'start', text: 'Start the match' }, { key: 2, do: 'next', text: 'Next map' }, ...(voting ? [] : [{ key: 3, do: 'vote', text: 'Let everybody vote' }]), { key: 4, do: 'balance', text: 'Even out the sides' }]
      : [{ key: 1, do: 'pause', text: paused ? 'Go on' : 'Pause' }, sure('stop', 2, 'End the match'), sure('next', 3, 'End it and go to the next map')]),
    { key: 5, do: 'night', text: night ? 'Game night is on: switch it off' : 'Game night: everything by itself' },
  ];
}
const DONE = { vote: 'Everybody is asked', balance: 'The sides are even', next: 'The next map' }, REFUSED = { 'no-players': 'Nobody is here yet', 'already-voting': 'They are voting already', 'not-in-lobby': 'Only in the warm-up' };
export const hostSaid = r => (r.do === 'night' ? (r.night ? 'Game night: votes, starts, bots and sides go by themselves' : 'Game night is off: you start the matches') : r.ok ? DONE[r.do] ?? '' : REFUSED[r.reason] ?? 'That did not work');

// state(): { phase, paused, voting, night } now.
export function createHostMenu(root, { state, send }) {
  let armed = null, shown = '';
  const close = () => { root.hidden = true; armed = null; };
  function draw() {
    const now = JSON.stringify([state(), armed]); if (now === shown) return; shown = now;
    root.replaceChildren(el('h3', 'You are the host'), ...hostLines({ ...state(), armed }).map(l => { const row = el('div', `${l.key}  ${l.text}`); row.addEventListener('click', () => api.press(l.key)); return row; }), el('div', 'P closes · more on the admin page: /admin', 'hint'));
  }
  const api = {
    isOpen: () => !root.hidden, close, draw() { if (!root.hidden) draw(); },
    toggle() { if (root.hidden) { root.hidden = false; draw(); } else close(); },
    press(key) {
      const { phase } = state(), line = hostLines({ ...state(), armed }).find(l => l.key === key); if (!line) return;
      if (phase !== 'lobby' && (line.do === 'stop' || line.do === 'next') && armed !== line.do) { armed = line.do; draw(); return; }
      send(line.do); close();
    },
  };
  return api;
}
