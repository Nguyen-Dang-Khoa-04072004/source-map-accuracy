const fs = require('fs'), path = require('path'), cp = require('child_process');
const TM = require('@jridgewell/trace-mapping'), esbuild = require('esbuild'), terser = require('terser'), webpack = require('webpack');
const D = fs.mkdtempSync(path.join(process.env.TMPDIR, 'smoke-')), PRE = path.join(D, 'preload.cjs');
fs.writeFileSync(PRE, `const r=[];globalThis.P=function P(k){const p=Error.prepareStackTrace;Error.prepareStackTrace=(_,s)=>s;const o={};Error.captureStackTrace(o,P);const c=o.stack[0];Error.prepareStackTrace=p;r.push([k,c.getLineNumber()-1,c.getColumnNumber()-1]);return k};process.on('exit',()=>process.stdout.write(JSON.stringify(r)))`);
const SRC = 'P(10001);\nvar a = (P(10002)\n    + 28);\nfunction f(x = P(10003)) {\n  if (x) P(10004); else P(10005);\n  return [P(10006),\n    P(10007)].length;\n}\nvar b = f() +\n  P(10008);\nP(10009), P(10011);\n';
fs.writeFileSync(path.join(D, 'main.js'), SRC);
const run = f => JSON.parse(cp.execFileSync(process.execPath, ['--require', PRE, f], { encoding: 'utf8' }));
const marks = c => { const m = new Map(); c.split('\n').forEach((l, i) => { for (const x of l.matchAll(/\bP\((\d{5})\)/g)) m.set(+x[1], [i, x.index]); }); return m; };
const lookup = (dec, line, col) => { for (let l = Math.min(line, dec.length - 1); l >= 0; l--) { const s = dec[l]; if (!s.length) continue; let i = s.length - 1; if (l === line) { while (i >= 0 && s[i][0] > col) i--; if (i < 0) continue; } return s.filter(x => x[0] === s[i][0] && x.length > 1).map(x => [x[2], x[3]]); } return []; };
const orig = marks(SRC), origRun = run(path.join(D, 'main.js'));
const calib = origRun.every(([k, l, c]) => orig.get(k)[0] === l && orig.get(k)[1] === c);
(async () => {
  const builds = { 'esbuild-min': esbuild.transformSync(SRC, { minify: true, sourcemap: true, sourcefile: 'main.js' }), 'terser': await terser.minify({ 'main.js': SRC }, { sourceMap: true }) };
  builds['webpack-prod'] = await new Promise((res, rej) => webpack({ mode: 'production', context: D, entry: './main.js', devtool: 'source-map', output: { path: path.join(D, 'dist'), filename: 'out.js' }, stats: 'none' }, (e, s) => e || s.hasErrors() ? rej(e || new Error(s.toString())) : res({ code: fs.readFileSync(path.join(D, 'dist/out.js'), 'utf8'), map: fs.readFileSync(path.join(D, 'dist/out.js.map'), 'utf8') })));
  console.log(`calibration original-run==text-search: ${calib} (${origRun.length} executed probes, ${orig.size} static)`);
  for (const [name, b] of Object.entries(builds)) {
    const f = path.join(D, name + '.js'); fs.writeFileSync(f, b.code); const dec = TM.decodedMappings(new TM.TraceMap(typeof b.map === 'string' ? JSON.parse(b.map) : b.map)), gm = marks(b.code), dyn = run(f);
    const v = { EXACT: 0, SAME_LINE: 0, WRONG_LINE: 0, UNMAPPED: 0, LOST: 0 }, bad = [];
    for (const [k, [ol, oc]] of orig) { const g = gm.get(k); if (!g) { v.LOST++; continue; } const L = lookup(dec, g[0], g[1]); const c = !L.length ? 'UNMAPPED' : L.some(p => p[0] === ol && p[1] === oc) ? 'EXACT' : L.some(p => p[0] === ol) ? 'SAME_LINE' : 'WRONG_LINE'; v[c]++; if (c === 'WRONG_LINE') bad.push(`${k}:want${ol + 1}got${L[0][0] + 1}`); }
    const dynOk = dyn.every(([k, l, c]) => gm.has(k) && gm.get(k)[0] === l && gm.get(k)[1] === c);
    console.log(name.padEnd(13), JSON.stringify(v), `run-time==static: ${dynOk} (${dyn.length})`, bad.join(' '));
  }
  fs.rmSync(D, { recursive: true, force: true });
})();
