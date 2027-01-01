/* Each [i, j] sends the smaller value to i and the larger to j, i < j. */
const EvoSort = (() => {
  function baseline(n) {
    const pairs = [];
    for (let end = n - 1; end > 0; end--) {
      for (let i = 0; i < end; i++) pairs.push([i, i + 1]);
    }
    return pairs;
  }

  function trace(input, pairs) {
    const values = input.slice();
    return pairs.map(([i, j]) => {
      const left = values[i], right = values[j];
      if (left > right) [values[i], values[j]] = [right, left];
      return { i, j, left, right, swapped: left > right, output: values.slice() };
    });
  }

  function depth(n, pairs) {
    const last = Array(n).fill(0);
    for (const [i, j] of pairs) last[i] = last[j] = 1 + Math.max(last[i], last[j]);
    return Math.max(...last);
  }

  // One bit per input. AND/OR compute min/max on 32 binary inputs in parallel.
  function verifier(n) {
    if (!Number.isInteger(n) || n < 4 || n > 8) throw new RangeError('Use 4–8 inputs');
    const words = Math.ceil(2 ** n / 32);
    const initial = new Int32Array(n * words);
    for (let x = 0; x < 2 ** n; x++) {
      for (let i = 0; i < n; i++) {
        if (x & (1 << i)) initial[i * words + (x >>> 5)] |= 1 << (x % 32);
      }
    }
    const wires = new Int32Array(initial.length);
    return function evaluate(network) {
      wires.set(initial);
      const pairs = [];
      for (const pair of network) {
        const a = pair[0] * words, b = pair[1] * words;
        let changed = 0;
        for (let w = 0; w < words; w++) {
          const lo = wires[a + w], hi = wires[b + w];
          changed |= lo & ~hi;
          wires[a + w] = lo & hi;
          wires[b + w] = lo | hi;
        }
        // Remove a comparison only when no binary input ever triggers it.
        if (changed) pairs.push(pair);
      }
      let failures = 0, example = null;
      for (let w = 0; w < words; w++) {
        let bad = 0;
        for (let i = w; i < (n - 1) * words; i += words) bad |= wires[i] & ~wires[i + words];
        if (bad && example === null) {
          const x = w * 32 + 31 - Math.clz32(bad);
          example = Array.from({ length: n }, (_, i) => (x >> i) & 1);
        }
        for (; bad; bad &= bad - 1) failures++;
      }
      return { pairs, failures, example, depth: depth(n, pairs) };
    };
  }

  function randomIndex(seed) {
    let state = seed >>> 0;
    return limit => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return Math.floor(state / 4294967296 * limit);
    };
  }

  function mutate(parent, n, pick) {
    const net = parent.slice();
    const count = 1 + (pick(4) === 0 ? pick(3) + 1 : 0);
    for (let k = 0; k < count; k++) {
      const a = pick(n), b = (a + 1 + pick(n - 1)) % n;
      const pair = a < b ? [a, b] : [b, a];
      const pos = pick(net.length);
      const op = pick(10);
      if (!net.length || op < 4) net.splice(pick(net.length + 1), 0, pair);
      else if (op < 7) net[pos] = pair;
      else if (op < 9) {
        const target = pick(net.length);
        const [moved] = net.splice(pos, 1);
        net.splice(target, 0, moved);
      } else net.splice(pos, 1);
    }
    return net;
  }

  function search(n = 8, seed = 4, budget = 120) {
    if (!Number.isSafeInteger(budget) || budget < 0) throw new RangeError('Invalid budget');
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid seed');
    const evaluate = verifier(n), pick = randomIndex(seed);
    const initial = evaluate(baseline(n));
    const rank = (a, b) => a.failures - b.failures ||
      a.pairs.length - b.pairs.length || a.depth - b.depth;
    let pool = [initial], generation = 0, checked = 1;
    const history = [{ generation, ...initial }];
    function step() {
      if (generation >= budget) return;
      generation++;
      const candidates = [];
      for (let i = 0; i < 48; i++) {
        const parent = pool[pick(pool.length)];
        candidates.push(evaluate(mutate(parent.pairs, n, pick)));
        checked++;
      }
      // Elitism retains a correct champion. Prefer new variants on ties.
      candidates.push(...pool);
      candidates.sort(rank);
      const best = candidates[0];
      if (rank(best, history.at(-1)) < 0) history.push({ generation, ...best });
      const seen = new Set();
      pool = [];
      for (const candidate of candidates) {
        const key = candidate.pairs.map(([a, b]) => String.fromCharCode(65 + 8 * a + b)).join('');
        if (seen.has(key)) continue;
        seen.add(key);
        pool.push(candidate);
        if (pool.length === 12) break;
      }
    }
    return {
      step, history, n, seed, budget,
      get best() { return history.at(-1); },
      get generation() { return generation; },
      get checked() { return checked; },
      get done() { return generation >= budget; },
      run() { while (!this.done) step(); return this.best; }
    };
  }

  return { baseline, trace, depth, verifier, search };
})();
if (typeof module !== 'undefined') module.exports = EvoSort;
