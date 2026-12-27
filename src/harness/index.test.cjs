const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { runHarness } = require('./index');

test('harness accepts multi-file entries outside the repository root', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'source-map-harness-test-'));
  const entry = path.join(dir, 'main.js');
  const dependency = path.join(dir, 'dep.js');
  fs.writeFileSync(entry, "import './dep.js';\nP(123456);\n");
  fs.writeFileSync(dependency, 'P(123457);\n');

  try {
    const result = await runHarness({
      mode: 'esbb',
      entryFile: entry,
      files: new Map([
        [entry, fs.readFileSync(entry, 'utf8')],
        [dependency, fs.readFileSync(dependency, 'utf8')],
      ]),
    });

    assert.equal(result.ok, true);
    assert.equal(result.n_static, 2);
    assert.equal(result.runtime.disagree, 0);
    assert.equal(result.cls.EXACT, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
