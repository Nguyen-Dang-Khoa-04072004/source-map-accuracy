const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { decode } = require('@jridgewell/sourcemap-codec');
const { MODES, getAdapter, sourceNameFor } = require('../adapters');

const root = process.env.P2_ROOT
  ? path.resolve(process.env.P2_ROOT)
  : path.resolve(__dirname, '..', '..');

function normalizeSource(source) {
  if (typeof source !== 'string') return null;
  const cleaned = source
    .replace(/^webpack:\/\/[^/]*\//, '')
    .replace(/^webpack:\/\//, '')
    .replace(/^\.\//, '')
    .replace(/\\/g, '/');
  const inputIndex = cleaned.lastIndexOf('/input/');
  if (inputIndex >= 0) return cleaned.slice(inputIndex + '/input/'.length);
  if (cleaned.startsWith('input/')) return cleaned.slice('input/'.length);
  return cleaned;
}

function sourcesMatch(actual, expected) {
  if (!actual || !expected) return false;
  if (actual === expected) return true;
  return path.posix.basename(actual) === path.posix.basename(expected);
}

function classCounts() {
  return {
    EXACT: 0,
    SAME_LINE: 0,
    WRONG_LINE: 0,
    WRONG_FILE: 0,
    UNMAPPED: 0,
  };
}

function sourceFilesFor(options, entryFile) {
  const provided = options.files instanceof Map
    ? [...options.files.entries()]
    : Array.isArray(options.files)
      ? options.files.map(({ name, code }) => [name, code])
      : Object.entries(options.files || {});
  const files = new Map(provided.map(([name, code]) => [
    path.isAbsolute(name) ? path.resolve(name) : path.resolve(root, name),
    String(code),
  ]));
  if (!files.has(entryFile)) files.set(entryFile, fs.readFileSync(entryFile, 'utf8'));
  return files;
}

function buildWithWebpack(entryFile, outputDir) {
  const webpack = require('webpack');
  return new Promise((resolve, reject) => {
    webpack({
      context: root,
      mode: 'production',
      devtool: 'source-map',
      entry: entryFile,
      output: {
        path: outputDir,
        filename: 'bundle.js',
      },
      optimization: {
        minimize: false,
      },
      stats: 'none',
    }, (error, stats) => {
      if (error) return reject(error);
      if (stats && stats.hasErrors()) {
        return reject(new Error(stats.toString({ all: false, errors: true })));
      }
      resolve({
        code: fs.readFileSync(path.join(outputDir, 'bundle.js'), 'utf8'),
        map: JSON.parse(fs.readFileSync(path.join(outputDir, 'bundle.js.map'), 'utf8')),
      });
    });
  });
}

function runRecorded(outputFile, timeout = 5000) {
  const preload = path.join(root, 'src', 'runtime', 'preload.cjs');
  let stdout = '';
  try {
    stdout = execFileSync(process.execPath, [
      '--require',
      preload,
      outputFile,
    ], {
      cwd: root,
      encoding: 'utf8',
      timeout,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    if (error.killed || error.code === 'ETIMEDOUT') {
      throw new Error(`RUN_ERROR: timed out after ${timeout} ms`);
    }
    throw new Error(`RUN_ERROR: ${error.stderr || error.message}`);
  }

  try {
    const trimmed = stdout.trim();
    if (!trimmed) throw new Error('empty stdout');
    try {
      return JSON.parse(trimmed);
    } catch {
      for (let index = 0; index < trimmed.length; index++) {
        if (trimmed[index] !== '[') continue;
        try {
          const candidate = JSON.parse(trimmed.slice(index));
          if (Array.isArray(candidate)) return candidate;
        } catch {}
      }
      throw new Error('not JSON');
    }
  } catch {
    throw new Error('RUN_ERROR: preload did not return a JSON position list');
  }
}

async function runHarness(options = {}) {
  const entryFile = path.resolve(options.entryFile || path.join(root, 'src', 'data', 'sample.js'));
  const mode = options.mode || 'wp-prod';
  const tempRoot = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'source-map-harness-'));
  const summary = {
    ok: true,
    mode,
    entryFile,
    tool_version: null,
    node: process.version,
    lost: 0,
    duplicated: 0,
    cls: classCounts(),
    consumers: { tm: classCounts(), moz: classCounts(), node: classCounts() },
    runtime: { executed: 0, agree: 0, disagree: 0 },
    details: [],
  };

  try {
    const [{ findMarkers, judge }, { compareConsumers }] = await Promise.all([
      import('../oracle/oracle.mjs'),
      import('../oracle/consumers.mjs'),
    ]);

    const sourceFiles = sourceFilesFor(options, entryFile);
    const markerOrigins = new Map();
    for (const [file, text] of sourceFiles) {
      for (const [key, positions] of findMarkers(text)) {
        if (!markerOrigins.has(key)) markerOrigins.set(key, []);
        markerOrigins.get(key).push(...positions.map(([line, col]) => ({
          source: sourceNameFor(file, sourceFiles),
          line,
          col,
        })));
      }
    }
    const adapter = getAdapter(mode);
    try {
      summary.tool_version = await adapter.version();
    } catch (error) {
      summary.ok = false;
      summary.adapter_error = `ADAPTER_ERROR: ${error.message}`;
      summary.n_static = markerOrigins.size;
      return summary;
    }

    let outputs;
    try {
      outputs = await adapter.build({
        files: sourceFiles,
        entry: entryFile,
        dir: tempRoot,
      });
    } catch (error) {
      summary.ok = false;
      summary.adapter_error = `ADAPTER_ERROR: ${error.message}`;
      summary.n_static = markerOrigins.size;
      return summary;
    }
    if (!Array.isArray(outputs) || outputs.length === 0) {
      summary.ok = false;
      summary.adapter_error = 'ADAPTER_ERROR: adapter returned no output files';
      summary.n_static = markerOrigins.size;
      return summary;
    }

    const runtimeDir = path.join(tempRoot, 'runtime');
    fs.mkdirSync(runtimeDir, { recursive: true });
    const esmMode = mode === 'rollup-esm'
      || mode.startsWith('rollup-esm>')
      || mode.startsWith('rolldown')
      || mode.startsWith('esbb')
      || mode.startsWith('bun');
    if (esmMode) fs.writeFileSync(path.join(runtimeDir, 'package.json'), '{"type":"module"}');
    const dependencyDir = path.join(runtimeDir, 'node_modules');
    if (!fs.existsSync(dependencyDir)) {
      fs.symlinkSync(path.join(root, 'node_modules'), dependencyDir, 'dir');
    }

    const builtOutputs = outputs.map((built, index) => {
      let generatedFile = path.resolve(runtimeDir, built.name);
      if (!generatedFile.startsWith(`${runtimeDir}${path.sep}`)) {
        generatedFile = path.join(runtimeDir, `${index}-${path.basename(built.name)}`);
      }
      fs.mkdirSync(path.dirname(generatedFile), { recursive: true });
      fs.writeFileSync(generatedFile, built.code);
      return {
        ...built,
        runtimeFile: generatedFile,
        decoded: decode(built.map.mappings),
        markers: findMarkers(built.code),
      };
    });

    let runtimePositions = [];
    try {
      const runtimeOutput = builtOutputs.find((built) => built.markers.size > 0) || builtOutputs[0];
      runtimePositions = runRecorded(runtimeOutput.runtimeFile, options.runTimeout);
    } catch (error) {
      summary.ok = false;
      summary.runtime_error = error.message;
      runtimePositions = null;
    }

    const runtimeByMarker = new Map(
      Array.isArray(runtimePositions)
        ? runtimePositions.map(([key, line, col]) => [key, [line, col]])
        : [],
    );

    for (const [key, origins] of markerOrigins) {
      const generatedPositions = builtOutputs.flatMap((built) =>
        (built.markers.get(key) || []).map(([line, col]) => ({ line, col, built })),
      );
      if (generatedPositions.length === 0) {
        summary.lost++;
        summary.details.push({ k: key, verdict: 'LOST' });
        continue;
      }
      if (generatedPositions.length > 1) summary.duplicated++;

      for (const { source: truthSource, line: originalLine, col: originalCol } of origins) {
        for (const { line: generatedLine, col: generatedCol, built } of generatedPositions) {
          const judgment = judge(
            built.decoded,
            (index) => normalizeSource(built.map.sources[index]),
            generatedLine,
            generatedCol,
            { source: truthSource, line: originalLine, col: originalCol },
          );

          const truth = {
            source: truthSource,
            line: originalLine,
            col: originalCol,
          };
          const consumers = await compareConsumers(
            built.map,
            generatedLine,
            generatedCol,
            truth,
          );
          if (!consumers || !consumers.trace || !consumers.mozilla || !consumers.node) {
            throw new Error(`ADAPTER_ERROR: incomplete consumer result ${JSON.stringify(consumers)}`);
          }

          summary.cls[judgment.verdict] =
            (summary.cls[judgment.verdict] || 0) + 1;
          for (const [name, consumerName] of [['tm', 'trace'], ['moz', 'mozilla'], ['node', 'node']]) {
            const verdict = consumers[consumerName].verdict;
            summary.consumers[name][verdict] =
              (summary.consumers[name][verdict] || 0) + 1;
          }

          if (runtimeByMarker.has(key)) {
            summary.runtime.executed++;
            const [runtimeLine, runtimeCol] = runtimeByMarker.get(key);
            if (runtimeLine === generatedLine && runtimeCol === generatedCol) {
              summary.runtime.agree++;
            } else {
              summary.runtime.disagree++;
            }
          }

          if (
            judgment.violation
            || judgment.ambiguous
            || judgment.crossline
            || generatedPositions.length > 1
            || consumers.trace.verdict !== consumers.mozilla.verdict
            || consumers.trace.verdict !== consumers.node.verdict
          ) {
            summary.details.push({
              k: key,
              orig: [originalLine, originalCol],
              gen: [generatedLine, generatedCol],
              output: built.name,
              judgment,
              consumers,
            });
          }
        }
      }
    }

    summary.n_static = markerOrigins.size;
    return summary;
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

async function main(argv = process.argv.slice(2)) {
  const json = argv.includes('--json');
  const modeIndex = argv.indexOf('--mode');
  const mode = modeIndex >= 0 ? argv[modeIndex + 1] : undefined;
  const allModes = argv.includes('--all');
  const entryFile = argv.find((arg, index) =>
    !arg.startsWith('--') && !(modeIndex >= 0 && index === modeIndex + 1),
  );
  const modes = allModes ? MODES : [mode || 'wp-prod'];
  const results = [];
  for (const selectedMode of modes) {
    results.push(await runHarness({ entryFile, mode: selectedMode }));
  }
  const result = allModes ? results : results[0];
  if (json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    for (const row of results) {
      process.stdout.write(
        `${row.mode} (${row.tool_version}) LOST ${row.lost} DUPLICATED ${row.duplicated}\n`
        + `  CLASSES ${JSON.stringify(row.cls)}\n`
        + `  CONSUMERS ${JSON.stringify(row.consumers)}\n`
        + `  RUNTIME ${JSON.stringify(row.runtime)}\n`,
      );
    }
  }
  if (results.some((row) => !row.ok)) process.exitCode = 1;
}

module.exports = {
  buildWithWebpack,
  normalizeSource,
  MODES,
  getAdapter,
  runHarness,
  runRecorded,
  sourcesMatch,
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
