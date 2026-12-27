const test = require('node:test'), assert = require('node:assert');
require('./loom.js');
const { DRAFTS, parse, layers, longestRun } = globalThis.Loom;
const uniq = a => [...new Set(a)].sort();
const pieces = d => layers(uniq(d.threading), uniq(d.treadling), (s, t) => d.tieup[t - 1].includes(s));
const draft = id => DRAFTS.find(d => d.id === id);

test('every draft uses shafts and treadles it has', () => {
  for (const d of DRAFTS) {
    assert(d.threading.every(s => s >= 1 && s <= d.shafts), d.id);
    assert(d.treadling.every(t => d.tieup[t - 1]), d.id);
    assert(d.tieup.flat().every(s => s >= 1 && s <= d.shafts), d.id);
  }
});

test('every draft is one cloth except the double one', () => {
  for (const d of DRAFTS) {
    const p = pieces(d);
    assert(p.every(x => x.kind === 'cloth'), d.id);
    assert.equal(p.length, d.id === 'double' ? 2 : 1, d.id);
  }
});

test('the double cloth separates by colour, red on top', () => {
  assert.deepEqual(pieces(draft('double')).map(p => [p.shafts, p.treadles]), [[[1, 3], [1, 3]], [[2, 4], [2, 4]]]);
});

test('pieces agree with trying every possible set of threads', () => {
  let seed = 7;
  const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  let whole = 0, apart = 0;
  for (let k = 0; k < 1500; k++) {
    const S = 2 + Math.floor(rnd() * 3), T = 2 + Math.floor(rnd() * 3);
    const up = Array.from({ length: S }, () => Array.from({ length: T }, () => rnd() < .5));
    const over = (a, b) => a < S && b >= S ? up[a][b - S] : a >= S && b < S ? !up[b][a - S] : true;
    let splits = false;
    for (let m = 1; m < (1 << (S + T)) - 1 && !splits; m++) {
      let ok = true;
      for (let a = 0; a < S + T && ok; a++) if (m >> a & 1)
        for (let b = 0; b < S + T && ok; b++) if (!(m >> b & 1) && !over(a, b)) ok = false;
      splits = ok;
    }
    const p = layers(up.map((_, i) => i + 1), up[0].map((_, i) => i + 1), (s, t) => up[s - 1][t - 1]);
    assert.equal(p.length > 1, splits);
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      for (const s of p[i].shafts) for (const t of p[j].treadles) assert(up[s - 1][t - 1]);
      for (const t of p[i].treadles) for (const s of p[j].shafts) assert(!up[s - 1][t - 1]);
    }
    splits ? apart++ : whole++;
  }
  assert(whole > 100 && apart > 100);
});

test('thread that is never caught is loose', () => {
  const p = layers([1, 2, 3], [1, 2], (s, t) => s === 3 || s === t);
  assert.deepEqual(p.map(x => x.kind), ['warp', 'cloth']);
});

test('floats', () => {
  assert.equal(longestRun([1, 1, 0, 0], true), 2);
  assert.equal(longestRun([1, 0, 0, 1], true), 2);
  assert.equal(longestRun([1, 1, 1], true), Infinity);
  assert.equal(longestRun([1, 1, 1], false), 3);
});

test('typed sequences', () => {
  assert.deepEqual(parse('1234', 4).value, [1, 2, 3, 4]);
  assert.deepEqual(parse(' 1, 2  3 ', 4).value, [1, 2, 3]);
  assert(parse('125', 4).error && parse('', 4).error && parse('1 x', 4).error);
});
