const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const test = require('node:test');

const { MODES, getAdapter } = require('./index');
const root = path.resolve(__dirname, '..', '..');
const preload = path.join(root, 'src', 'runtime', 'preload.cjs');
const markerKeys = Array.from({ length: 10 }, (_, index) => 123456 + index);
const source = `${markerKeys.map((key) => `P(${key});`).join('\n')}\n`;

test('registers the 48 documented adapter modes', () => {
  assert.equal(MODES.length, 48);
  assert.equal(new Set(MODES).size, 48);
  const rows = fs.readFileSync(path.join(root, 'config', 'modes.csv'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1);
  assert.deepEqual(rows.map((row) => row.split(',')[0]).sort(), [...MODES].sort());
  for (const row of rows) assert.match(row.split(',')[4], /^https:\/\//);
  for (const mode of MODES) {
    assert.equal(getAdapter(mode).mode, mode);
    assert.equal(typeof getAdapter(mode).build, 'function');
    assert.equal(typeof getAdapter(mode).version, 'function');
  }
});

test('every adapter emits a v3 map and preserves run-time marker positions', async (t) => {
  const { findMarkers } = await import('../oracle/oracle.mjs');
  const entry = path.join(root, 'src', 'data', 'adapter-self-test.js');
  const files = new Map([[entry, source]]);

  for (const mode of MODES) {
    await t.test(mode, async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'source-map-adapter-test-'));
      try {
        const adapter = getAdapter(mode);
        assert.ok(await adapter.version());
        const outputs = await adapter.build({ files, entry, dir });
        assert.ok(outputs.length > 0);

        const outputMarkers = [];
        for (const [index, artifact] of outputs.entries()) {
          assert.ok(artifact.code.length > 0);
          assert.equal(artifact.map.version, 3);
          outputMarkers.push({
            artifact,
            index,
            markers: findMarkers(artifact.code),
          });
        }
        const selected = outputMarkers.reduce((best, current) =>
          current.markers.size > best.markers.size ? current : best,
        );
        for (const key of markerKeys) {
          assert.ok(selected.markers.has(key), `marker ${key} should survive`);
        }

        const extension = mode === 'rollup-esm' || mode.startsWith('rollup-esm>')
          ? '.mjs'
          : '.js';
        const outputFile = path.join(dir, `runtime${selected.index}${extension}`);
        fs.writeFileSync(outputFile, selected.artifact.code);
        const stdout = execFileSync(process.execPath, ['--require', preload, outputFile], {
          cwd: root,
          encoding: 'utf8',
          timeout: 5000,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        const runtimeRows = JSON.parse(stdout.trim());
        const expectedRows = markerKeys.flatMap((key) =>
          selected.markers.get(key).map(([line, col]) => [key, line, col]),
        );
        assert.deepEqual(runtimeRows, expectedRows);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  }
});
