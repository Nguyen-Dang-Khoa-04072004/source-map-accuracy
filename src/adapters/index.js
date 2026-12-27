const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const root = path.resolve(__dirname, '..', '..');
const sourceMap = require('@jridgewell/remapping');

const MODES = [
  'ts6-esnext', 'ts6-es2015', 'ts6-es5',
  'ts7-esnext', 'ts7-es2015',
  'esb-esnext', 'esb-es2015', 'esb-min',
  'swc-es2022', 'swc-es5', 'swc-min',
  'babel-plain', 'babel-ie11',
  'terser', 'terser-top',
  'uglify', 'uglify-top', 'oxcmin',
  'ts7-esnext>terser/nat', 'ts7-esnext>terser/ext',
  'ts6-es2015>swc-min/nat', 'ts6-es2015>swc-min/ext',
  'babel-ie11>esb-min/nat', 'babel-ie11>esb-min/ext',
  'swc-es5>uglify/nat', 'swc-es5>uglify/ext',
  'esb-esnext>terser/nat', 'esb-esnext>terser/ext',
  'rollup-esm>terser/nat', 'rollup-esm>terser/ext',
  'rollup-esm', 'rollup-cjs', 'rolldown', 'rolldown-min',
  'esbb', 'esbb-min', 'wp-dev', 'wp-prod',
  'rspack-dev', 'rspack-prod',
  'bun144', 'bun144-min', 'bun150', 'bun150-min',
  'wp-prod-terser', 'wp-prod-nomin', 'wp-prod-noconcat', 'wp5113-prod',
];

const TOOL_PACKAGE = {
  ts6: 'ts6',
  ts7: 'typescript',
  esbuild: 'esbuild',
  swc: '@swc/core',
  babel: '@babel/core',
  terser: 'terser',
  uglify: 'uglify-js',
  oxc: 'oxc-minify',
  rollup: 'rollup',
  rolldown: 'rolldown',
  webpack: 'webpack',
  rspack: '@rspack/core',
};

function packageVersion(packageName, from = root) {
  const requireFromRoot = createRequire(path.join(from, 'package.json'));
  try {
    return requireFromRoot(`${packageName}/package.json`).version;
  } catch {
    const pkgPath = requireFromRoot.resolve(packageName);
    let directory = path.dirname(pkgPath);
    while (directory !== path.dirname(directory)) {
      const candidate = path.join(directory, 'package.json');
      if (fs.existsSync(candidate)) {
        const data = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        if (data.name === packageName) return data.version;
      }
      directory = path.dirname(directory);
    }
    throw new Error(`Cannot resolve installed version for ${packageName}`);
  }
}

function normalizeFiles(files, entry) {
  const entries = files instanceof Map
    ? [...files.entries()]
    : Array.isArray(files)
      ? files.map((file) => [file.name, file.code])
      : Object.entries(files || {});
  const normalized = new Map();
  for (const [name, code] of entries) {
    const absolute = path.isAbsolute(name) ? path.resolve(name) : path.resolve(root, name);
    normalized.set(absolute, String(code));
  }
  const entryPath = path.isAbsolute(entry) ? path.resolve(entry) : path.resolve(root, entry);
  if (!normalized.has(entryPath)) {
    if (fs.existsSync(entryPath)) normalized.set(entryPath, fs.readFileSync(entryPath, 'utf8'));
    else throw new Error(`Entry file is not present in files: ${entry}`);
  }
  return { files: normalized, entry: entryPath };
}

function inputPaths(files) {
  const paths = [...files.keys()];
  const external = paths.filter((file) => {
    const relative = path.relative(root, file);
    return relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  });
  let externalRoot = external.length ? path.dirname(external[0]) : null;
  while (externalRoot && external.some((file) => {
    const relative = path.relative(externalRoot, file);
    return relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  })) {
    externalRoot = path.dirname(externalRoot);
  }

  return new Map(paths.map((file) => {
    if (!external.includes(file)) return [file, path.relative(root, file)];
    return [file, path.join('external', path.relative(externalRoot, file))];
  }));
}

function sourceNameFor(file, files) {
  const name = inputPaths(files).get(path.resolve(file));
  if (!name) throw new Error(`Input source was not included in files: ${file}`);
  return name.split(path.sep).join('/');
}

function asMap(value) {
  if (typeof value === 'string') return JSON.parse(value);
  if (value && typeof value === 'object') return value;
  throw new Error('Emitter did not return a source map');
}

function output(name, code, map) {
  if (typeof code !== 'string' || code.length === 0) throw new Error(`${name} produced empty output`);
  return { name, code, map: asMap(map) };
}

function sourceMapOptions(sourceFile) {
  return { sourcemap: 'external', sourcefile: sourceFile };
}

function moduleOf(file) {
  const relative = path.relative(root, file);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return path.posix.join('external', path.basename(file));
  }
  return relative.split(path.sep).join('/') || path.basename(file);
}

function bunBinary(versionDir) {
  const packageDir = path.join(root, 'envs', versionDir, 'node_modules', '@oven');
  if (!fs.existsSync(packageDir)) return null;
  const arch = process.arch === 'arm64' ? 'aarch64' : process.arch;
  const packageName = `bun-${process.platform}-${arch}`;
  const candidate = path.join(packageDir, packageName, 'bin', 'bun');
  return fs.existsSync(candidate) ? candidate : null;
}

function isBareSpecifier(request) {
  return typeof request === 'string'
    && !request.startsWith('.')
    && !path.isAbsolute(request);
}

function babelOptions(mode) {
  const options = {
    filename: 'input.js',
    sourceMaps: true,
    configFile: false,
    babelrc: false,
    presets: [],
  };
  if (mode === 'babel-ie11') {
    options.presets.push([require('@babel/preset-env'), { targets: { ie: '11' } }]);
  }
  return options;
}

function swcOptions(mode) {
  const options = {
    filename: 'input.js',
    sourceMaps: true,
    swcrc: false,
    configFile: false,
  };
  if (mode === 'swc-es2022') {
    options.jsc = { target: 'es2022' };
  } else if (mode === 'swc-es5') {
    options.jsc = { target: 'es5' };
  } else {
    options.jsc = { target: 'es2022', minify: { compress: true, mangle: true } };
  }
  return options;
}

async function transformSingle(mode, { files, entry, inputMap }) {
  const code = files.get(entry);
  const fileName = moduleOf(entry);

  if (mode.startsWith('ts6-')) {
    const ts = require('ts6');
    const target = mode.endsWith('esnext') ? ts.ScriptTarget.ESNext
      : mode.endsWith('es2015') ? ts.ScriptTarget.ES2015 : ts.ScriptTarget.ES5;
    const compilerOptions = {
      target,
      sourceMap: true,
      inlineSources: true,
      module: ts.ModuleKind.None,
    };
    if (target === ts.ScriptTarget.ES5) compilerOptions.ignoreDeprecations = '6.0';
    const result = ts.transpileModule(code, { fileName, compilerOptions });
    const map = JSON.parse(result.sourceMapText);
    return [output(mode, result.outputText, { ...map, sources: [fileName], sourcesContent: [code] })];
  }

  if (mode.startsWith('ts7-')) {
    const { API, ScriptTarget, ModuleKind } = require('typescript/sync');
    const api = new API();
    try {
      const target = mode.endsWith('esnext') ? ScriptTarget.ESNext : ScriptTarget.ES2015;
      const result = api.transpileModule(code, {
        fileName,
        compilerOptions: {
          target,
          module: ModuleKind.None,
          sourceMap: true,
          inlineSources: true,
        },
      });
      return [output(mode, result.outputText, JSON.parse(result.sourceMapText))];
    } finally {
      api.close?.();
    }
  }

  if (mode.startsWith('esb-')) {
    const esbuild = require('esbuild');
    const mappedCode = inputMap
      ? `${code}\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,${Buffer.from(JSON.stringify(inputMap)).toString('base64')}`
      : code;
    const target = mode === 'esb-es2015' ? 'es2015' : 'esnext';
    const result = esbuild.transformSync(mappedCode, {
      ...sourceMapOptions(fileName),
      target,
      minify: mode === 'esb-min',
      sourcesContent: true,
    });
    return [output(mode, result.code, result.map)];
  }

  if (mode.startsWith('swc-')) {
    const swc = require('@swc/core');
    const options = mode === 'swc-min'
      ? {
        filename: fileName,
        sourceMaps: true,
        inputSourceMap: inputMap ? JSON.stringify(inputMap) : undefined,
        swcrc: false,
        configFile: false,
        jsc: { target: 'es2022', minify: { compress: true, mangle: true } },
      }
      : { ...swcOptions(mode), inputSourceMap: inputMap ? JSON.stringify(inputMap) : undefined };
    const result = swc.transformSync(code, options);
    return [output(mode, result.code, result.map)];
  }

  if (mode.startsWith('babel-')) {
    const result = require('@babel/core').transformSync(code, babelOptions(mode));
    if (!result || !result.code || !result.map) throw new Error(`${mode} did not emit code and a map`);
    return [output(mode, result.code, result.map)];
  }

  if (mode.startsWith('terser')) {
    const result = await require('terser').minify(
      { [fileName]: code },
      {
        sourceMap: {
          filename: fileName,
          url: 'out.js.map',
          includeSources: true,
          ...(inputMap ? { content: inputMap } : {}),
        },
        ...(mode === 'terser-top' ? { toplevel: true, module: true } : {}),
      },
    );
    if (result.error) throw result.error;
    return [output(mode, result.code, result.map)];
  }

  if (mode.startsWith('uglify')) {
    const result = require('uglify-js').minify(
      { [fileName]: code },
      {
        sourceMap: {
          filename: 'out.js',
          url: 'out.js.map',
          includeSources: true,
          ...(inputMap ? { content: inputMap } : {}),
        },
        ...(mode === 'uglify-top' ? { toplevel: true } : {}),
      },
    );
    if (result.error) throw result.error;
    return [output(mode, result.code, result.map)];
  }

  if (mode === 'oxcmin') {
    const result = require('oxc-minify').minifySync(fileName, code, {
      sourcemap: true,
    });
    return [output(mode, result.code, result.map)];
  }

  throw new Error(`No single-file adapter for ${mode}`);
}

async function writeFiles(files, dir) {
  const rootDir = path.join(dir, 'input');
  const relativePaths = inputPaths(files);
  for (const [file, code] of files) {
    const relative = relativePaths.get(file);
    const target = path.join(rootDir, relative);
    const resolvedTarget = path.resolve(target);
    if (!resolvedTarget.startsWith(`${rootDir}${path.sep}`)) {
      throw new Error(`Input path escapes adapter working directory: ${file}`);
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, code);
  }
  return rootDir;
}

function outputFromDir(dir, fallbackName) {
  const jsFiles = [];
  function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const target = path.join(current, entry.name);
      if (entry.isDirectory()) walk(target);
      else if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.endsWith('.map')) {
        jsFiles.push(target);
      }
    }
  }
  walk(dir);
  return jsFiles.map((file) => {
    const code = fs.readFileSync(file, 'utf8');
    const mapFile = `${file}.map`;
    const inlineMatch = code.match(/\/\/[#@]\s*sourceMappingURL=data:application\/json[^,]*;base64,([A-Za-z0-9+/=]+)/);
    const map = fs.existsSync(mapFile)
      ? JSON.parse(fs.readFileSync(mapFile, 'utf8'))
      : inlineMatch
        ? JSON.parse(Buffer.from(inlineMatch[1], 'base64').toString('utf8'))
        : null;
    return output(path.relative(dir, file).split(path.sep).join('/') || fallbackName, code, map);
  });
}

async function runRollup(mode, normalized, dir) {
  const inputRoot = await writeFiles(normalized.files, dir);
  const entry = path.join(inputRoot, inputPaths(normalized.files).get(normalized.entry));
  const isRolldown = mode.startsWith('rolldown');
  const api = isRolldown ? await import('rolldown') : await import('rollup');
  const bundle = isRolldown
    ? await api.rolldown({
      input: entry,
      external: (id) => isBareSpecifier(id),
    })
    : await api.rollup({
      input: entry,
      external: (id) => isBareSpecifier(id),
      onwarn(warning, warn) { warn(warning); },
    });
  try {
    const generated = await bundle.generate({
      format: mode === 'rollup-cjs' ? 'cjs' : 'es',
      sourcemap: true,
      ...(mode === 'rolldown-min' ? { minify: true } : {}),
    });
    return generated.output
      .filter((chunk) => typeof chunk.code === 'string' && chunk.code.length > 0)
      .map((chunk) => output(chunk.fileName, chunk.code, chunk.map));
  } finally {
    await bundle.close();
  }
}

async function runEsbuildBundle(mode, normalized, dir) {
  const inputRoot = await writeFiles(normalized.files, dir);
  const entry = path.join(inputRoot, inputPaths(normalized.files).get(normalized.entry));
  const result = await require('esbuild').build({
    entryPoints: [entry],
    absWorkingDir: inputRoot,
    bundle: true,
    format: 'esm',
    platform: 'node',
    sourcemap: 'external',
    sourcesContent: true,
    write: false,
    outdir: path.join(dir, 'out'),
    minify: mode === 'esbb-min',
    packages: 'external',
  });
  return result.outputFiles.filter((file) => file.path.endsWith('.js')).map((file) => {
    const mapFile = result.outputFiles.find((candidate) => candidate.path === `${file.path}.map`);
    return output(path.basename(file.path), file.text, mapFile?.text);
  });
}

function webpackOptions(mode, inputRoot, entry, outputDir) {
  const isRspack = mode.startsWith('rspack');
  const prod = mode.endsWith('prod') || mode === 'wp-prod-terser' || mode === 'wp-prod-noconcat';
  const options = {
    mode: prod ? 'production' : 'development',
    context: inputRoot,
    entry,
    devtool: 'source-map',
    output: { path: outputDir, filename: 'bundle.js' },
    stats: 'none',
    externals: ({ request }, callback) => {
      if (isBareSpecifier(request)) return callback(null, `commonjs ${request}`);
      return callback();
    },
  };
  if (mode === 'wp-prod-nomin') {
    options.optimization = { minimize: false };
  } else if (mode === 'wp-prod-noconcat') {
    options.optimization = { concatenateModules: false };
  } else if (mode === 'wp-prod-terser') {
    const TerserPlugin = require('minimizer-webpack-plugin');
    options.optimization = {
      minimizer: [new TerserPlugin({ minify: TerserPlugin.terserMinify })],
    };
  }
  if (isRspack) {
    options.optimization = {
      ...(options.optimization || {}),
      minimize: prod,
    };
  }
  return options;
}

async function runWebpack(mode, normalized, dir) {
  const inputRoot = await writeFiles(normalized.files, dir);
  const entry = `./${inputPaths(normalized.files).get(normalized.entry).split(path.sep).join('/')}`;
  const outputDir = path.join(dir, 'output');
  fs.mkdirSync(outputDir, { recursive: true });
  let webpackImpl;
  if (mode === 'wp5113-prod') {
    const oldRoot = path.join(root, 'envs', 'webpack-5.113.0', 'node_modules');
    webpackImpl = createRequire(path.join(oldRoot, 'webpack', 'package.json'))('webpack');
  } else {
    webpackImpl = mode.startsWith('rspack') ? require('@rspack/core') : require('webpack');
  }
  await new Promise((resolve, reject) => {
    webpackImpl(webpackOptions(mode, inputRoot, entry, outputDir), (error, stats) => {
      if (error) return reject(error);
      if (stats?.hasErrors()) return reject(new Error(stats.toString({ all: false, errors: true })));
      resolve();
    });
  });
  return outputFromDir(outputDir, 'bundle.js');
}

async function runBun(mode, normalized, dir) {
  const versionDir = mode.startsWith('bun144') ? 'bun-1.4.4' : 'bun-1.5.0';
  const binary = bunBinary(versionDir);
  if (!binary) throw new Error(`Unsupported: Bun binary for ${process.platform}-${process.arch} is not installed`);
  const inputRoot = await writeFiles(normalized.files, dir);
  const entry = path.join(inputRoot, inputPaths(normalized.files).get(normalized.entry));
  const outputDir = path.join(dir, 'bun-output');
  fs.mkdirSync(outputDir, { recursive: true });
  const args = [
    'build',
    entry,
    `--outdir=${outputDir}`,
    '--target=bun',
    '--sourcemap=external',
    '--packages=external',
  ];
  if (mode.endsWith('-min')) args.push('--minify');
  const { execFileSync } = require('node:child_process');
  try {
    execFileSync(binary, args, { cwd: inputRoot, timeout: 30000, stdio: 'pipe' });
  } catch (error) {
    throw new Error(`Bun build failed: ${error.stderr?.toString() || error.message}`);
  }
  return outputFromDir(outputDir, 'bundle.js');
}

async function runChain(mode, normalized, dir) {
  const [first, suffix] = mode.split('/');
  const [stageOne, stageTwo] = first.split('>');
  const modeOne = await buildAdapter(stageOne, { files: normalized.files, entry: normalized.entry, dir: path.join(dir, 'stage-1') });
  const firstOutput = modeOne[0];
  const files = new Map([[path.join(root, 'chain-input.js'), firstOutput.code]]);
  const secondMode = stageTwo === 'terser' ? 'terser' : `${stageTwo}`;
  const secondOutput = (await transformSingle(secondMode, {
    files,
    entry: path.join(root, 'chain-input.js'),
    inputMap: suffix === 'nat' ? firstOutput.map : undefined,
  }))[0];
  if (suffix === 'ext') {
    secondOutput.map = sourceMap(
      secondOutput.map,
      (source) => source === 'chain-input.js' || source.endsWith('/chain-input.js')
        ? firstOutput.map
        : null,
    );
  } else {
    const supported = stageTwo === 'terser' || stageTwo === 'swc-min'
      || stageTwo === 'esb-min' || stageTwo === 'uglify';
    if (!supported) throw new Error(`Unsupported: ${mode} native input-map chaining is not documented`);
  }
  secondOutput.name = mode;
  return [secondOutput];
}

async function buildAdapter(mode, options) {
  const normalized = normalizeFiles(options.files, options.entry);
  fs.mkdirSync(options.dir, { recursive: true });
  let outputs;
  if (mode.includes('>')) {
    outputs = await runChain(mode, normalized, options.dir);
  } else if (mode.startsWith('rollup-') || mode.startsWith('rolldown')) {
    outputs = await runRollup(mode, normalized, options.dir);
  } else if (mode === 'esbb' || mode === 'esbb-min') {
    outputs = await runEsbuildBundle(mode, normalized, options.dir);
  } else if (mode.startsWith('wp') || mode.startsWith('rspack')) {
    outputs = await runWebpack(mode, normalized, options.dir);
  } else if (mode.startsWith('bun')) {
    outputs = await runBun(mode, normalized, options.dir);
  } else {
    outputs = await transformSingle(mode, normalized);
  }
  for (const artifact of outputs) {
    if (artifact.map.sources.length === 1 && normalized.files.size === 1 && !mode.includes('>')) {
      artifact.map.sources = [moduleOf(normalized.entry)];
      artifact.map.sourceRoot = '';
    } else {
      artifact.map.sources = artifact.map.sources.map((source) => {
        const cleaned = String(source).replace(/\\/g, '/');
        const inputIndex = cleaned.lastIndexOf('/input/');
        return inputIndex >= 0
          ? cleaned.slice(inputIndex + '/input/'.length)
          : cleaned.startsWith('input/')
            ? cleaned.slice('input/'.length)
            : source;
      });
    }
  }
  return outputs;
}

function packageForMode(mode) {
  if (mode.startsWith('ts6-') || mode.startsWith('ts6>')) return TOOL_PACKAGE.ts6;
  if (mode.startsWith('ts7-') || mode.startsWith('ts7>')) return TOOL_PACKAGE.ts7;
  if (mode.startsWith('esb-') || mode.startsWith('esbb')) return TOOL_PACKAGE.esbuild;
  if (mode.startsWith('swc-') || mode.includes('>swc')) return TOOL_PACKAGE.swc;
  if (mode.startsWith('babel-') || mode.includes('>babel')) return TOOL_PACKAGE.babel;
  if (mode.startsWith('terser') || mode.includes('>terser')) return TOOL_PACKAGE.terser;
  if (mode.startsWith('uglify') || mode.includes('>uglify')) return TOOL_PACKAGE.uglify;
  if (mode === 'oxcmin') return TOOL_PACKAGE.oxc;
  if (mode.startsWith('rollup-') || mode.includes('>rollup')) return TOOL_PACKAGE.rollup;
  if (mode.startsWith('rolldown')) return TOOL_PACKAGE.rolldown;
  if (mode.startsWith('rspack')) return TOOL_PACKAGE.rspack;
  if (mode.startsWith('bun144')) return '@oven/bun-darwin-aarch64@1.4.4';
  if (mode.startsWith('bun150')) return '@oven/bun-darwin-aarch64@1.5.0';
  if (mode.startsWith('wp5113')) return 'webpack@5.113.0';
  return TOOL_PACKAGE.webpack;
}

function getSingleVersion(mode) {
  if (mode.startsWith('bun144') || mode.startsWith('bun150')) {
    const versionDir = mode.startsWith('bun144') ? 'bun-1.4.4' : 'bun-1.5.0';
    const binary = bunBinary(versionDir);
    if (!binary) throw new Error(`Bun is not installed for ${mode} on ${process.platform}-${process.arch}`);
    return require('node:child_process').execFileSync(binary, ['--version'], { encoding: 'utf8' }).trim();
  }
  if (mode === 'wp5113-prod') return packageVersion('webpack', path.join(root, 'envs', 'webpack-5.113.0'));
  return packageVersion(packageForMode(mode));
}

function getVersion(mode) {
  if (mode.includes('>')) {
    const [chain] = mode.split('/');
    const [first, second] = chain.split('>');
    return `${getSingleVersion(first)}+${getSingleVersion(second)}`;
  }
  if (mode === 'wp-prod-terser') {
    return `${getSingleVersion('wp-prod')}+${getSingleVersion('terser')}`;
  }
  return getSingleVersion(mode);
}

const adapters = new Map(MODES.map((mode) => {
  const adapter = {
    mode,
    async version() { return getVersion(mode); },
    async build(options) { return buildAdapter(mode, options); },
  };
  return [mode, adapter];
}));

function getAdapter(mode) {
  const adapter = adapters.get(mode);
  if (!adapter) throw new Error(`Unknown adapter mode "${mode}". Available modes: ${MODES.join(', ')}`);
  return adapter;
}

async function build(mode, options) {
  return getAdapter(mode).build(options);
}

module.exports = {
  MODES: [...MODES],
  adapters,
  build,
  getAdapter,
  sourceNameFor,
};
