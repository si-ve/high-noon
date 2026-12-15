import test from 'node:test';
import assert from 'node:assert/strict';
import { createMusic } from '../public/js/music.js';

// Stands in for the browser's <audio> and Web Audio. On an iPhone an <audio>'s volume
// cannot be set: it always reads 1, so only a Web Audio gain can turn the music down.
function browser(t, { iphone = false } = {}) {
  const players = {};
  class FakeAudio {
    constructor(src) { this.paused = true; this.ended = false; this.currentTime = 0; this.own = 1; this.out = null; players[/music\/(\w+)/.exec(src)[1]] = this; }
    get volume() { return iphone ? 1 : this.own; }
    set volume(v) { if (!iphone) this.own = v; }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    get heard() { return this.paused ? 0 : this.volume * (this.out ? this.out.gain.value : 1); }     // what reaches the speaker
  }
  const context = {
    state: 'running', destination: {},
    createGain: () => ({ gain: { value: 1 }, connect() {} }),
    createMediaElementSource: element => ({ connect(gain) { element.out = gain; } }),
  };
  globalThis.Audio = FakeAudio;
  t.after(() => { delete globalThis.Audio; });
  t.mock.timers.enable({ apis: ['setInterval'] });
  return { players, context, settle: () => t.mock.timers.tick(5000) };
}
const about = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.02, `heard ${actual}, expected ${expected}`);
function start(web, context) {
  const music = createMusic(context);
  music.unlock(); music.play('cowboys'); web.settle();
  return music;
}

test('iPhone: the music slider at zero stops the music', t => {
  const web = browser(t, { iphone: true }), music = start(web);
  music.setVolume(0); web.settle();
  assert.equal(web.players.cowboys.paused, true);
});

test('iPhone: the music stops for the fight', t => {
  const web = browser(t, { iphone: true }), music = start(web);
  music.play(null); web.settle();
  assert.equal(web.players.cowboys.paused, true);
});

test('iPhone: the music slider sets how loud the music is', t => {
  const web = browser(t, { iphone: true }), music = start(web, () => web.context);
  about(web.players.cowboys.heard, 0.5);
  music.setVolume(0.2); web.settle();
  about(web.players.cowboys.heard, 0.2);
});

test('iPhone: a new tune replaces the old one', t => {
  const web = browser(t, { iphone: true }), music = start(web, () => web.context);
  music.play('desert'); web.settle();
  assert.equal(web.players.cowboys.paused, true);
  about(web.players.desert.heard, 0.5);
});

test('the music comes back when the slider is raised again', t => {
  const web = browser(t), music = start(web);
  music.setVolume(0); web.settle();
  music.setVolume(0.5); web.settle();
  about(web.players.cowboys.heard, 0.5);
});

test('without Web Audio a computer still sets the volume on the tune itself', t => {
  const web = browser(t), music = start(web);
  about(web.players.cowboys.heard, 0.5);
  music.setVolume(0.3); web.settle();
  about(web.players.cowboys.heard, 0.3);
});
