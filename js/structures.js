export class HashTable {
  constructor(capacity = 16) {
    this.capacity = capacity;
    this.buckets = Array.from({ length: capacity }, () => []);
    this.size = 0;
  }
  hash(key) {
    const text = String(key);
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return hash % this.capacity;
  }
  set(key, value) {
    const bucket = this.buckets[this.hash(key)];
    const existing = bucket.find(entry => entry.key === String(key));
    if (existing) { existing.value = value; return; }
    bucket.push({ key: String(key), value }); this.size++;
    if (this.size / this.capacity > 0.75) this.resize();
  }
  get(key) {
    const entry = this.buckets[this.hash(key)].find(item => item.key === String(key));
    return entry ? entry.value : undefined;
  }
  has(key) { return this.buckets[this.hash(key)].some(item => item.key === String(key)); }
  delete(key) {
    const bucket = this.buckets[this.hash(key)];
    const index = bucket.findIndex(item => item.key === String(key));
    if (index < 0) return false;
    bucket.splice(index, 1); this.size--; return true;
  }
  values() { return this.buckets.flatMap(bucket => bucket.map(entry => entry.value)); }
  resize() {
    const oldEntries = this.buckets.flat();
    this.capacity *= 2; this.buckets = Array.from({ length: this.capacity }, () => []); this.size = 0;
    for (const entry of oldEntries) { this.buckets[this.hash(entry.key)].push(entry); this.size++; }
  }
}

export class AVLTree {
  constructor(compare = (a, b) => (a.arrivalTime ?? 0) - (b.arrivalTime ?? 0) || a.id - b.id) {
    this.root = null;
    this.size = 0;
    this.compare = compare;
    this.nodesById = new HashTable();
  }
  height(node) {
    return node ? node.height : 0;
  }
  updateHeight(node) {
    node.height = 1 + Math.max(this.height(node.left), this.height(node.right));
  }
  balanceFactor(node) {
    return node ? this.height(node.left) - this.height(node.right) : 0;
  }
  rotateRight(y) {
    const x = y.left;
    const t2 = x.right;
    x.right = y;
    y.left = t2;
    this.updateHeight(y);
    this.updateHeight(x);
    return x;
  }
  rotateLeft(x) {
    const y = x.right;
    const t2 = y.left;
    y.left = x;
    x.right = t2;
    this.updateHeight(x);
    this.updateHeight(y);
    return y;
  }
  rebalance(node) {
    this.updateHeight(node);
    const balance = this.balanceFactor(node);
    if (balance > 1) {
      if (this.balanceFactor(node.left) < 0) node.left = this.rotateLeft(node.left);
      return this.rotateRight(node);
    }
    if (balance < -1) {
      if (this.balanceFactor(node.right) > 0) node.right = this.rotateRight(node.right);
      return this.rotateLeft(node);
    }
    return node;
  }
  insert(value, compare = this.compare) {
    const id = String(value.id);
    if (this.nodesById.has(id)) throw new Error(`Item ${id} já existe na árvore AVL.`);
    const node = { value, left: null, right: null, height: 1 };
    const insertNode = current => {
      if (!current) return node;
      if (compare(value, current.value) < 0) current.left = insertNode(current.left);
      else current.right = insertNode(current.right);
      return this.rebalance(current);
    };
    this.root = insertNode(this.root);
    this.nodesById.set(id, node);
    this.size++;
    return node;
  }
  minNode(node) {
    let current = node;
    while (current.left) current = current.left;
    return current;
  }
  removeById(id) {
    const target = this.nodesById.get(String(id));
    if (!target) return false;
    const targetValue = target.value;
    const deleteNode = (current, value) => {
      if (!current) return null;
      const cmp = this.compare(value, current.value);
      if (cmp < 0) current.left = deleteNode(current.left, value);
      else if (cmp > 0) current.right = deleteNode(current.right, value);
      else if (current.value.id !== value.id) current.right = deleteNode(current.right, value);
      else {
        if (!current.left || !current.right) return current.left || current.right;
        const successor = this.minNode(current.right);
        current.value = successor.value;
        this.nodesById.set(String(successor.value.id), current);
        current.right = deleteNode(current.right, successor.value);
      }
      return this.rebalance(current);
    };
    this.root = deleteNode(this.root, targetValue);
    this.nodesById.delete(String(id));
    this.size--;
    return true;
  }
  toArray() {
    const result = [];
    const inOrder = node => {
      if (!node) return;
      inOrder(node.left);
      result.push(node.value);
      inOrder(node.right);
    };
    inOrder(this.root);
    return result;
  }
  findById(id) {
    return this.nodesById.get(String(id))?.value;
  }
}

export class BinaryHeap {
  constructor(compare) { this.items = []; this.compare = compare; this.positions = new HashTable(); }
  size() { return this.items.length; }
  isEmpty() { return this.items.length === 0; }
  swap(a, b) {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    this.positions.set(String(this.items[a].id), { index: a }); this.positions.set(String(this.items[b].id), { index: b });
  }
  push(item) {
    const id = String(item.id); if (this.positions.has(id)) throw new Error(`Item ${id} já existe no heap.`);
    this.items.push(item); let index = this.items.length - 1; this.positions.set(id, { index }); this.bubbleUp(index);
  }
  peek() { return this.items[0]; }
  pop() {
    if (this.isEmpty()) return undefined;
    const root = this.items[0]; this.positions.delete(String(root.id));
    const last = this.items.pop();
    if (this.items.length) { this.items[0] = last; this.positions.set(String(last.id), { index: 0 }); this.bubbleDown(0); }
    return root;
  }
  remove(id) {
    const position = this.positions.get(String(id)); if (position === undefined) return undefined; const index = position.index;
    const removed = this.items[index]; this.positions.delete(String(id));
    const last = this.items.pop();
    if (index < this.items.length) { this.items[index] = last; this.positions.set(String(last.id), { index }); if (index > 0 && this.compare(this.items[index], this.items[Math.floor((index - 1) / 2)]) < 0) this.bubbleUp(index); else this.bubbleDown(index); }
    return removed;
  }
  update(id, changes) {
    const position = this.positions.get(String(id)); if (position === undefined) return false; const index = position.index;
    Object.assign(this.items[index], changes);
    if (index > 0 && this.compare(this.items[index], this.items[Math.floor((index - 1) / 2)]) < 0) this.bubbleUp(index); else this.bubbleDown(index);
    return true;
  }
  bubbleUp(start) { let i = start; while (i > 0) { const parent = Math.floor((i - 1) / 2); if (this.compare(this.items[i], this.items[parent]) >= 0) break; this.swap(i, parent); i = parent; } }
  bubbleDown(start) { let i = start; while (true) { const left = 2 * i + 1, right = left + 1; let smallest = i; if (left < this.items.length && this.compare(this.items[left], this.items[smallest]) < 0) smallest = left; if (right < this.items.length && this.compare(this.items[right], this.items[smallest]) < 0) smallest = right; if (smallest === i) break; this.swap(i, smallest); i = smallest; } }
  toArraySorted() {
    const copy = new BinaryHeap(this.compare);
    for (const item of this.items) copy.push(item);
    const result = [];
    while (!copy.isEmpty()) result.push(copy.pop());
    return result;
  }
}

export const comparePatients = (a, b) => a.risk - b.risk || a.arrivalTime - b.arrivalTime || a.id - b.id;
export const compareDoctors = (a, b) => a.completedCount - b.completedCount || a.lastAssignedAt - b.lastAssignedAt || a.id - b.id;