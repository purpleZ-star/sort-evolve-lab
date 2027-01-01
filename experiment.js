'use strict';

// Compare the 8-input demo with a fixed range of consecutive seeds.
const { search } = require('./web/engine');
const demo = search();
const { pairs, depth } = demo.run();
const first = demo.history.find(item => item.pairs.length === pairs.length);
console.log(`8 个输入，种子 ${demo.seed}，共 ${demo.budget} 代`);
console.log(`比较次数 ${demo.history[0].pairs.length} → ${pairs.length}，并行层数 ${demo.history[0].depth} → ${depth}`);
console.log(`第 ${first.generation} 代首次达到 ${pairs.length} 次比较，最终比较位置如下（从 1 开始）`);
console.log(pairs.map(([i,j])=>`(${i+1},${j+1})`).join(' '));

if (process.argv.includes('--sweep')) {
  const frequencies = new Map();
  let total = 0;
  for (let seed = 0; seed < 100; seed++) {
    const count = search(8, seed).run().pairs.length;
    frequencies.set(count, (frequencies.get(count) || 0) + 1);
    total += count;
  }
  console.log('种子 0 到 99 的结果');
  for (const [size, runs] of [...frequencies].sort(([a],[b]) => a-b)) {
    console.log(`${size} 次比较，${runs} 次实验`);
  }
  console.log(`平均 ${total / 100} 次比较`);
}
