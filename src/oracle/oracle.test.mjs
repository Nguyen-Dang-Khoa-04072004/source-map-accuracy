import assert from 'node:assert/strict';
import test from 'node:test';
import { findMarkers, judge, listLookup } from './oracle.mjs';

const sources = ['a.js', 'b.js'];
const truth = { source: 'a.js', line: 4, col: 2 };
const cases = [
  { decoded: [[], [[10, 0, 4, 2]]], verdict: 'EXACT' },
  { decoded: [[], [[10, 0, 4, 0]]], verdict: 'SAME_LINE' },
  { decoded: [[], [[10, 0, 9, 0]]], verdict: 'WRONG_LINE', kind: 'EXPLICIT' },
  { decoded: [[], [[3, 0, 9, 0]]], verdict: 'WRONG_LINE', kind: 'INHERITED_SAMELINE' },
  { decoded: [[[0, 0, 9, 0]], []], verdict: 'WRONG_LINE', kind: 'INHERITED_CROSSLINE' },
  { decoded: [[], [[10, 1, 4, 2]]], verdict: 'WRONG_FILE', kind: 'EXPLICIT' },
  { decoded: [[], [[10]]], verdict: 'UNMAPPED', kind: 'EXPLICIT' },
  { decoded: [[], []], verdict: 'UNMAPPED', kind: 'INHERITED_NONE' },
  { decoded: [[], [[11, 0, 4, 2]]], verdict: 'UNMAPPED', kind: 'INHERITED_NONE' },
];

test('judge classifies verdicts and separates explicit from inherited violations', () => {
  for (const { decoded, verdict, kind } of cases) {
    const result = judge(decoded, (index) => sources[index], 1, 10, truth);
    assert.equal(result.verdict, verdict);
    assert.equal(result.violation, kind !== undefined);
    assert.equal(result.kind, kind ?? null);
  }
});

test('judge reports ambiguous origins and mappings inherited across lines', () => {
  const ambiguous = judge(
    [[], [[10, 0, 9, 0], [10, 0, 4, 2]]],
    (index) => sources[index],
    1,
    10,
    truth,
  );
  assert.equal(ambiguous.verdict, 'EXACT');
  assert.equal(ambiguous.ambiguous, true);

  const inherited = judge([[[0, 0, 4, 2]], []], (index) => sources[index], 1, 10, truth);
  assert.equal(inherited.verdict, 'EXACT');
  assert.equal(inherited.crossline, true);
});

test('listLookup returns every segment at the selected generated position', () => {
  const decoded = [[], [[3, 0, 1, 0], [3, 1, 2, 0], [8, 0, 3, 0]]];
  assert.deepEqual(listLookup(decoded, 1, 5), {
    line: 1,
    col: 3,
    hits: [[3, 0, 1, 0], [3, 1, 2, 0]],
  });
});

test('findMarkers handles CRLF and UTF-16 columns and ignores non-marker call shapes', () => {
  const markers = findMarkers('😀 P(100001)\r\no.P(100002)\r\n(0,P)(100003)\r\nP(100004)');
  assert.deepEqual(markers.get(100001), [[0, 3]]);
  assert.deepEqual(markers.get(100004), [[3, 0]]);
  assert.equal(markers.has(100002), false);
  assert.equal(markers.has(100003), false);
});
