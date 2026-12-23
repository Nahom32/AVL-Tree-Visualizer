// Renders tree snapshots into an SVG and smoothly tweens between them.
// Nodes are keyed by id, so a rotation shows nodes physically sliding into
// their new positions while edges follow.

const NS = 'http://www.w3.org/2000/svg';
const R = 20;          // node radius
const X_GAP = 54;      // horizontal distance between in-order neighbours
const Y_GAP = 82;      // vertical distance between levels
const PAD = 56;
const MIN_H = 380;  // minimum viewBox height; width follows the stage's aspect ratio

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

export class Renderer {
  constructor(svg) {
    this.svg = svg;
    svg.setAttribute('preserveAspectRatio', 'xMidYMin meet');
    const defs = el('defs', {}, svg);
    const marker = el('marker', {
      id: 'arrowhead', viewBox: '0 0 10 10', refX: '6', refY: '5',
      markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse',
    }, defs);
    el('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'arrowhead' }, marker);

    this.gEdges = el('g', { class: 'edges' }, svg);
    this.gNodes = el('g', { class: 'nodes' }, svg);
    this.gAnno = el('g', { class: 'anno' }, svg);

    this.rot = el('g', { class: 'rot', opacity: 0 }, this.gAnno);
    this.rotPath = el('path', { 'marker-end': 'url(#arrowhead)' }, this.rot);
    this.rotText = el('text', { y: -R - 26, 'text-anchor': 'middle' }, this.rot);
    this.rotState = { x: 0, y: 0, o: 0, fo: 0, to: 0, at: null };

    this.empty = el('text', { class: 'empty', 'text-anchor': 'middle', x: 0, y: 60 }, this.gAnno);
    this.empty.textContent = 'Empty tree — insert a value to begin';

    this.nodes = new Map(); // id -> node view
    this.edges = new Map(); // child id -> edge view
    this.vb = [-MIN_H * 0.8, -PAD, MIN_H * 1.6, MIN_H];
    this.fromVb = this.vb;
    this.toVb = this.vb;
    this.raf = 0;
    this._applyViewBox();
  }

  layout(tree) {
    const pos = new Map();
    const edges = [];
    let i = 0;
    let maxDepth = 0;
    const hOf = (n) => (n ? n.h : 0);
    const walk = (n, depth, parent) => {
      if (!n) return;
      maxDepth = Math.max(maxDepth, depth);
      walk(n.l, depth + 1, n);
      pos.set(n.id, { x: i++ * X_GAP, y: depth * Y_GAP, key: n.key, h: n.h, bf: hOf(n.l) - hOf(n.r) });
      if (parent) edges.push({ p: parent.id, c: n.id });
      walk(n.r, depth + 1, n);
    };
    walk(tree, 0, null);
    const cw = Math.max(0, (i - 1) * X_GAP);
    const ch = maxDepth * Y_GAP;
    const rect = this.svg.getBoundingClientRect();
    const aspect = rect.width && rect.height ? rect.width / rect.height : 1.6;
    const w = Math.max(cw + PAD * 2, MIN_H * aspect);
    const hgt = Math.max(ch + PAD * 2 + 24, MIN_H);
    return { pos, edges, vb: [cw / 2 - w / 2, -PAD - 6, w, hgt], count: i, center: cw / 2 };
  }

  _createNode(id) {
    const g = el('g', { class: 'node' }, this.gNodes);
    el('circle', { class: 'halo', r: R + 7 }, g);
    el('circle', { class: 'body', r: R }, g);
    const key = el('text', { class: 'key', 'text-anchor': 'middle', dy: '0.35em' }, g);
    const bfG = el('g', { class: 'bf', transform: `translate(${R * 0.95}, ${-R * 0.95})` }, g);
    el('rect', { x: -11, y: -8, width: 22, height: 16, rx: 8 }, bfG);
    const bfT = el('text', { 'text-anchor': 'middle', dy: '0.35em' }, bfG);
    const hT = el('text', { class: 'ht', 'text-anchor': 'middle', y: R + 21 }, g);
    const v = { id, g, key, bfG, bfT, hT, x: 0, y: 0, o: 0, s: 0.4, fx: 0, fy: 0, fo: 0, fs: 0, tx: 0, ty: 0, to: 0, ts: 1, leaving: false };
    this.nodes.set(id, v);
    return v;
  }

  _createEdge(c) {
    const line = el('line', { class: 'edge' }, this.gEdges);
    const v = { c, line, p: null, o: 0, fo: 0, to: 1, x1: 0, y1: 0, x2: 0, y2: 0 };
    this.edges.set(c, v);
    return v;
  }

  /** Show `frame`, animating from whatever is currently displayed. */
  render(frame, duration = 600) {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.fallback);
    const L = this.layout(frame.tree);
    const hl = frame.hl || {};

    for (const v of this.nodes.values()) {
      v.fx = v.x; v.fy = v.y; v.fo = v.o; v.fs = v.s;
      if (!L.pos.has(v.id)) { v.leaving = true; v.tx = v.x; v.ty = v.y; v.to = 0; v.ts = 0.5; }
    }
    for (const [id, p] of L.pos) {
      let v = this.nodes.get(id);
      if (!v) {
        v = this._createNode(id);
        v.x = v.fx = p.x; v.y = v.fy = p.y; v.o = v.fo = 0; v.s = v.fs = 0.3;
      }
      v.leaving = false;
      v.tx = p.x; v.ty = p.y; v.to = 1; v.ts = 1;
      v.key.textContent = p.key;
      const len = String(p.key).length;
      v.key.setAttribute('class', `key len${Math.min(len, 4)}`);
      v.bfT.textContent = p.bf > 0 ? `+${p.bf}` : `${p.bf}`;
      v.bfG.setAttribute('class', `bf${Math.abs(p.bf) > 1 ? ' bad' : ''}`);
      v.hT.textContent = `h${p.h}`;
      v.g.setAttribute('class', `node${hl[id] ? ` role-${hl[id]}` : ''}`);
    }

    const live = new Set();
    for (const { p, c } of L.edges) {
      live.add(c);
      let e = this.edges.get(c);
      if (!e) { e = this._createEdge(c); e.o = 0; }
      e.p = p; e.fo = e.o; e.to = 1;
      e.line.setAttribute('class', `edge${hl[p] && hl[c] ? ' hot' : ''}`);
    }
    for (const e of this.edges.values()) {
      if (!live.has(e.c)) { e.fo = e.o; e.to = 0; }
    }

    const rs = this.rotState;
    rs.fo = rs.o;
    if (frame.rot && L.pos.has(frame.rot.at)) {
      rs.at = frame.rot.at; rs.to = 1;
      const right = frame.rot.dir === 'right';
      const r = R + 16;
      const a0 = (right ? 205 : 335) * Math.PI / 180;
      const a1 = (right ? 335 : 205) * Math.PI / 180;
      this.rotPath.setAttribute('d',
        `M ${r * Math.cos(a0)} ${r * Math.sin(a0)} A ${r} ${r} 0 0 ${right ? 1 : 0} ${r * Math.cos(a1)} ${r * Math.sin(a1)}`);
      this.rotText.textContent = right ? 'rotate right ↻' : '↺ rotate left';
    } else {
      rs.to = 0;
    }

    this.empty.style.display = L.count ? 'none' : '';
    this.empty.setAttribute('x', L.center);

    this.fromVb = this.vb;
    this.toVb = L.vb;

    if (duration <= 0) {
      this._step(1);
      this._cleanup();
      return;
    }
    const t0 = performance.now();
    const finish = () => {
      cancelAnimationFrame(this.raf);
      clearTimeout(this.fallback);
      this._step(1);
      this._cleanup();
    };
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      if (t >= 1) { finish(); return; }
      this._step(ease(t));
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    // requestAnimationFrame pauses in background tabs; make sure we always land on the final state.
    this.fallback = setTimeout(finish, duration + 30);
  }

  _step(t) {
    for (const v of this.nodes.values()) {
      v.x = lerp(v.fx, v.tx, t); v.y = lerp(v.fy, v.ty, t);
      v.o = lerp(v.fo, v.to, t); v.s = lerp(v.fs, v.ts, t);
      v.g.setAttribute('transform', `translate(${v.x.toFixed(2)},${v.y.toFixed(2)}) scale(${v.s.toFixed(3)})`);
      v.g.setAttribute('opacity', v.o.toFixed(3));
    }
    for (const e of this.edges.values()) {
      const a = this.nodes.get(e.p);
      const b = this.nodes.get(e.c);
      if (a) { e.x1 = a.x; e.y1 = a.y; }
      if (b) { e.x2 = b.x; e.y2 = b.y; }
      e.o = lerp(e.fo, e.to, t);
      e.line.setAttribute('x1', e.x1); e.line.setAttribute('y1', e.y1);
      e.line.setAttribute('x2', e.x2); e.line.setAttribute('y2', e.y2);
      e.line.setAttribute('opacity', e.o.toFixed(3));
    }
    const rs = this.rotState;
    const n = rs.at != null ? this.nodes.get(rs.at) : null;
    if (n) { rs.x = n.x; rs.y = n.y; }
    rs.o = lerp(rs.fo, rs.to, t);
    this.rot.setAttribute('transform', `translate(${rs.x},${rs.y})`);
    this.rot.setAttribute('opacity', rs.o.toFixed(3));

    this.vb = this.fromVb.map((f, i) => lerp(f, this.toVb[i], t));
    this._applyViewBox();
  }

  _cleanup() {
    for (const [id, v] of this.nodes) {
      if (v.leaving) { v.g.remove(); this.nodes.delete(id); }
    }
    for (const [c, e] of this.edges) {
      if (e.to === 0) { e.line.remove(); this.edges.delete(c); }
    }
  }

  _applyViewBox() {
    this.svg.setAttribute('viewBox', this.vb.map((n) => n.toFixed(2)).join(' '));
  }
}

/** Static mini-diagram used in the "Learn the four cases" cards. tree = [key, left, right]. */
export function miniTree(tree, marks = {}) {
  const pos = [];
  const lines = [];
  let i = 0;
  let maxD = 0;
  const walk = (n, d, parent) => {
    if (!n) return;
    maxD = Math.max(maxD, d);
    const me = { key: n[0], d };
    walk(n[1], d + 1, me);
    me.x = i++ * 34;
    me.y = d * 42;
    pos.push(me);
    walk(n[2], d + 1, me);
    if (parent) lines.push([parent, me]);
  };
  walk(tree, 0, null);
  const w = (i - 1) * 34 + 40;
  const hgt = maxD * 42 + 40;
  let s = `<svg viewBox="-20 -20 ${w} ${hgt}" width="${w * 0.95}" height="${hgt * 0.95}" aria-hidden="true">`;
  for (const [a, b] of lines) s += `<line class="edge" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
  for (const p of pos) {
    s += `<g class="node${marks[p.key] ? ` role-${marks[p.key]}` : ''}" transform="translate(${p.x},${p.y})">` +
      `<circle class="body" r="14"/><text class="key" text-anchor="middle" dy="0.35em">${p.key}</text></g>`;
  }
  return s + '</svg>';
}
