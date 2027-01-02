'use strict';

const $ = id => document.getElementById(id);
const icons = {
  book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  shuffle: '<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 3-2h3m-3 3 3-3-3-3"/>',
  back: '<path d="M5 5v14M19 5 9 12l10 7z" fill="currentColor"/>',
  next: '<path d="M19 5v14M5 5l10 7-10 7z" fill="currentColor"/>',
  play: '<path d="M7 4.8v14.4L19 12z" fill="currentColor"/>',
  pause: '<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  arrow: '<path d="M3 12h18m-7-7 7 7-7 7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.75 2.75 0 1 1 4 2.5Q12 12 12 14m0 3v.1"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path stroke-width="2.5" d="m4 12 5 5L20 6"/>',
  run: '<path d="m13 2-9 12h7l-1 8 10-13h-8z"/>'
};
function icon(name, size = 17) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${icons[name]}</svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => {
  el.outerHTML = icon(el.dataset.icon, el.dataset.icon === 'help' ? 15 : 17);
});

let selected = 1;
const demo = [7, 4, 8, 5, 2, 6, 1, 3];
const sizes = [4,5,6,7,8];
const speeds = [1, 2, 4, 0.5];
let speed = 0, session, input, current, steps, step, base = false;
let playing = null, running = null;
let onChart;

// Keep the controls in the DOM so playback never moves keyboard focus.
function setPorts(ports, values) {
  if (ports.childElementCount !== values.length) {
    ports.replaceChildren(...values.map(() => document.createElement('button')));
  }
  values.forEach((value, i) => {
    const button = ports.children[i];
    button.textContent = value;
    button.setAttribute('aria-label', '追踪数字 ' + value);
    button.setAttribute('aria-pressed', value === selected);
  });
}

for (const ports of [$('inputs'), $('outputs')]) {
  ports.onclick = event => {
    if (event.target.tagName !== 'BUTTON') return;
    selected = Number(event.target.textContent);
    plotNetwork();
  };
}

function plotNetwork() {
  const { n } = session;
  const svg = $('diagram');
  const { width: w, height: h } = svg.getBoundingClientRect();
  const compact = w < 480;
  const r = compact ? 12 : 14;
  const margin = compact ? 27 : 46;
  const delta = (w - 2 * margin) / steps.length;
  const gap = Math.min((h - 2 * (r + 8)) / (n - 1), 54);
  const y = i => (h - gap * (n - 1)) / 2 + i * gap;
  const x = t => margin + t * delta;
  const cursor = x(step);
  const partial = step > 0 && step < steps.length;
  const values = steps[step - 1]?.output ?? input;
  svg.parentElement.style.setProperty('--spacing', gap + 'px');
  svg.parentElement.style.setProperty('--diameter', 2*r + 'px');
  setPorts($('inputs'), input);
  setPorts($('outputs'), steps.at(-1).output);

  const paths = new Map(input.map((v,i) => [v, `M${r} ${y(i)}`]));
  let markers = '', active = '';
  steps.forEach(({ i, j, left, right, swapped }, t) => {
    const mid = x(t + 0.5);
    const ya = y(i), yb = y(j);
    if (swapped) {
      for (const [value, from, to] of [[left,ya,yb], [right,yb,ya]]) {
        paths.set(value, paths.get(value) + `H${x(t)}C${mid} ${from} ${mid} ${to} ${x(t+1)} ${to}`);
      }
    } else {
      markers += `<path d="M${mid} ${ya}V${yb}" stroke="#7280a4" stroke-dasharray="2 4"/>
        <circle cx="${mid}" cy="${ya}" r="2.7" stroke="${left === selected ? 'var(--trace)' : 'var(--wire)'}"/>
        <circle cx="${mid}" cy="${yb}" r="2.7" stroke="${right === selected ? 'var(--trace)' : 'var(--wire)'}"/>`;
    }
    if (partial && t === step - 1) {
      active = `<rect x="${x(t)}" y="${ya-r}" width="${delta}" height="${yb-ya+r*2}" rx="6" fill="#ffffff1f"/>`;
    }
  });

  // Draw the selected path last to keep it visible at every crossing.
  function line(value) {
    const d = paths.get(value) + 'H' + (w-r);
    const focus = value === selected;
    const weight = (compact ? 1.6 : 2.2) + (focus ? 1.4 : 0);
    return `<path d="${d}" stroke="var(--panel)" stroke-width="${weight+3}"/>
      <path d="${d}" stroke="${focus ? 'var(--trace)' : 'var(--wire)'}" stroke-width="${weight}"/>`;
  }
  const lines = input.filter(v => v !== selected).map(line).join('');
  const readout = partial ? values.map((v,i) => `
    <g transform="translate(${cursor} ${y(i)})">
      <circle r="${r*.85}" fill="${v === selected ? 'var(--trace)' : '#36446a'}"/>
      <text y=".355em" text-anchor="middle" font-size="12" font-weight="700"
        fill="${v === selected ? 'var(--panel)' : 'white'}">${v}</text>
    </g>`).join('') : '';
  svg.innerHTML = `<defs>
    <clipPath id="past"><rect width="${step === steps.length ? w : cursor}" height="${h}"/></clipPath>
    <g id="ribbons" fill="none" stroke-linecap="round">
      ${lines}${line(selected)}<g fill="var(--panel)" stroke-width="1.5">${markers}</g>
    </g>
    </defs><use href="#ribbons" opacity=".28"/><use href="#ribbons" clip-path="url(#past)"/>${active}${readout}`;
  svg.setAttribute('aria-label', `追踪数字 ${selected}，输入 ${input.join(' ')}，执行 ${step} 次比较后，得到 ${values.join(' ')}`);
}

function seek(index, overview = false) {
  step = Math.max(0, Math.min(index, steps.length));
  $('scrub').value = step;
  $('scrub').style.setProperty('--value', 100 * step / steps.length + '%');
  $('counter').textContent = step + ' / ' + steps.length;
  $('back').disabled = step === 0;
  $('next').disabled = step === steps.length;
  const op = steps[step-1];
  let info = '从左向右播放，观察数字怎样交换位置';
  if (op) info = `第 ${step} 步 · 比较 ${op.left} 和 ${op.right}，${op.swapped ? '交换位置' : '保持原位'}`;
  if (overview) {
    info = `排序完成 · 比较 ${step} 次，交换 ${steps.filter(s=>s.swapped).length} 次`;
  }
  $('caption').textContent = info;
  plotNetwork();
}

function showNetwork() {
  pause();
  current = base ? session.history[0] : session.best;
  $('original').setAttribute('aria-pressed', base);
  $('optimized').setAttribute('aria-pressed', !base);
  steps = EvoSort.trace(input, current.pairs);
  $('scrub').max = steps.length;
  seek(steps.length, true);
}

function setPlayButton(isPlaying) {
  const name = isPlaying ? '暂停排序' : '播放排序';
  $('play').innerHTML = icon(isPlaying ? 'pause' : 'play', 18);
  $('play').title = name;
  $('play').setAttribute('aria-label', name);
}
function pause() {
  clearInterval(playing);
  playing = null;
  setPlayButton(false);
}
function play() {
  stopSearch();
  if (step === steps.length) seek(0);
  setPlayButton(true);
  playing = setInterval(() => {
    seek(step + 1, step + 1 === steps.length);
    if (step === steps.length) pause();
  }, 610 / speeds[speed]);
}

function plotHistory() {
  $('tip').hidden = true;
  const svg = $('chart');
  const { width: w, height: h } = svg.getBoundingClientRect();
  const { history, generation, budget, n } = session;
  const high = history[0].pairs.length;
  const tick = n === 8 ? 2 : 1;
  const low = high - tick * Math.max(2, Math.ceil((high - session.best.pairs.length) / tick));
  const x = t => 30 + (w - 52) * t / budget;
  const y = v => 17 + (h - 49) * (high - v) / (high - low);
  let grid = '', dots = '', path = 'M' + x(0) + ' ' + y(high);
  for (let value = low; value <= high; value += tick) {
    grid += `<text x="0" y="${y(value)+4}">${value}</text><path stroke="#e3e6f1" stroke-dasharray="4 4" d="M30 ${y(value)}H${w-22}"/>`;
  }
  for (let t = 0; t <= budget; t += w > 520 ? 20 : 30) {
    grid += `<text x="${x(t)}" y="${h-6}" text-anchor="middle">${t}${t===budget?' 代':''}</text>`;
  }
  let last = Infinity;
  for (const item of history) {
    if (last === item.pairs.length) continue;
    last = item.pairs.length;
    const cx = x(item.generation), cy = y(last);
    path += `H${cx}V${cy}`;
    dots += `<circle cx="${cx}" cy="${cy}" r="3.5"/>`;
  }
  path += 'H' + x(generation);
  svg.innerHTML = `<defs><linearGradient id="wash" x2="0" y2="1">
    <stop stop-color="#6556ff" stop-opacity=".17"/><stop offset="1" stop-color="#6556ff" stop-opacity=".02"/>
    </linearGradient></defs><g fill="#717b92" font-size="11">${grid}</g>
    <path d="${path}V${h-28}H30Z" fill="url(#wash)"/>
    <path d="${path}" stroke="#6356f3" fill="none" stroke-width="2.6" stroke-linejoin="round"/>
    <g fill="white" stroke="#6356f3" stroke-width="2">${dots}</g>
    <circle cx="${x(generation)}" cy="${y(last)}" r="4.5" fill="#6356f3"/>
    <line id="rule" visibility="hidden" y1="10" y2="${h-27}" stroke="#6556ff" stroke-dasharray="3 4"/>`;
  onChart = event => {
    const offset = event.clientX - svg.getBoundingClientRect().left;
    const t = Math.min(generation, Math.max(0, Math.round((offset-30)*budget/(w-52))));
    const item = history.findLast(item => item.generation <= t);
    $('tip').textContent = `第 ${t} 代 · ${item.pairs.length} 次 · ${item.depth} 层`;
    $('tip').hidden = false;
    $('tip').style.left = Math.max(0,Math.min(w-$('tip').offsetWidth,x(t)+8))+'px';
    $('rule').setAttribute('x1', x(t));
    $('rule').setAttribute('x2', x(t));
    $('rule').setAttribute('visibility', 'visible');
  };
}

function results() {
  const { history, best, generation, n, checked, budget } = session;
  const original = history[0];
  const from = original.pairs.length, to = best.pairs.length;
  $('before').textContent = from;
  $('after').textContent = to;
  $('gain').textContent = '↓ ' + (100 * (from - to) / from).toFixed(1) + '%';
  $('layers').textContent = original.depth + ' → ' + best.depth;
  $('passed').textContent = (2**n - best.failures) + ' / ' + 2**n;
  $('generations').textContent = `第 ${generation} / ${budget} 代`;
  $('checked').textContent = `已评估 ${checked.toLocaleString('en-US')} 个方案`;
  const first = history.find(item => item.pairs.length === to);
  $('finding').textContent = from === to
    ? '从固定轮数的冒泡排序开始，寻找比较次数更少的方案。'
    : `第 ${first.generation} 代首次达到 ${to} 次比较，比冒泡基线少 ${from-to} 次。`;
  plotHistory();
}

function searchStatus() {
  const ready = !session.generation;
  const status = running ? '进化中' : session.done ? '进化完成' : ready ? '等待运行' : '已暂停';
  $('status').innerHTML = (session.done ? icon('check',14) : '') + status;
  $('status').classList.toggle('active', !session.done);
  $('run').innerHTML = running ? icon('pause') + '暂停进化'
    : (ready || session.done) ? icon('run', 19) + '运行进化' : icon('play') + '继续进化';
}

function stopSearch() {
  if (!running) return;
  clearInterval(running);
  running = null;
  searchStatus();
}

function reset(n, seed, complete = false) {
  stopSearch();
  base = false;
  if (selected > n) selected = 1;
  if (input?.length !== n) input = demo.filter(x=>x <= n);
  session = EvoSort.search(n,seed);
  if (complete) session.run();
  for (const el of $('size').children) el.setAttribute('aria-pressed', Number(el.textContent) === n);
  results();
  searchStatus();
  showNetwork();
}

function evolve() {
  if (!$('seed').reportValidity()) return;
  const seed = $('seed').valueAsNumber;
  if (session.done || session.seed !== seed) reset(session.n, seed);
  pause();
  base = false;
  showNetwork();
  running = setInterval(() => {
    const old = session.best;
    session.step();
    if (session.best !== old) showNetwork();
    results();
    if (session.done) stopSearch();
  }, 40);
  searchStatus();
}

function counterexample() {
  const pairs = session.best.pairs.filter((_,i) => i !== +$('drop').value);
  const { failures, example } = EvoSort.verifier(session.n)(pairs);
  if (!failures) {
    $('example').textContent = '删掉这一步后，所有输入仍能排对。找到一个更短的方案！';
    return;
  }
  const out = EvoSort.trace(example, pairs).at(-1).output;
  const bad = out.findIndex((x,i)=>x>out[i+1]);
  const marked = out.map((value,i)=>i === bad || i === bad+1 ? `<mark>${value}</mark>` : value);
  $('example').innerHTML = `有 ${failures} 组输入出错。比如下面这组，输出中有 1 排在 0 前面。
    <div>输入　${example.join(' ')}</div><div>输出　${marked.join(' ')}</div>`;
}

function openDialog(id) {
  pause();
  stopSearch();
  $(id).showModal();
}
function proof() {
  const { n, best } = session;
  $('proofInfo').textContent = `进化方案通过了全部 ${2**n} 组二进制输入，能正确排序任意 ${n} 个可比较的数。`;
  $('drop').replaceChildren(...best.pairs.map(([i,j],k) =>
    new Option(`第 ${k+1} 步 · 比较位置 ${i+1} 和 ${j+1}`, k)));
  counterexample();
  openDialog('proof');
}

function exportCode() {
  const { n } = session;
  $('exportInfo').textContent = `${base ? '冒泡基线' : '进化方案'} · ${n} 个数 · ${current.pairs.length} 次比较。复制或下载后可直接用 Node.js 运行。`;
  $('source').textContent = `// EvoSort: ${n} numbers, ${current.pairs.length} comparisons
function sort${n}(values) {
  if (!Array.isArray(values) || values.length !== ${n} ||
      !Array.from(values).every(Number.isFinite)) {
    throw new TypeError('Expected ${n} finite numbers');
  }
  const a = values.slice();
${current.pairs.map(([i,j]) => `  if (a[${i}] > a[${j}]) [a[${i}], a[${j}]] = [a[${j}], a[${i}]];`).join('\n')}
  return a;
}

console.log(sort${n}([${input.join(', ')}]));
`;
  openDialog('code');
}

$('optimized').onclick = () => { base = false; showNetwork(); };
$('original').onclick = () => { stopSearch(); base = true; showNetwork(); };
$('shuffle').onclick = () => {
  stopSearch();
  const before = input.join();
  do {
    for (let i=input.length-1; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [input[i],input[j]] = [input[j],input[i]];
    }
  } while (input.join() === before);
  showNetwork();
  play();
};
$('scrub').oninput = e => { stopSearch(); pause(); seek(+e.target.value); };
$('back').onclick = () => { stopSearch(); pause(); seek(step-1); };
$('next').onclick = () => { stopSearch(); pause(); seek(step+1); };
$('play').onclick = () => playing ? pause() : play();
$('speed').onclick = () => {
  speed = (speed+1) % speeds.length;
  $('speed').textContent = speeds[speed] + '×';
  if (playing) { pause(); play(); }
};

for (const size of sizes) {
  const choice = document.createElement('button');
  choice.textContent = size;
  choice.onclick = () => {
    if (!$('seed').reportValidity()) return;
    if (size !== session.n) reset(size, $('seed').valueAsNumber);
  };
  $('size').append(choice);
}
$('dice').onclick = () => {
  $('seed').value = (session.seed + 1 + Math.floor(Math.random()*999999)) % 1000000;
  reset(session.n, $('seed').valueAsNumber);
};
$('seed').oninput = () => {
  stopSearch();
  if ($('seed').validity.valid) reset(session.n, $('seed').valueAsNumber);
};
$('run').onclick = () => running ? stopSearch() : evolve();
$('chart').onpointermove = e => onChart(e);
$('chart').onpointerleave = () => {
  $('tip').hidden = true;
  $('rule').setAttribute('visibility','hidden');
};
$('challenge').onclick = $('verify').onclick = proof;
$('drop').onchange = counterexample;
$('about').onclick = () => openDialog('guide');
$('export').onclick = exportCode;
$('save').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([$('source').textContent], {type:'text/javascript'}));
  link.download = `evosort-${session.n}-${base?'baseline':session.seed}.js`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
}
reset(8, 4, true);
const resize = new ResizeObserver(() => { plotNetwork(); plotHistory(); });
resize.observe($('diagram'));
resize.observe($('chart'));
