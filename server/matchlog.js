// What was played, for the connection log: one line when a match begins and one when it ends, whichever way it does. Watches the
// game from outside once a tick (server/index.js), so nothing in the rules has to know about it.
import { targetOf } from './modes.js';

export function createMatchLog(game, record, { now = () => performance.now(), started = () => {}, ended = () => {} } = {}) {
  let match = null, winner = null;
  const there = () => {
    const awake = [...game.players.values()].filter(p => p.away === null && !p.asleep), people = awake.filter(p => !p.bot);
    return { phones: people.filter(p => p.touch).length, computers: people.filter(p => !p.touch).length, bots: awake.length - people.length };
  };
  function end(fields) {
    record('match-end', { map: match.map, mode: match.mode, ...fields, after: `${Math.round((now() - match.since) / 1000)}s`, ...there() });
    match = null; ended();
  }
  return {
    won(team) { winner = team; },                      // (Game.onMatchEnd, before the phase is seen here)
    tick() {
      const { phase, score, round } = game.rounds;
      if (!match && phase !== 'lobby' && phase !== 'matchEnd') {
        match = { map: game.map.id, mode: game.cfg.mode, since: now() }; winner = null;
        record('match-start', { map: match.map, mode: match.mode, goal: targetOf(game.cfg), ...there() }); started();
      } else if (match && phase === 'matchEnd') end({ winner, score: `${score.outlaws}:${score.lawmen}`, rounds: round });
      else if (match && phase === 'lobby') end({ winner: 'nobody' });
    },
  };
}
