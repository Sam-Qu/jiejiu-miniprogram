const assert = require('assert');
const copy = require('../utils/copy.js');

assert.ok(copy.DAILY_QUOTES.length >= 7);
assert.ok(copy.COPING_CARDS.length >= 3);
assert.ok(copy.REFUSAL_LINES.length >= 5);

const scenes = copy.COPING_CARDS.map(c => c.scene);
['酒桌上被劝酒', '晚上一个人在家', '压力大'].forEach(name => {
  assert.ok(scenes.indexOf(name) >= 0, 'missing scene ' + name);
});

copy.COPING_CARDS.forEach(card => {
  assert.ok(card.line && card.steps && card.steps.length >= 2);
});

const a = copy.quoteForDate('2026-12-21');
const b = copy.quoteForDate('2026-12-21');
const c = copy.quoteForDate('2026-12-22');
assert.strictEqual(a, b);
assert.ok(a);
assert.notStrictEqual(a, '');
assert.ok(copy.DAILY_QUOTES.indexOf(c) >= 0);

const seen = {};
for (let i = 1; i <= copy.DAILY_QUOTES.length; i++) {
  const day = String(i).padStart(2, '0');
  seen[copy.quoteForDate('2026-01-' + day)] = true;
}
assert.strictEqual(Object.keys(seen).length, copy.DAILY_QUOTES.length);

assert.strictEqual(copy.cardById('stress').scene, '压力大');
assert.strictEqual(copy.cardById('missing').id, copy.COPING_CARDS[0].id);

const banned = /治疗|治愈|疗效|根治/;
copy.DAILY_QUOTES.concat(copy.REFUSAL_LINES).concat(copy.COPING_CARDS.map(c => c.line).concat([].concat.apply([], copy.COPING_CARDS.map(c => c.steps)))).forEach(text => {
  assert.ok(!banned.test(text), 'banned wording: ' + text);
});

console.log('copy tests passed');
