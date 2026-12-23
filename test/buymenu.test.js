import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createBuyMenu } from '../public/js/buymenu.js';
import { BUYABLE, SHOP } from '../shared/weapons.js';

const element = () => {
  const on = {};
  return { children: [], hidden: true, textContent: '', className: '', append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; },
    addEventListener(type, fn) { on[type] = fn; }, click() { on.click?.(); } };
};
globalThis.document = { createElement: element };

const all = node => [node, ...node.children.flatMap(all)];
const text = node => all(node).map(n => n.textContent).join(' ');
const cards = root => all(root).filter(n => /\bitem\b/.test(n.className));
const card = (root, name) => cards(root).find(n => text(n).includes(name));
function shop(options = {}) {
  const root = element(), bought = [], changes = [];
  const menu = createBuyMenu(root, { onBuy: id => bought.push(id), onOpenChange: open => changes.push(open) });
  menu.update(options.money ?? 16000, options.phase ?? 'freeze', options.owned ?? ['knife', 'revolver']); menu.open();
  return { root, menu, bought, changes };
}

test('everything for sale is on show, with price and what it does', () => {
  const { root } = shop();
  assert.equal(cards(root).filter(c => !/close/.test(c.className)).length, BUYABLE.length);
  assert.match(text(card(root, 'Buffalo Rifle')), /\$4500/);
  assert.match(text(card(root, 'Buffalo Rifle')), /One shot, one kill/);
  assert.match(text(card(root, 'Buffalo Rifle')), /Power/);
  for (const shelf of SHOP) assert.match(text(root), new RegExp(shelf.title));
});
test('two number keys buy: the shelf, then the thing', () => {
  const { menu, bought } = shop();
  assert.equal(menu.handleDigit(1), true); assert.deepEqual(bought, []);
  assert.equal(menu.handleDigit(3), true); assert.deepEqual(bought, [SHOP[0].items[2]]);
  menu.handleDigit(3); menu.handleDigit(2); assert.equal(bought.at(-1), SHOP[2].items[1], 'back at the shelves after buying');
});
test('0 steps back from a shelf, then closes', () => {
  const { menu } = shop();
  menu.handleDigit(2); menu.handleDigit(0); assert.equal(menu.isOpen(), true);
  menu.handleDigit(0); assert.equal(menu.isOpen(), false);
});
test('a tap buys, Close closes', () => {
  const { root, menu, bought } = shop();
  card(root, 'Walker').click(); assert.deepEqual(bought, ['walker']);
  cards(root).find(c => /close/.test(c.className)).click(); assert.equal(menu.isOpen(), false);
});
test('what cannot be had is greyed out and says why', () => {
  const { root } = shop({ money: 800, owned: ['knife', 'walker', 'whiskey'] });
  const state = name => [/\boff\b/.test(card(root, name).className), text(card(root, name))];
  assert.equal(state('Cavalry Carbine')[0], true); assert.match(state('Cavalry Carbine')[1], /too dear/);
  assert.equal(state('Walker')[0], true); assert.match(state('Walker')[1], /yours/);
  assert.equal(state('Twin Colts')[0], true); assert.match(state('Twin Colts')[1], /hands full/);
  assert.equal(state('Whiskey')[0], true);
  assert.equal(state('Smoke Pot')[0], false);
});
test('the warm-up is free', () => {
  const { root } = shop({ money: 0, phase: 'lobby' });
  assert.match(text(root), /everything is free/); assert.equal(cards(root).some(c => /\boff\b/.test(c.className) && /Buffalo/.test(text(c))), false);
});
test('the game is told when the shop opens and closes, and it closes when the shooting starts', () => {
  const { menu, changes } = shop();
  assert.deepEqual(changes, [true]);
  menu.update(16000, 'live', []); assert.equal(menu.isOpen(), false); assert.deepEqual(changes, [true, false]);
  menu.close(); assert.deepEqual(changes, [true, false], 'only real changes');
});
test('what was bought in this buy time can be put back, but not by the second half of a double tap', () => {
  const root = element(), bought = [], undone = []; let now = 1000;
  const menu = createBuyMenu(root, { onBuy: id => bought.push(id), onUndo: id => undone.push(id), clock: () => now });
  menu.update(5000, 'freeze', ['knife', 'revolver'], []); menu.open();
  card(root, 'Walker').click(); assert.deepEqual(bought, ['walker']);
  menu.update(4300, 'freeze', ['knife', 'walker'], ['walker']);
  assert.match(text(card(root, 'Walker')), /undo/); assert.match(text(card(root, 'Walker')), /\$700/);
  now += 150; card(root, 'Walker').click(); assert.deepEqual(undone, [], 'a double tap');
  now += 1000; card(root, 'Walker').click(); assert.deepEqual(undone, ['walker']); assert.deepEqual(bought, ['walker']);
  menu.update(5000, 'freeze', ['knife', 'revolver'], []); menu.handleDigit(2); menu.handleDigit(3); assert.equal(bought.at(-1), 'walker', 'and buy it again');
  menu.update(4300, 'freeze', ['knife', 'walker'], ['walker']); now += 1000; menu.handleDigit(2); menu.handleDigit(3); assert.equal(undone.length, 2, 'by key too');
});
