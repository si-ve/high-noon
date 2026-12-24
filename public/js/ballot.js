// The ballot between two matches, as cards to press: which game, and which map (with its plan). The end screen and the big screen show
// the same one. The cards are made once for each vote and then only change, so that a vote coming in never takes a card away from
// under somebody's finger.
import { mapById, sitesOf } from '../../shared/maps.js';
import { ballotLines, ballotTitle } from './logic.js';
import { blocks } from './topdown.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const say = (e, text) => { if (e.textContent !== text) e.textContent = text; };
const SIGN = { dynamite: '🧨', deathmatch: '💀', gungame: '🔪' };
const INK = { ground: '#e2c48d', low: '#b98f58', mid: '#8f6638', full: '#5b3a20', water: '#6fa3b0', site: '#a3281c' };

function plan(id) {
  const map = mapById(id), { minX, maxX, minZ, maxZ } = map.size, c = el('canvas'), W = c.width = 144, H = c.height = 108, g = c.getContext('2d');
  const k = Math.min(W / (maxX - minX), H / (maxZ - minZ)), x = v => W / 2 + (v - (minX + maxX) / 2) * k, z = v => H / 2 + (v - (minZ + maxZ) / 2) * k;
  const fill = (color, x0, z0, w, d) => { g.fillStyle = color; g.fillRect(x(x0), z(z0), Math.max(1, w * k), Math.max(1, d * k)); };
  fill(INK.ground, minX, minZ, maxX - minX, maxZ - minZ);
  for (const [x0, x1, z0, z1] of map.water ?? []) fill(INK.water, x0, z0, x1 - x0, z1 - z0);
  for (const b of blocks(map)) if (!b.over) fill(INK[b.high], b.x, b.z, b.w, b.d);
  g.strokeStyle = INK.site; g.lineWidth = 5; for (const s of sitesOf(map)) { g.beginPath(); for (const [a, b] of [[-1, -1], [-1, 1]]) { g.moveTo(x(s.x) + a * 8, z(s.z) + b * 8); g.lineTo(x(s.x) - a * 8, z(s.z) - b * 8); } g.stroke(); }
  return c;
}

/** @param {{ keys?: boolean, onVote?: ((question: string, n: number) => void) | null }} [options] */
export function createBallot({ keys = false, onVote = null } = {}) {
  const root = el('div', 'ballot'), title = el('div', 'question'), side = el('span', 'side'), head = el('span'); title.append(head, side); root.hidden = true;
  let made = '', cards = [], last;
  function make(rows) {
    cards = rows.flatMap(r => r.cards.map(c => {
      const b = el('button', 'card'), pic = c.q === 'map' ? plan(c.option) : el('span', 'sign', SIGN[c.option]), text = el('span', 'text'), who = el('span', 'who'), bar = el('i'), note = el('span', 'note'), n = el('b', 'n');
      pic.classList.add('pic'); b.tabIndex = -1; if (onVote) b.addEventListener('click', () => onVote(c.q, c.n));
      const name = el('b', 'name', c.name); if (keys) name.prepend(el('kbd', '', c.key));
      text.append(name, note, who); b.append(pic, text, n, bar); return { b, who, bar, note, n };
    }));
    let i = 0; root.replaceChildren(title, ...rows.map(r => { const row = el('div', 'cards'); row.dataset.q = r.title; row.append(...r.cards.map(() => cards[i++].b)); return row; }));
  }
  return {
    root,
    // vote: what the server says (server/vote.js), or null when there is none.
    draw(vote, { myId = null, nameOf = id => String(id) } = {}) {
      if (vote === last) return; last = vote;            // (asked every frame; the same object as long as nothing changed)
      root.hidden = !vote; if (!vote) { made = ''; return; }
      const rows = ballotLines(vote, myId, nameOf), what = JSON.stringify(vote.ask.map(a => a.options)), t = ballotTitle(vote);
      if (what !== made) { make(rows); made = what; }
      say(head, t.text); say(side, t.side); root.classList.toggle('over', t.over); side.classList.toggle('soon', vote.left <= 5);
      rows.flatMap(r => r.cards).forEach((c, i) => {
        const { b, who, bar, note, n } = cards[i];
        say(who, c.who); say(note, c.note); say(n, c.votes ? String(c.votes) : ''); bar.style.width = `${Math.round(c.share * 100)}%`;
        for (const k of ['mine', 'won', 'lost']) b.classList.toggle(k, !!c[k]);
      });
    },
  };
}
