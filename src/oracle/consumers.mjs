import { SourceMap as NodeSourceMap } from 'node:module';
import { originalPositionFor, TraceMap } from '@jridgewell/trace-mapping';
import { SourceMapConsumer } from 'source-map';

function verdictFor(origin, truth) {
  if (origin.source == null || origin.line == null) return 'UNMAPPED';
  const normalizeSource = (source) => {
    const cleaned = String(source)
      .replace(/^webpack:\/\/[^/]*\//, '')
      .replace(/^webpack:\/\//, '')
      .replace(/\\/g, '/');
    const inputIndex = cleaned.lastIndexOf('/input/');
    return inputIndex >= 0
      ? cleaned.slice(inputIndex + '/input/'.length)
      : cleaned.replace(/^\.\//, '');
  };
  const normalizedOrigin = normalizeSource(origin.source);
  const normalizedTruth = normalizeSource(truth.source);
  if (normalizedOrigin !== normalizedTruth) return 'WRONG_FILE';
  if (origin.line !== truth.line) return 'WRONG_LINE';
  if (origin.col === truth.col) return 'EXACT';
  return 'SAME_LINE';
}

function result(origin, truth) {
  return { ...origin, verdict: verdictFor(origin, truth) };
}

function validatePosition(line, col) {
  if (!Number.isInteger(line) || line < 0 || !Number.isInteger(col) || col < 0) {
    throw new RangeError('Generated line and column must be non-negative integers');
  }
}

export async function compareConsumers(map, line, col, truth) {
  validatePosition(line, col);

  const trace = originalPositionFor(new TraceMap(map), { line: line + 1, column: col });
  const node = new NodeSourceMap(map).findEntry(line, col);
  const consumer = await new SourceMapConsumer(map);

  try {
    const mozilla = consumer.originalPositionFor({ line: line + 1, column: col });
    return {
      trace: result({ source: trace.source, line: trace.line == null ? null : trace.line - 1, col: trace.column }, truth),
      mozilla: result({ source: mozilla.source, line: mozilla.line == null ? null : mozilla.line - 1, col: mozilla.column }, truth),
      node: result({
        source: node.originalSource ?? null,
        line: node.originalLine ?? null,
        col: node.originalColumn ?? null,
      }, truth),
    };
  } finally {
    await consumer.destroy();
  }
}
