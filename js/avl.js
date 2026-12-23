// AVL tree model that records a "frame" (snapshot + explanation) for every
// step of an operation, so the UI can replay it as an animation.

let nextId = 1;

class Node {
  constructor(key) {
    this.id = nextId++;
    this.key = key;
    this.left = null;
    this.right = null;
    this.parent = null;
    this.height = 1;
  }
}

const h = (n) => (n ? n.height : 0);
const bal = (n) => (n ? h(n.left) - h(n.right) : 0);
const upd = (n) => { n.height = 1 + Math.max(h(n.left), h(n.right)); };
const fmt = (b) => (b > 0 ? `+${b}` : `${b}`);

/** Build a highlight map from [node, role] pairs, skipping null nodes. */
function H(...pairs) {
  const out = {};
  for (const [node, role] of pairs) if (node) out[node.id] = role;
  return out;
}

const REBALANCE = [
  { label: 'up', text: '  for each ancestor n, up to the root:' },
  { label: 'height', text: '    n.height ← 1 + max(h(L), h(R))' },
  { label: 'bf', text: '    bf ← h(L) − h(R)' },
  { label: 'LL', text: '    bf > 1,  bf(L) ≥ 0: rotR(n)         ▹ LL' },
  { label: 'LR', text: '    bf > 1,  bf(L) < 0: rotL(L), rotR(n) ▹ LR' },
  { label: 'RR', text: '    bf < −1, bf(R) ≤ 0: rotL(n)         ▹ RR' },
  { label: 'RL', text: '    bf < −1, bf(R) > 0: rotR(R), rotL(n) ▹ RL' },
];

export const CODE = {
  insert: {
    title: 'Insert',
    lines: [
      { label: 'start', text: 'insert(T, key):' },
      { label: 'descend', text: '  walk down: key < node.key ? left : right' },
      { label: 'dup', text: '  if key = node.key: stop  (no duplicates)' },
      { label: 'attach', text: '  attach new leaf(key) at the empty spot' },
      ...REBALANCE,
      { label: 'done', text: '  done — every node has |bf| ≤ 1' },
    ],
  },
  delete: {
    title: 'Delete',
    lines: [
      { label: 'start', text: 'delete(T, key):' },
      { label: 'descend', text: '  walk down from the root to find key' },
      { label: 'missing', text: '  if not found: stop' },
      { label: 'simple', text: '  if node has ≤ 1 child: splice it out' },
      { label: 'succ', text: '  else: s ← min(node.right)  ▹ successor' },
      { label: 'swap', text: '        put s in node’s place' },
      ...REBALANCE,
      { label: 'done', text: '  done — every node has |bf| ≤ 1' },
    ],
  },
  search: {
    title: 'Search',
    lines: [
      { label: 'start', text: 'search(T, key):' },
      { label: 'loop', text: '  node ← root; while node ≠ null:' },
      { label: 'found', text: '    if key = node.key: return node' },
      { label: 'step', text: '    node ← key < node.key ? left : right' },
      { label: 'missing', text: '  return NOT FOUND' },
    ],
  },
  inorder: {
    title: 'In-order traversal (L, N, R)',
    lines: [
      { label: 'start', text: 'inorder(n):' },
      { label: 'null', text: '  if n = null: return' },
      { label: 'left', text: '  inorder(n.left)' },
      { label: 'visit', text: '  visit(n)' },
      { label: 'right', text: '  inorder(n.right)' },
    ],
  },
  preorder: {
    title: 'Pre-order traversal (N, L, R)',
    lines: [
      { label: 'start', text: 'preorder(n):' },
      { label: 'null', text: '  if n = null: return' },
      { label: 'visit', text: '  visit(n)' },
      { label: 'left', text: '  preorder(n.left)' },
      { label: 'right', text: '  preorder(n.right)' },
    ],
  },
  postorder: {
    title: 'Post-order traversal (L, R, N)',
    lines: [
      { label: 'start', text: 'postorder(n):' },
      { label: 'null', text: '  if n = null: return' },
      { label: 'left', text: '  postorder(n.left)' },
      { label: 'right', text: '  postorder(n.right)' },
      { label: 'visit', text: '  visit(n)' },
    ],
  },
  levelorder: {
    title: 'Level-order traversal (BFS)',
    lines: [
      { label: 'start', text: 'levelorder(T):' },
      { label: 'init', text: '  queue ← [root]' },
      { label: 'loop', text: '  while queue not empty:' },
      { label: 'visit', text: '    n ← dequeue(); visit(n)' },
      { label: 'push', text: '    enqueue(n.left, n.right) if not null' },
    ],
  },
};

export class AVLTree {
  constructor() {
    this.root = null;
    this.rotations = 0;
  }

  snapshot() {
    const s = (n) => (n ? { id: n.id, key: n.key, h: n.height, l: s(n.left), r: s(n.right) } : null);
    return s(this.root);
  }

  has(key) {
    let n = this.root;
    while (n) {
      if (key === n.key) return true;
      n = key < n.key ? n.left : n.right;
    }
    return false;
  }

  _recorder(F, algo) {
    return (label, msg, hl = {}, extra = {}) => {
      F.push({ tree: this.snapshot(), msg, hl, code: { algo, label }, rotations: this.rotations, ...extra });
    };
  }

  // ---------- structural helpers ----------

  _replace(u, v) {
    if (!u.parent) this.root = v;
    else if (u.parent.left === u) u.parent.left = v;
    else u.parent.right = v;
    if (v) v.parent = u.parent;
  }

  _rotateRight(y) {
    const x = y.left;
    const t2 = x.right;
    this._replace(y, x);
    x.right = y; y.parent = x;
    y.left = t2; if (t2) t2.parent = y;
    upd(y); upd(x);
    this.rotations++;
    return x;
  }

  _rotateLeft(y) {
    const x = y.right;
    const t2 = x.left;
    this._replace(y, x);
    x.left = y; y.parent = x;
    y.right = t2; if (t2) t2.parent = y;
    upd(y); upd(x);
    this.rotations++;
    return x;
  }

  /** Rotate at `z` in direction `dir`, recording before/after frames. Returns the new subtree root. */
  _rotate(z, dir, rec, label, caseLabel, intro) {
    const y = dir === 'right' ? z.left : z.right;
    const moved = dir === 'right' ? y.right : y.left;
    rec(label, intro, H([z, 'imbalanced'], [y, 'pivot'], [moved, 'moved']),
      { caseLabel, rot: { at: z.id, dir } });
    const top = dir === 'right' ? this._rotateRight(z) : this._rotateLeft(z);
    const side = dir === 'right' ? 'right' : 'left';
    const other = dir === 'right' ? 'left' : 'right';
    let msg = `${dir === 'right' ? 'Right' : 'Left'} rotation at ${z.key}: ${y.key} moves up, and ${z.key} becomes its ${side} child.`;
    if (moved) msg += ` ${y.key}'s old ${side} subtree (${moved.key}) is re-attached as ${z.key}'s ${other} child.`;
    rec(label, msg, H([top, 'balanced'], [z, 'balanced'], [moved, 'moved']), { caseLabel });
    return top;
  }

  /** Walk from `node` to the root, updating heights and fixing imbalances. */
  _rebalanceUp(node, rec) {
    const cases = [];
    while (node) {
      upd(node);
      rec('height', `Update height of ${node.key}: 1 + max(${h(node.left)}, ${h(node.right)}) = ${node.height}.`,
        H([node, 'current']));
      const b = bal(node);
      const bad = Math.abs(b) > 1;
      rec('bf', `Balance factor of ${node.key} = h(left) − h(right) = ${h(node.left)} − ${h(node.right)} = ${fmt(b)}. ${bad ? 'That is outside [−1, +1] — unbalanced!' : 'OK, within [−1, +1].'}`,
        H([node, bad ? 'imbalanced' : 'current']));

      if (b > 1) {
        const y = node.left;
        const cb = bal(y);
        if (cb >= 0) {
          cases.push('LL');
          node = this._rotate(node, 'right', rec, 'LL', 'LL',
            `Left-Left case: ${node.key} is left-heavy (${fmt(b)}) and its left child ${y.key} is ${cb === 0 ? 'even (0)' : 'left-heavy (+1)'}. Fix with one RIGHT rotation at ${node.key}.`);
        } else {
          cases.push('LR');
          const x = y.right;
          rec('LR', `Left-Right case: ${node.key} is left-heavy (${fmt(b)}) but its left child ${y.key} is right-heavy (${fmt(cb)}). A single rotation won't work — we need two.`,
            H([node, 'imbalanced'], [y, 'pivot'], [x, 'pivot2']), { caseLabel: 'LR' });
          this._rotate(y, 'left', rec, 'LR', 'LR',
            `Step 1 of 2: rotate LEFT at ${y.key}. This turns the zig-zag into a straight Left-Left line.`);
          node = this._rotate(node, 'right', rec, 'LR', 'LR',
            `Step 2 of 2: now it's a Left-Left shape, so rotate RIGHT at ${node.key}.`);
        }
      } else if (b < -1) {
        const y = node.right;
        const cb = bal(y);
        if (cb <= 0) {
          cases.push('RR');
          node = this._rotate(node, 'left', rec, 'RR', 'RR',
            `Right-Right case: ${node.key} is right-heavy (${fmt(b)}) and its right child ${y.key} is ${cb === 0 ? 'even (0)' : 'right-heavy (−1)'}. Fix with one LEFT rotation at ${node.key}.`);
        } else {
          cases.push('RL');
          const x = y.left;
          rec('RL', `Right-Left case: ${node.key} is right-heavy (${fmt(b)}) but its right child ${y.key} is left-heavy (${fmt(cb)}). A single rotation won't work — we need two.`,
            H([node, 'imbalanced'], [y, 'pivot'], [x, 'pivot2']), { caseLabel: 'RL' });
          this._rotate(y, 'right', rec, 'RL', 'RL',
            `Step 1 of 2: rotate RIGHT at ${y.key}. This turns the zig-zag into a straight Right-Right line.`);
          node = this._rotate(node, 'left', rec, 'RL', 'RL',
            `Step 2 of 2: now it's a Right-Right shape, so rotate LEFT at ${node.key}.`);
        }
      }
      node = node.parent;
    }
    return cases;
  }

  // ---------- operations ----------

  insert(key) {
    const F = [];
    const rec = this._recorder(F, 'insert');
    rec('start', `Insert ${key}.`);

    if (!this.root) {
      this.root = new Node(key);
      rec('attach', `The tree is empty, so ${key} becomes the root.`, H([this.root, 'new']));
      rec('done', `Inserted ${key}.`, H([this.root, 'new']), { final: true });
      return { frames: F, ok: true, cases: [] };
    }

    const path = {};
    let cur = this.root;
    let leaf;
    for (;;) {
      if (key === cur.key) {
        rec('dup', `${key} is already in the tree — duplicates are not allowed.`, H([cur, 'found']), { final: true });
        return { frames: F, ok: false, cases: [] };
      }
      const goLeft = key < cur.key;
      rec('descend', `${key} ${goLeft ? '<' : '>'} ${cur.key}, so go ${goLeft ? 'left' : 'right'}.`, { ...path, [cur.id]: 'current' });
      path[cur.id] = 'path';
      const next = goLeft ? cur.left : cur.right;
      if (!next) {
        leaf = new Node(key);
        leaf.parent = cur;
        if (goLeft) cur.left = leaf; else cur.right = leaf;
        rec('attach', `Empty spot found: attach ${key} as the ${goLeft ? 'left' : 'right'} child of ${cur.key}.`, { ...path, [leaf.id]: 'new' });
        break;
      }
      cur = next;
    }

    rec('up', `Now walk back up toward the root, updating heights and checking balance factors.`, H([leaf, 'new']));
    const cases = this._rebalanceUp(leaf.parent, rec);
    const summary = cases.length ? ` Rotations used: ${cases.join(', ')}.` : ' No rotation was needed.';
    rec('done', `Inserted ${key}. The tree is balanced.${summary}`, H([leaf, 'new']), { final: true });
    return { frames: F, ok: true, cases };
  }

  delete(key) {
    const F = [];
    const rec = this._recorder(F, 'delete');
    rec('start', `Delete ${key}.`);

    const path = {};
    let node = this.root;
    while (node && node.key !== key) {
      const goLeft = key < node.key;
      rec('descend', `${key} ${goLeft ? '<' : '>'} ${node.key}, so go ${goLeft ? 'left' : 'right'}.`, { ...path, [node.id]: 'current' });
      path[node.id] = 'path';
      node = goLeft ? node.left : node.right;
    }
    if (!node) {
      rec('missing', `${key} is not in the tree, nothing to delete.`, path, { final: true });
      return { frames: F, ok: false, cases: [] };
    }

    rec('descend', `Found ${key}.`, { ...path, [node.id]: 'delete' });
    let start;
    if (!node.left || !node.right) {
      const child = node.left || node.right;
      start = node.parent;
      rec('simple', child
        ? `${key} has one child (${child.key}). Remove ${key} and let ${child.key} take its place.`
        : `${key} is a leaf. Simply remove it.`,
      H([node, 'delete'], [child, 'successor']));
      this._replace(node, child);
      rec('simple', `Removed ${key}.`, H([child, 'successor']));
    } else {
      let s = node.right;
      rec('succ', `${key} has two children. Find its in-order successor: the smallest key in its right subtree. Step right to ${s.key}…`,
        H([node, 'delete'], [s, 'current']));
      while (s.left) {
        s = s.left;
        rec('succ', `…then keep going left: ${s.key}.`, H([node, 'delete'], [s, 'current']));
      }
      rec('succ', `The successor is ${s.key}. It will replace ${key}, keeping the BST order intact.`,
        H([node, 'delete'], [s, 'successor']));

      if (s.parent !== node) {
        start = s.parent;
        this._replace(s, s.right);
        s.right = node.right;
        s.right.parent = s;
      } else {
        start = s;
      }
      this._replace(node, s);
      s.left = node.left;
      s.left.parent = s;
      s.height = node.height;
      rec('swap', `${s.key} moves into ${key}'s position and ${key} is gone.`, H([s, 'successor']));
    }

    let cases = [];
    if (start) {
      rec('up', `Walk back up from ${start.key} toward the root, updating heights and checking balance factors. (Deletion may need several rotations.)`, H([start, 'current']));
      cases = this._rebalanceUp(start, rec);
    }
    const summary = cases.length ? ` Rotations used: ${cases.join(', ')}.` : ' No rotation was needed.';
    rec('done', `Deleted ${key}. The tree is balanced.${summary}`, {}, { final: true });
    return { frames: F, ok: true, cases };
  }

  search(key) {
    const F = [];
    const rec = this._recorder(F, 'search');
    rec('start', `Search for ${key}.`);
    const path = {};
    let n = this.root;
    let steps = 0;
    while (n) {
      steps++;
      if (n.key === key) {
        rec('found', `${key} = ${n.key}. Found it after ${steps} comparison${steps > 1 ? 's' : ''}!`, { ...path, [n.id]: 'found' }, { final: true });
        return { frames: F, ok: true };
      }
      const goLeft = key < n.key;
      rec('step', `${key} ${goLeft ? '<' : '>'} ${n.key}, so go ${goLeft ? 'left' : 'right'}.`, { ...path, [n.id]: 'current' });
      path[n.id] = 'path';
      n = goLeft ? n.left : n.right;
    }
    rec('missing', `Reached an empty spot: ${key} is not in the tree (${steps} comparison${steps === 1 ? '' : 's'}).`, path, { final: true });
    return { frames: F, ok: false };
  }

  traverse(kind) {
    const F = [];
    const rec = this._recorder(F, kind);
    const output = [];
    const visited = {};
    rec('start', `${CODE[kind].title}.`, {}, { output: [] });
    const visit = (n) => {
      output.push(n.key);
      rec('visit', `Visit ${n.key}.`, { ...visited, [n.id]: 'current' }, { output: [...output] });
      visited[n.id] = 'visited';
    };
    if (kind === 'levelorder') {
      const q = this.root ? [this.root] : [];
      while (q.length) {
        const n = q.shift();
        visit(n);
        if (n.left) q.push(n.left);
        if (n.right) q.push(n.right);
      }
    } else {
      const walk = (n) => {
        if (!n) return;
        if (kind === 'preorder') visit(n);
        walk(n.left);
        if (kind === 'inorder') visit(n);
        walk(n.right);
        if (kind === 'postorder') visit(n);
      };
      walk(this.root);
    }
    const note = kind === 'inorder' && output.length ? ' Notice: in-order always gives sorted keys in a BST.' : '';
    rec('start', output.length ? `Done: ${output.join(', ')}.${note}` : 'The tree is empty.', visited, { output, final: true });
    return { frames: F, ok: true };
  }

  /** Insert without recording frames (used to set up demos quickly). */
  insertQuiet(key) {
    const saved = this.rotations;
    this.insert(key);
    this.rotations = saved;
  }
}
