import assert from 'node:assert/strict';
import test from 'node:test';
import { encode } from '@jridgewell/sourcemap-codec';
import { compareConsumers } from './consumers.mjs';

const truth = { source: 'a.js', line: 0, col: 0 };

test('consumer line-crossing behavior is captured', async () => {
  const map = { version: 3, sources: ['a.js'], names: [], mappings: 'AAAA;' };
  const result = await compareConsumers(map, 1, 0, truth);

  assert.equal(result.trace.verdict, 'UNMAPPED');
  assert.equal(result.mozilla.verdict, 'UNMAPPED');
  assert.equal(result.node.verdict, 'EXACT');
});

test('consumer behavior for duplicate generated positions is captured', async () => {
  const mappings = encode([[[0, 0, 0, 0], [0, 1, 1, 0]]]);
  const map = { version: 3, sources: ['a.js', 'b.js'], names: [], mappings };
  const result = await compareConsumers(map, 0, 0, truth);

  assert.equal(result.trace.source, 'a.js');
  assert.equal(result.mozilla.source, 'b.js');
  assert.equal(result.node.source, 'b.js');
});

test('consumer queries reject invalid generated positions', async () => {
  const map = { version: 3, sources: ['a.js'], names: [], mappings: 'AAAA' };
  await assert.rejects(compareConsumers(map, -1, 0, truth), RangeError);
});

test('consumers classify an empty mapping as unmapped', async () => {
  const map = { version: 3, sources: ['a.js'], names: [], mappings: '' };
  const result = await compareConsumers(map, 0, 0, truth);

  assert.equal(result.trace.verdict, 'UNMAPPED');
  assert.equal(result.mozilla.verdict, 'UNMAPPED');
  assert.equal(result.node.verdict, 'UNMAPPED');
});
