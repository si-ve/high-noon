// Aim assist on a phone: while the thumb moves, the view goes along with part of the movement of an enemy near the crosshair.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { ASSIST_LEVELS, assistLevel, createAimAssist } from '../public/js/aimassist.js';

const EYE = [0, 1.6, 0], RUN = 5.5, FAR = 10;                 // yaw 0 looks along -z; whoever runs to the left makes the yaw grow
const at = (x, more = {}) => ({ id: 7, x, y: 0, z: -FAR, alive: true, ...more });
const yawTo = p => Math.atan2(-p.x, -p.z), OPEN = { boxes: [], clouds: [], sight: 60 };
// Plays some pictures. enemy, thumb and eye are given the time: where the enemy is, how fast the thumb turns the view (radians a second), where I am.
// Answers how far the help turned the view, and how far the crosshair is beside the enemy at the end.
function play({ enemy, thumb = _t => 0, eye = _t => EYE, level = 'mid', seconds = 0.5, fps = 60, pitch = -0.04, yaw = 0, ...scene }) {
  const help = createAimAssist(), dt = 1 / fps, steps = []; let helped = 0, tilted = 0;
  for (let i = 0; i <= Math.round(seconds * fps); i++) {
    const t = i * dt, swiped = [i ? thumb(t) * dt : 0, 0]; yaw += swiped[0];
    const [dy, dp] = help(dt, { ...OPEN, level, swiped, eye: eye(t), yaw, pitch, targets: [enemy(t)].flat(), ...scene });
    yaw += dy; helped += dy; tilted += dp; pitch += dp; steps.push(dy);
  }
  const last = [enemy(seconds)].flat()[0], mine = eye(seconds);
  return { helped, tilted, steps, beside: yaw - yawTo({ x: last.x - mine[0], z: last.z - mine[2] }) };
}
const runner = t => at(-RUN * t), pace = RUN / FAR;            // how fast they cross the view at first, radians a second

test('whoever follows a runner with the thumb gets part of the way for nothing', () => {
  const rest = () => pace * (1 - ASSIST_LEVELS.mid.follow), body = 0.3 / FAR;
  const alone = play({ enemy: runner, thumb: rest, level: 'off' }), helped = play({ enemy: runner, thumb: rest });
  assert.ok(alone.beside < -2 * body, `without help the crosshair falls behind: ${alone.beside}`);
  assert.ok(Math.abs(helped.beside) < body, `with it, it is still on them: ${helped.beside}`);
});
test('a thumb that rests gets nothing: the view never turns by itself', () => {
  for (const level of ['mid', 'high']) assert.equal(play({ enemy: runner, level }).helped, 0, level);
});
test('when they turn round, the view turns with them before the thumb has noticed', () => {
  const back = t => at(t < 0.4 ? -RUN * t : -RUN * (0.8 - t)), { steps } = play({ enemy: back, thumb: () => pace * 0.6, seconds: 0.5 });
  assert.ok(steps[20] > 0, 'along to the left'); assert.ok(steps[28] < 0, 'and back to the right, though the thumb still goes left');
});
test('a thumb that hardly moves gets hardly anything, and soon after it has stopped nothing more', () => {
  const by = share => play({ enemy: runner, thumb: () => pace * share, seconds: 0.4 }).helped;
  assert.ok(by(0.02) > 0 && by(0.02) < by(0.4) * 0.2, `${by(0.02)} of ${by(0.4)}`);
  const sways = t => at(0.4 * Math.sin(8 * t)), size = list => Math.max(...list.map(Math.abs)), { steps } = play({ enemy: sways, thumb: t => (t < 0.4 ? pace * 0.4 : 0), seconds: 1.4, yaw: -pace * 0.08 });
  assert.ok(size(steps.slice(10, 24)) > 0.001); assert.ok(size(steps.slice(48)) < size(steps.slice(10, 24)) * 0.1, `${size(steps.slice(48))} of ${size(steps.slice(10, 24))}`);
});
test('it leaves a part to the thumb: with no more than a tremble the crosshair falls behind', () => {
  for (const level of ['mid', 'high']) assert.ok(play({ enemy: runner, thumb: t => (Math.round(t * 60) % 2 ? 0.6 : -0.6), level, seconds: 0.4 }).beside < -0.3 / FAR, level);
});
test('an enemy who stands still pulls at nothing, however the thumb moves', () => { assert.equal(play({ enemy: () => at(0), thumb: () => 0.05 }).helped, 0); });
test('running past an enemy who stands counts just the same', () => {
  const past = t => [RUN * t, 1.6, 0];
  assert.ok(play({ enemy: () => at(0), eye: past, thumb: () => pace * 0.6 }).helped > 0.05); assert.equal(play({ enemy: () => at(0), eye: past }).helped, 0);
});
test('it goes along up and down as well', () => {
  const help = createAimAssist(); let up = 0;
  for (let i = 0; i < 12; i++) up += help(1 / 60, { ...OPEN, level: 'mid', eye: EYE, yaw: 0, pitch: -0.04 + i * 0.004, swiped: [0, 0.004], targets: [at(0, { y: i * 0.08 })] })[1];
  assert.ok(up > 0.01, `${up}`);
});

// Somebody who aims once and from then on only shakes the thumb must not stay on an enemy who dodges. (The first version turned the view slower on
// the way out than on the way in: shaking alone then kept the crosshair on the enemy for nine tenths of the time.)
test('shaking the thumb is not aiming', () => {
  const share = (level, size, often) => {
    let on = 0, all = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let r = seed; const rng = () => (r = (r * 16807) % 2147483647) / 2147483647, help = createAimAssist(); let yaw = 0, x = 0, way = 1, until = 0;
      for (let i = 1; i < 360; i++) {
        const t = i / 60; if (t > until) { until = t + 0.35 + rng() * 1.1; way = rng() < 0.3 ? 0 : rng() < 0.5 ? -1 : 1; } if (Math.abs(x) > 6) way = -Math.sign(x); x += way * RUN / 60;
        const swipe = Math.sign(Math.sin(2 * Math.PI * often * t)) * size * 2 * often / 60; yaw += swipe; yaw += help(1 / 60, { ...OPEN, level, swiped: [swipe, 0], eye: EYE, yaw, pitch: -0.04, targets: [at(x)] })[0];
        all++; if (Math.abs(yaw - yawTo(at(x))) < 0.3 / FAR) on++;
      }
    }
    return on / all;
  };
  for (const level of ['mid', 'high']) for (const size of [0.01, 0.03, 0.06, 0.12]) for (const often of [3, 7, 12]) assert.ok(share(level, size, often) < 0.25, `${level}, ${size} rad, ${often} a second: ${share(level, size, often)}`);
});

const helps = (more, enemy = runner) => play({ enemy, thumb: () => pace * 0.6, ...more }).helped > 0.02;
const wall = (top, x = 40) => [{ min: [-x, 0, -6], max: [x, top, -5] }];
test('it knows no more than the player sees: nothing through walls, in smoke, about the dead or from across the map', () => {
  assert.equal(helps({}), true); assert.equal(helps({ boxes: wall(3) }), false, 'a wall'); assert.equal(helps({ boxes: [{ min: [-40, 0, -16], max: [40, 3, -15] }] }), true, 'a wall behind them');
  const cloud = { kind: 'smoke', x: 0, y: 0, z: -5, r: 9 }; assert.equal(helps({ clouds: [cloud] }), false, 'smoke'); assert.equal(helps({ clouds: [{ ...cloud, kind: 'fire' }] }), true, 'fire hides nobody');
  assert.equal(helps({}, t => ({ ...runner(t), alive: false })), false, 'dead'); assert.equal(helps({ sight: 9 }), false, 'farther than one can see in the dark'); assert.equal(helps({ sight: 11 }), true);
  assert.equal(helps({ yaw: 0.3 }), false, 'and nothing far beside them');
});
test('somebody whose head shows over a wall is in sight, somebody crouching behind it is not', () => {
  const over = { boxes: wall(1.45), pitch: 0 }; assert.equal(helps(over), true); assert.equal(helps(over, t => ({ ...runner(t), low: true })), false);
});
test('whoever crouches or rides is followed where they are', () => {
  const as = (pitch, more) => helps({ pitch }, t => ({ ...runner(t), ...more }));
  assert.deepEqual([as(0.06), as(0.06, { low: true })], [true, false], 'a little over the hat of somebody who stands is far over somebody who crouches');
  assert.deepEqual([as(0.17), as(0.17, { riding: true })], [false, true], 'and just right for a rider');
});
test('who hides gives nothing away: the swipes turn the view just as if nobody were there', () => {
  const path = (there, more) => { const seen = [], help = createAimAssist(); let yaw = 0.03;
    for (let i = 0; i < 40; i++) { const swipe = Math.sin(i / 5) * 0.01; yaw += swipe; yaw += help(1 / 60, { ...OPEN, level: 'high', swiped: [swipe, 0], eye: EYE, yaw, pitch: -0.04, targets: there ? [runner(i / 60)] : [], ...more })[0]; seen.push(yaw); }
    return seen; };
  for (const more of [{ boxes: wall(3) }, { clouds: [{ kind: 'smoke', x: 0, y: 0, z: -5, r: 9 }] }, { sight: 8 }]) assert.deepEqual(path(true, more), path(false, more));
  assert.notDeepEqual(path(true, {}), path(false, {}), 'in the open there is a difference');
});

test('when two cross, it stays with the one it was following', () => {
  const other = t => ({ ...at(-1.4 + RUN * t), id: 8 });         // comes the other way, and is nearer to the crosshair for a moment
  const one = play({ enemy: runner, thumb: () => pace * 0.6, seconds: 0.3 }).helped, two = play({ enemy: t => [runner(t), other(t)], thumb: () => pace * 0.6, seconds: 0.3 }).helped;
  assert.ok(Math.abs(two - one) < 1e-9, `${two} and ${one}`);
  const beside = t => ({ ...at(0.5 + RUN * t), id: 8 });         // of two it takes the nearer one, whoever comes first in the list
  for (const list of [t => [runner(t), beside(t)], t => [beside(t), runner(t)]]) assert.ok(play({ enemy: list, thumb: () => pace * 0.6, seconds: 0.05 }).helped > 0);
});
test('somebody who ducks, stands up again or swings into the saddle does not tug at the view', () => {
  for (const change of [{ low: true }, { riding: true }]) {
    const help = createAimAssist(); let pitch = -0.04, tilted = 0;
    for (let i = 0; i < 30; i++) {
      const [, dp] = help(1 / 30, { ...OPEN, level: 'mid', swiped: [0.001, 0], eye: EYE, yaw: 0, pitch, targets: [at(0, i > 10 && i < 20 ? change : {})] });
      pitch += dp; tilted += Math.abs(dp);
    }
    assert.equal(tilted, 0, JSON.stringify(change));
  }
});
test('a jump from one place to another is not a movement', () => {
  assert.equal(play({ enemy: t => (t < 0.2 ? at(0) : { ...at(0), x: -0.6, z: -1.2 }), thumb: () => 0.2, seconds: 0.25, level: 'high' }).helped, 0);
});
test('two pictures at the same moment do no harm', () => {
  const help = createAimAssist(), frame = (dt, t) => help(dt, { ...OPEN, level: 'mid', swiped: [0.002 * Math.sign(dt), 0], eye: EYE, yaw: yawTo(runner(t)), pitch: -0.04, targets: [runner(t)] })[0];
  for (let i = 0; i < 12; i++) frame(1 / 60, i / 60); assert.equal(frame(0, 11 / 60), 0); assert.ok(frame(1 / 60, 12 / 60) > 0.001);
});
test('slow and quick pictures give the same help, and so do steps of the thumb that come two at a time', () => {
  const [slow, quick] = [30, 120].map(fps => play({ enemy: runner, thumb: () => pace * 0.6, fps }).helped); assert.ok(Math.abs(slow - quick) < 0.03 * quick + 0.02, `${slow} and ${quick}`);
  const lumpy = play({ enemy: runner, thumb: t => (Math.round(t * 60) % 2 ? 0 : pace * 1.2) }).helped, even = play({ enemy: runner, thumb: () => pace * 0.6 }).helped; assert.ok(Math.abs(lumpy - even) < 0.1 * even, `${lumpy} and ${even}`);
});

test('three levels: off does nothing, high goes along further than mid and still leaves a good part to the thumb', () => {
  const by = level => play({ enemy: runner, thumb: () => pace * 0.6, level, seconds: 0.15 }).helped;
  assert.equal(by('off'), 0); assert.ok(by('high') > by('mid') && by('mid') > 0); assert.ok(ASSIST_LEVELS.high.follow <= 0.5, 'from 0.6 on a weak thumb beats a weak mouse (npm run fairness)');
  assert.equal(by('nonsense'), by('mid'), 'an unknown level is mid');
});
test('an old settings file with aim assist true or false still means mid or off', () => {
  assert.deepEqual([true, false, 'high', 'off', undefined, 'x'].map(assistLevel), ['mid', 'off', 'high', 'off', 'mid', 'mid']);
});
