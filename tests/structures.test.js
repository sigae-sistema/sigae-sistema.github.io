import test from 'node:test';
import assert from 'node:assert/strict';
import { HashTable, AVLTree, BinaryHeap, comparePatients, compareDoctors } from '../js/structures.js';

test('HashTable insere, busca, atualiza e remove', () => {
  const h = new HashTable(4); h.set('a', 1); h.set('a', 2);
  assert.equal(h.size, 1); assert.equal(h.get('a'), 2); assert.equal(h.has('a'), true);
  assert.equal(h.delete('a'), true); assert.equal(h.delete('a'), false); assert.equal(h.get('a'), undefined);
});

test('HashTable resolve colisões por encadeamento e redimensiona', () => {
  const h = new HashTable(2);
  for (let i = 0; i < 100; i++) h.set(`chave-${i}`, i);
  assert.ok(h.capacity > 2); assert.equal(h.size, 100);
  for (let i = 0; i < 100; i++) assert.equal(h.get(`chave-${i}`), i);
});

test('Árvore AVL preserva ordem, balanceia e remove nós com 0, 1 e 2 filhos', () => {
  const tree = new AVLTree();
  [1, 2, 3, 4, 5, 6, 7].forEach(id => tree.insert({ id, arrivalTime: id * 100 }));
  assert.ok(tree.height(tree.root) <= 3);
  assert.deepEqual(tree.toArray().map(x => x.id), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(tree.removeById(4), true);
  assert.equal(tree.removeById(1), true);
  assert.equal(tree.removeById(7), true);
  assert.deepEqual(tree.toArray().map(x => x.id), [2, 3, 5, 6]);
  [2, 3, 5, 6].forEach(id => assert.equal(tree.removeById(id), true));
  assert.equal(tree.size, 0); assert.equal(tree.root, null);
});

test('Árvore AVL localiza nó por ID em índice auxiliar', () => {
  const tree = new AVLTree(); tree.insert({ id: 7, arrivalTime: 100, name: 'A' });
  assert.equal(tree.findById(7).name, 'A'); assert.equal(tree.findById(8), undefined);
});

test('Heap organiza pacientes por risco, chegada e ID', () => {
  const h = new BinaryHeap(comparePatients);
  [{id:3,risk:2,arrivalTime:1},{id:2,risk:1,arrivalTime:5},{id:1,risk:1,arrivalTime:5},{id:4,risk:1,arrivalTime:3}].forEach(x=>h.push(x));
  assert.deepEqual([h.pop().id,h.pop().id,h.pop().id,h.pop().id], [4,1,2,3]);
});

test('Heap atualiza e remove item por ID mantendo posições', () => {
  const h = new BinaryHeap(comparePatients);
  [{id:1,risk:4,arrivalTime:1},{id:2,risk:3,arrivalTime:2},{id:3,risk:5,arrivalTime:3}].forEach(x=>h.push(x));
  assert.equal(h.update(3,{risk:1}), true); assert.equal(h.peek().id,3);
  assert.equal(h.remove(3).id,3); assert.equal(h.remove(99), undefined); assert.equal(h.size(),2);
  assert.equal(h.pop().id,2);
});

test('Heap rejeita IDs duplicados', () => {
  const h = new BinaryHeap(comparePatients); h.push({id:1,risk:1,arrivalTime:1});
  assert.throws(() => h.push({id:1,risk:2,arrivalTime:2}), /já existe/);
});

test('Heap de médicos desempata por carga, tempo sem atribuição e ID', () => {
  const h = new BinaryHeap(compareDoctors);
  [{id:3,completedCount:0,lastAssignedAt:10},{id:2,completedCount:0,lastAssignedAt:5},{id:1,completedCount:1,lastAssignedAt:0}].forEach(x=>h.push(x));
  assert.equal(h.pop().id,2); assert.equal(h.pop().id,3); assert.equal(h.pop().id,1);
});