// Two side panels (one per window) share one stored plan list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newPlan } from '../src/shared/schema.js';
import { mergePlans, samePlans } from '../src/shared/sync.js';

const plan = (name) => newPlan(name);
const names = (plans) => plans.map((p) => p.name);
const renamed = (p, name) => ({ ...p, name });

test('takes the other panel’s edit, addition and deletion', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(plan);
  const d = plan('d');
  const merged = mergePlans([a, b, c], [a, b, c], [renamed(a, 'a2'), c, d]);
  assert.deepEqual(names(merged), ['a2', 'c', 'd']);
});

test('keeps what this panel changed and has not saved yet', () => {
  const [a, b] = ['a', 'b'].map(plan);
  const mine = renamed(b, 'b-mine');
  const added = plan('new-here');
  const merged = mergePlans([a, b], [a, mine, added], [renamed(a, 'a-theirs'), b]);
  assert.deepEqual(names(merged), ['a-theirs', 'b-mine', 'new-here']);
  assert.equal(merged[1], mine, 'the same object, so open editors stay bound to it');
});

test('a plan deleted here stays deleted', () => {
  const [a, b] = ['a', 'b'].map(plan);
  assert.deepEqual(names(mergePlans([a, b], [a], [a, b])), ['a']);
});

test('an edit wins over the other panel’s deletion', () => {
  const [a, b] = ['a', 'b'].map(plan);
  assert.deepEqual(names(mergePlans([a, b], [a, renamed(b, 'b2')], [a])), ['a', 'b2']);
});

test('unchanged plans keep their objects, whatever the key order', () => {
  const a = plan('a');
  const shuffled = Object.fromEntries(Object.entries(a).reverse());
  assert.equal(mergePlans([shuffled], [a], [shuffled])[0], a);
});

test('samePlans compares content in order', () => {
  const [a, b] = ['a', 'b'].map(plan);
  assert.equal(samePlans([a, b], [structuredClone(a), b]), true);
  assert.equal(samePlans([a, b], [b, a]), false);
  assert.equal(samePlans([a], [renamed(a, 'x')]), false);
});
