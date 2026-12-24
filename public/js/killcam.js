// The last moments before your death, through the eyes of whoever did it. Only this browser is concerned: it writes down where it
// showed everybody, and shows that again. The match goes on meanwhile.
const KEEP = 5500, STEP = 30, BEFORE = 1900, AFTER = 400;      // milliseconds
export const WAIT = 600, REPLAY = BEFORE + AFTER;               // the death itself is seen first

const mix = (a, b, f) => a + (b - a) * f;
const turn = (a, b, f) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f;

export function createKillcam() {
  let notes = [], shots = [], plan = null, shown = 0;
  const forget = (list, now) => { let n = 0; while (n < list.length && list[n].t < now - KEEP) n++; if (n) list.splice(0, n); };
  function sample(t) {
    let i = 1; while (i < notes.length - 1 && notes[i].t < t) i++;
    const a = notes[i - 1], b = notes[i], f = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1))), out = new Map();
    for (const [id, q] of b.who) {
      const p = a.who.get(id);
      out.set(id, !p || p.alive !== q.alive ? q : { ...q, x: mix(p.x, q.x, f), y: mix(p.y, q.y, f), z: mix(p.z, q.z, f), yaw: turn(p.yaw, q.yaw, f), pitch: mix(p.pitch, q.pitch, f) });
    }
    return out;
  }
  return {
    // Every frame: who is where (id -> the player as drawn), me among them.
    note(now, who) { if (notes.length && now - notes.at(-1).t < STEP) return; notes.push({ t: now, who: new Map([...who].map(([id, p]) => [id, { ...p }])) }); forget(notes, now); forget(shots, now); },
    shot(now, e) { shots.push({ t: now, e }); },
    died(now, killer, me) {
      plan = null;
      if (killer == null || killer === me || notes.length < 2 || !notes.at(-1).who.has(killer)) return;
      plan = { killer, start: now + WAIT, from: Math.max(notes[0].t, now - BEFORE), end: now + AFTER }; shown = plan.from;
    },
    // What to draw now, or null: { killer, players, shots: those fired since the last call }.
    view(now) {
      if (!plan || now < plan.start) return null;
      const t = plan.from + now - plan.start;
      if (t > plan.end) { plan = null; return null; }
      const players = sample(t), due = shots.filter(s => s.t > shown && s.t <= t).map(s => s.e); shown = t;
      if (!players.has(plan.killer)) { plan = null; return null; }
      return { killer: plan.killer, players, shots: due };
    },
    stop() { plan = null; },
    on: () => plan !== null,
    size: () => notes.length,
  };
}
