// Extract steps, their results, and CSV in and out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, toCsv } from '../src/shared/csv.js';
import { datasetValues, fillBlock, unknownPlaceholders } from '../src/shared/data.js';
import { Results } from '../src/shared/results.js';
import { newBlock, newDataset, newPlan, sanitizeBlock, sanitizePlan } from '../src/shared/schema.js';

const step = (type, props) => ({ ...newBlock(type), ...props });

test('the saved name is always a valid placeholder', () => {
  assert.equal(sanitizeBlock(step('extract', { name: 'Order ID!' })).name, 'Order_ID_');
  assert.equal(sanitizeBlock(step('extract', { name: 'index' })).name, '');
});

test('read text fills later fields, never selectors, and is not expanded again', () => {
  const b = step('type', { selector: '#f-{{id}}', text: '{{id}} {{who}}' });
  const out = fillBlock(b, { id: '7', who: 'bo' }, { id: '{{who}}' }, 0);
  assert.equal(out.selector, '#f-7');
  assert.equal(out.text, '{{who}} bo');
});

test('a read value is known only after its Extract step, and not in a selector', () => {
  const read = step('extract', { selector: '#a', name: 'code' });
  const use = step('type', { selector: '#b', text: '{{code}}' });
  const plan = (blocks) => ({ ...newPlan(), blocks });
  assert.deepEqual(unknownPlaceholders(plan([read, use])), []);
  assert.deepEqual(unknownPlaceholders(plan([use, read])), ['code']);
  assert.deepEqual(unknownPlaceholders(plan([read, { ...use, selector: '#{{code}}' }])), ['code']);
  assert.deepEqual(unknownPlaceholders(plan([{ ...read, enabled: false }, use])), ['code']);
});

test('results: one line per run, or per list row with the run’s own values repeated', () => {
  const r = new Results();
  r.add({ run: 0, name: 'title', value: 'A' });
  r.add({ run: 0, row: 1, loop: 'x', name: 'price', value: '1' });
  r.add({ run: 0, row: 2, loop: 'x', name: 'price', value: '2' });
  r.add({ run: 1, name: 'title', value: 'B' });
  assert.deepEqual(r.table(), [['run', 'row', 'title', 'price'], [1, 1, 'A', '1'], [1, 2, 'A', '2'], [2, '', 'B', '']]);
  assert.deepEqual(r.lists(), [{ name: 'title', values: ['A', 'A', 'B'] }, { name: 'price', values: ['1', '2', ''] }]);
});

test('parseCsv handles quotes, newlines in cells, ";" and tabs', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi""\nbye"\r\n\r\n'), [['a', 'b'], ['x, y', 'say "hi"\nbye']]);
  assert.deepEqual(parseCsv('name;price\nbo;1,5'), [['name', 'price'], ['bo', '1,5']]);
  assert.deepEqual(parseCsv('a\tb\n1\t'), [['a', 'b'], ['1', '']]);
});

test('toCsv quotes cells and writes formulas as text', () => {
  assert.equal(toCsv([['=1+1', '-5', 'a,b', '@x']]), '\uFEFF\'=1+1,-5,"a,b",\'@x\r\n');
});

test('a "rows" data set keeps blank values in place and survives saving', () => {
  const plan = { ...newPlan(), datasets: [{ ...newDataset('a', '\nx\n'), split: 'rows' }] };
  assert.deepEqual(datasetValues(sanitizePlan(plan).plan.datasets[0]), ['', 'x', '']);
});
