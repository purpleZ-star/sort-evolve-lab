const test = require('node:test');
const assert = require('node:assert/strict');
const { baseline, trace, verifier, search } = require('../web/engine');

function execute(input, pairs) {
  const arr = input.slice();
  for (const [i,j] of pairs) {
    if (arr[i] > arr[j]) [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sorted(arr) {
  return arr.every((x,i) => i === 0 || x >= arr[i - 1]);
}

test('verify all 40,320 permutations of the default eight inputs independently', () => {
  const arr = [1,2,3,4,5,6,7,8];
  const { pairs, depth } = search(8, 4).run();
  assert.equal(pairs.length, 19);
  assert.equal(depth, 6);
  let checked = 0;
  function visit(i) {
    if (i === arr.length) {
      assert.ok(sorted(execute(arr, pairs)));
      checked++;
      return;
    }
    for (let j=i; j<arr.length; j++) {
      [arr[i],arr[j]] = [arr[j],arr[i]];
      visit(i+1);
      [arr[i],arr[j]] = [arr[j],arr[i]];
    }
  }
  visit(0);
  assert.equal(checked, 40320);
});

test('bit-parallel verification matches simple execution, including incorrect networks', () => {
  for (let n=4; n<=8; n++) {
    const verify = verifier(n);
    const base = baseline(n);
    assert.equal(base.length, n * (n - 1) / 2);
    const best = search(n, 4).run().pairs;
    const cases = [[], base, best, [...best, ...base], ...base.map((_, i) => base.slice(i)),
      ...best.map((_, i) => best.filter((_, j) => i !== j))];
    for (const pairs of cases) {
      const result = verify(pairs);
      let failures = 0;
      for (let x=0; x<2**n; x++) {
        const input = Array.from({length:n},(_,i) => (x >> i) & 1);
        const actual = execute(input, pairs);
        if (!sorted(actual)) failures++;
        assert.deepEqual(execute(input, result.pairs), actual);
      }
      assert.equal(result.failures, failures);
      if (failures) assert.ok(!sorted(execute(result.example, pairs)));
      else assert.equal(result.example, null);
    }
  }
});

test('all displayed champions sort correctly and improve monotonically', () => {
  for (let n=4; n<=8; n++) {
    for (const seed of [0, 4, 42, 999999]) {
      const session = search(n, seed);
      session.run();
      session.step();
      assert.equal(session.checked, 1 + 120 * 48);
      let previous = baseline(n).length;
      for (const item of session.history) {
        assert.equal(item.failures, 0);
        assert.ok(item.pairs.length <= previous);
        previous = item.pairs.length;
        for (let x=0; x<2**n; x++) {
          const input = Array.from({length:n},(_,i) => (x >> i) & 1);
          assert.ok(sorted(execute(input, item.pairs)));
        }
      }
    }
  }
});

test('same seed reproduces each discovery, with or without pauses', () => {
  const a = search(8, 4), b = search(8, 4);
  for (let i=0; i<50; i++) b.step();
  a.run();
  b.run();
  assert.deepEqual(a.history, b.history);
  assert.equal(a.history.find(h=>h.pairs.length===19).generation,87);
});

test('trace keeps the input, supports repeated and negative values and records swaps', () => {
  const values = [4,-1,4,0];
  const steps = trace(values,baseline(4));
  assert.deepEqual(values, [4,-1,4,0]);
  assert.deepEqual(steps.at(-1).output, [-1,0,4,4]);
  assert.deepEqual(steps[0], { i:0, j:1, left:4, right:-1, swapped:true, output:[-1,4,4,0] });
  assert.equal(steps[1].swapped, false);
});

test('reject inappropriate dimensions, seeds or generation budgets', () => {
  for (const n of [3, 9, 4.5]) assert.throws(() => search(n), RangeError);
  for (const seed of [-1, 1.2, NaN]) assert.throws(() => search(8, seed), RangeError);
  for (const t of [Infinity, -1, 1.5]) assert.throws(() => search(8, 4, t), RangeError);
  assert.deepEqual(search(8, 0, 0).run().pairs, baseline(8));
});

test('removing the first comparison of the demo introduces twelve binary failures', () => {
  const { pairs } = search().run();
  const cut = pairs.slice(1);
  const { failures, example } = verifier(8)(cut);
  assert.equal(failures, 12);
  assert.ok(!sorted(execute(example, cut)));
});
