import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createBuyMenu } from '../public/js/buymenu.js';
import { BUYABLE } from '../shared/weapons.js';

const element = () => {
  const on = {};
  return { children: [], hidden: true, textContent: '', className: '', append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; },
    addEventListener(type, fn) { on[type] = fn; }, click() { on.click?.(); } };
};
globalThis.document = { createElement: element };

test('the shop can be tapped: an entry buys, Close closes', () => {
  const root = element(), bought = [], menu = createBuyMenu(root, { onBuy: id => bought.push(id) });
  menu.update(16000, 'freeze'); menu.open();
  const [title, ...rows] = root.children;
  rows[2].click(); assert.deepEqual(bought, [BUYABLE[2]]);
  rows.at(-1).click(); assert.equal(menu.isOpen(), false);
});
