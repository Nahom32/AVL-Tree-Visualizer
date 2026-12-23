import { AVLTree, CODE } from './avl.js';
import { Renderer, miniTree } from './renderer.js';

const $ = (id) => document.getElementById(id);
const svg = $('tree');
const renderer = new Renderer(svg);

let tree = new AVLTree();
let frames = [];
let history = [];   // { label, detail, start, end }
let idx = 0;
let playing = false;
let timer = 0;
let speed = 1;

const CASE_TEXT = {
  LL: 'LL case → right rotation',
  RR: 'RR case → left rotation',
  LR: 'LR case → left + right rotation',
  RL: 'RL case → right + left rotation',
};

const stepDelay = () => 1150 / speed;
const animDuration = () => Math.min(700, 0.62 * stepDelay());

// ---------- timeline / playback ----------

function reset() {
  stop();
  tree = new AVLTree();
  frames = [{ tree: null, msg: 'Empty tree. Insert a value to begin.', hl: {}, code: null, rotations: 0 }];
  history = [];
  idx = 0;
  renderHistory();
  show(0, 0);
}

function show(i, duration = animDuration()) {
  idx = Math.max(0, Math.min(i, frames.length - 1));
  const f = frames[idx];
  renderer.render(f, duration);
  updatePanel(f);
  $('scrub').max = frames.length - 1;
  $('scrub').value = idx;
  $('stepLabel').textContent = `${idx} / ${frames.length - 1}`;
  highlightHistory();
}

function tick() {
  if (idx < frames.length - 1) {
    show(idx + 1);
    timer = setTimeout(tick, stepDelay());
  } else {
    stop();
  }
}

function play(delay = 0) {
  if (idx >= frames.length - 1) return;
  playing = true;
  $('playBtn').textContent = '❚❚';
  $('playBtn').setAttribute('aria-label', 'Pause');
  clearTimeout(timer);
  if (delay) timer = setTimeout(tick, delay);
  else tick();
}

function stop() {
  playing = false;
  clearTimeout(timer);
  $('playBtn').textContent = '▶';
  $('playBtn').setAttribute('aria-label', 'Play');
}

function togglePlay() {
  if (playing) stop();
  else if (idx >= frames.length - 1) { /* nothing left */ } else play();
}

/** Append frames from one operation and start playing them. */
function enqueue(label, result) {
  const start = frames.length;
  frames.push(...result.frames);
  const caseList = result.cases || [];
  history.push({
    label,
    detail: !result.ok ? (label.startsWith('search') ? 'not found' : 'no change')
      : caseList.length ? `<b>${caseList.join(' ')}</b>` : label.startsWith('search') ? 'found' : '',
    start,
    end: frames.length - 1,
  });
  renderHistory();
  if (!playing) {
    if (idx < start - 1) show(start - 1, 0);
    play();
  } else {
    $('scrub').max = frames.length - 1;
    $('stepLabel').textContent = `${idx} / ${frames.length - 1}`;
  }
}

// ---------- side panel ----------

function updatePanel(f) {
  $('message').textContent = f.msg;

  const out = $('output');
  if (f.output) {
    out.hidden = false;
    out.innerHTML = f.output.length ? f.output.map((k) => `<span>${k}</span>`).join('') : '<em class="muted">—</em>';
  } else {
    out.hidden = true;
  }

  const badge = $('caseBadge');
  if (f.caseLabel) {
    if (badge.textContent !== CASE_TEXT[f.caseLabel] || badge.hidden) {
      badge.textContent = CASE_TEXT[f.caseLabel];
      badge.hidden = false;
      badge.style.animation = 'none';
      void badge.offsetWidth;
      badge.style.animation = '';
    }
  } else {
    badge.hidden = true;
  }

  const count = (n) => (n ? 1 + count(n.l) + count(n.r) : 0);
  $('statNodes').textContent = count(f.tree);
  $('statHeight').textContent = f.tree ? f.tree.h : 0;
  $('statRot').textContent = f.rotations || 0;

  const codeEl = $('code');
  if (f.code && CODE[f.code.algo]) {
    const algo = CODE[f.code.algo];
    $('codeTitle').textContent = `Pseudocode · ${algo.title}`;
    codeEl.innerHTML = algo.lines
      .map((l) => `<span class="ln${l.label === f.code.label ? ' on' : ''}">${escapeHtml(l.text)}</span>`)
      .join('');
    const on = codeEl.querySelector('.on');
    if (on) scrollWithin(codeEl, on);
  }
}

/** Scroll `child` into view inside `box` without scrolling the page. */
function scrollWithin(box, child) {
  const top = child.offsetTop - box.offsetTop;
  if (top < box.scrollTop) box.scrollTop = top;
  else if (top + child.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + child.offsetHeight - box.clientHeight;
}

function escapeHtml(s) {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

function renderHistory() {
  const ol = $('history');
  if (!history.length) {
    ol.innerHTML = '<li class="muted">No operations yet.</li>';
    return;
  }
  ol.innerHTML = history
    .map((h, i) => `<li data-frame="${h.start}" data-i="${i}"><span class="op">${h.label}</span><span class="det">${h.detail}</span></li>`)
    .join('');
  ol.scrollTop = ol.scrollHeight;
  highlightHistory();
}

function highlightHistory() {
  for (const li of $('history').querySelectorAll('li[data-i]')) {
    const h = history[+li.dataset.i];
    li.classList.toggle('on', idx >= h.start && idx <= h.end);
  }
}

// ---------- operations ----------

function parseValues(raw) {
  const parts = raw.split(/[\s,;]+/).filter(Boolean);
  if (!parts.length) throw new Error('Type a number first (or several, separated by commas).');
  if (parts.length > 40) throw new Error('Please enter at most 40 values at a time.');
  return parts.map((p) => {
    if (!/^-?\d+$/.test(p)) throw new Error(`"${p}" isn't a whole number.`);
    const n = Number(p);
    if (n < -999 || n > 9999) throw new Error('Use values between -999 and 9999.');
    return n;
  });
}

function runOp(op, values) {
  for (const v of values) {
    if (op === 'insert') enqueue(`insert ${v}`, tree.insert(v));
    else if (op === 'delete') enqueue(`delete ${v}`, tree.delete(v));
    else if (op === 'search') enqueue(`search ${v}`, tree.search(v));
  }
}

function handleOp(op) {
  const input = $('valueInput');
  try {
    const values = parseValues(input.value);
    $('inputError').textContent = '';
    runOp(op, values);
    input.value = '';
  } catch (e) {
    $('inputError').textContent = e.message;
  }
  input.focus();
}

$('opForm').addEventListener('submit', (e) => { e.preventDefault(); handleOp('insert'); });
for (const b of document.querySelectorAll('.op-row button[data-op]:not([type=submit])')) {
  b.addEventListener('click', () => handleOp(b.dataset.op));
}

$('randomBtn').addEventListener('click', () => {
  let v;
  let guard = 0;
  do { v = 1 + Math.floor(Math.random() * 99); } while (tree.has(v) && ++guard < 200);
  runOp('insert', [v]);
});

$('travBtn').addEventListener('click', () => {
  const kind = $('travSelect').value;
  enqueue(kind.replace('order', '-order'), tree.traverse(kind));
});

$('clearBtn').addEventListener('click', reset);

// ---------- demos ----------

const DEMOS = {
  LL: { insert: [30, 20, 10] },
  RR: { insert: [10, 20, 30] },
  LR: { insert: [30, 10, 20] },
  RL: { insert: [10, 30, 20] },
  asc: { insert: Array.from({ length: 15 }, (_, i) => i + 1) },
  del: { setup: [50, 30, 70, 20, 40, 60, 80, 10], delete: [50, 40] },
};

function runDemo(name) {
  const d = DEMOS[name];
  reset();
  if (d.setup) {
    d.setup.forEach((k) => tree.insertQuiet(k));
    frames.push({
      tree: tree.snapshot(), hl: {}, code: null, rotations: 0,
      msg: `Starting tree built from ${d.setup.join(', ')}. Watch what happens when we delete ${d.delete.join(' and then ')}.`,
    });
    history.push({ label: 'setup', detail: `${d.setup.length} nodes`, start: 1, end: 1 });
  }
  if (d.insert) runOp('insert', d.insert);
  if (d.delete) {
    runOp('delete', d.delete);
    // Give students a moment to look at the starting tree before deleting.
    stop();
    show(1, 0);
    play(2600);
  }
}

for (const b of document.querySelectorAll('[data-demo]')) {
  b.addEventListener('click', () => {
    runDemo(b.dataset.demo);
    document.querySelector('.stage').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
}

// ---------- player controls ----------

$('playBtn').addEventListener('click', togglePlay);
$('prevBtn').addEventListener('click', () => { stop(); show(idx - 1); });
$('nextBtn').addEventListener('click', () => { stop(); show(idx + 1); });
$('firstBtn').addEventListener('click', () => { stop(); show(0); });
$('lastBtn').addEventListener('click', () => { stop(); show(frames.length - 1); });
$('scrub').addEventListener('input', (e) => { stop(); show(+e.target.value, 180); });
$('speedSelect').addEventListener('change', (e) => { speed = +e.target.value; });
$('history').addEventListener('click', (e) => {
  const li = e.target.closest('li[data-frame]');
  if (li) { stop(); show(+li.dataset.frame); }
});

$('showH').addEventListener('change', (e) => svg.classList.toggle('hide-h', !e.target.checked));
$('showBF').addEventListener('change', (e) => svg.classList.toggle('hide-bf', !e.target.checked));

document.addEventListener('keydown', (e) => {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); stop(); show(idx + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); stop(); show(idx - 1); }
  else if (e.key === 'Home') { e.preventDefault(); stop(); show(0); }
  else if (e.key === 'End') { e.preventDefault(); stop(); show(frames.length - 1); }
});

// ---------- theme ----------

const root = document.documentElement;
try {
  const saved = localStorage.getItem('avl-theme');
  if (saved) root.dataset.theme = saved;
} catch { /* storage unavailable */ }
$('themeBtn').addEventListener('click', () => {
  const dark = root.dataset.theme
    ? root.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('avl-theme', root.dataset.theme); } catch { /* ignore */ }
});

// ---------- learn cards ----------

const CASES = [
  {
    id: 'LL', title: 'Left-Left', op: 'Right rotation',
    text: 'The node is left-heavy (+2) and its left child leans left too (+1 or 0). One right rotation lifts the middle node up.',
    before: [30, [20, [10]]], after: [20, [10], [30]],
    marksB: { 30: 'imbalanced', 20: 'pivot' }, marksA: { 20: 'balanced' },
  },
  {
    id: 'RR', title: 'Right-Right', op: 'Left rotation',
    text: 'The mirror image: right-heavy (−2) and its right child leans right (−1 or 0). One left rotation fixes it.',
    before: [10, null, [20, null, [30]]], after: [20, [10], [30]],
    marksB: { 10: 'imbalanced', 20: 'pivot' }, marksA: { 20: 'balanced' },
  },
  {
    id: 'LR', title: 'Left-Right', op: 'Left, then right',
    text: 'Left-heavy (+2), but the left child leans right (−1): a zig-zag. Rotate left at the child to straighten it, then right at the node.',
    before: [30, [10, null, [20]]], after: [20, [10], [30]],
    marksB: { 30: 'imbalanced', 10: 'pivot', 20: 'pivot2' }, marksA: { 20: 'balanced' },
  },
  {
    id: 'RL', title: 'Right-Left', op: 'Right, then left',
    text: 'Right-heavy (−2), but the right child leans left (+1). Rotate right at the child, then left at the node.',
    before: [10, null, [30, [20]]], after: [20, [10], [30]],
    marksB: { 10: 'imbalanced', 30: 'pivot', 20: 'pivot2' }, marksA: { 20: 'balanced' },
  },
];

$('cases').innerHTML = CASES.map((c) => `
  <article class="case">
    <h3>${c.title} <span class="pill">${c.op}</span></h3>
    <div class="diag">${miniTree(c.before, c.marksB)}<span class="arrow">→</span>${miniTree(c.after, c.marksA)}</div>
    <p>${c.text}</p>
    <button data-case="${c.id}">Watch it animate</button>
  </article>`).join('');
for (const b of document.querySelectorAll('[data-case]')) {
  b.addEventListener('click', () => {
    runDemo(b.dataset.case);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

reset();

// Shareable links: ?demo=LR  or  ?keys=10,20,30  (add &speed=2 to change speed)
const params = new URLSearchParams(location.search);
if (params.has('speed') && ['0.5', '1', '2', '4'].includes(params.get('speed'))) {
  speed = +params.get('speed');
  $('speedSelect').value = params.get('speed');
}
if (params.has('demo') && DEMOS[params.get('demo')]) runDemo(params.get('demo'));
else if (params.has('keys')) {
  try { runOp('insert', parseValues(params.get('keys'))); } catch (e) { $('inputError').textContent = e.message; }
}
