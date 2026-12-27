# P2 step-by-step guide: How accurate are JavaScript source maps?

Written 25 December 2026, for a start on Saturday 26 December. All times are UTC+7 unless marked AoE.

You have two files:

- **`plan.md`** is the protocol: research questions, thresholds, exact versions, statistics. It decides *what* is measured. Do not edit it.
- **This guide** tells you *how* to carry it out, in order. References such as "plan 5.4" point to sections of `plan.md`.

If the two disagree on a date, or on anything listed in amendment A1 (Step 2), follow this guide. If they disagree on anything else, stop and ask your supervisor.

**Where things stand.** Nothing has been built and there are no results. Two small pilots on 21 December showed that the idea works, but their code was not kept. The plan assumed a start on 22 December, so the schedule here is shorter and some work has been cut (Step 2).

**Contents**

- [Deadlines](#deadlines)
- [The study in one page](#the-study-in-one-page)
- [Schedule](#schedule)
- Set up: [Step 0](#step-0-settle-these-points-with-your-supervisor) · [Step 1](#step-1-set-up-the-machine-and-run-the-smoke-test) · [Step 2](#step-2-freeze-the-rules-before-you-collect-data)
- Build: [Step 3](#step-3-build-the-oracle) · [Step 4](#step-4-build-the-48-adapters) · [Step 5](#step-5-build-the-program-generator) · [Step 6](#step-6-build-the-harness)
- Prove it works: [Step 7](#step-7-calibrate-e0-and-e0-sf) · [Step 8](#step-8-pilot-and-gate)
- Measure: [Step 9](#step-9-main-campaign-e1-and-e1i) · [Step 10](#step-10-real-code-e2-and-e2b) · [Step 11](#step-11-root-causes-e4) · [Step 12](#step-12-old-bugs-and-old-releases-e5-and-e5b) · [Step 13](#step-13-chains-method-checks-and-drift-e3-e6-e7)
- Finish: [Step 14](#step-14-statistics-tables-and-figures) · [Step 15](#step-15-write-the-paper) · [Step 16](#step-16-package-the-artifact-and-submit)
- [Working rules](#working-rules) · [If you fall behind](#if-you-fall-behind) · [Common traps](#common-traps)
- Appendices: [A. Glossary](#appendix-a-glossary) · [B. Statistics code](#appendix-b-statistics-code) · [C. Real-file repositories](#appendix-c-real-file-repositories)

---

## Deadlines

The submission site was read on 25 December. It closes a day earlier than `plan.md` says. **Work to the times in this table.**

| | Submission site | In UTC+7 | Your target |
|---|---|---|---|
| Abstract registered | Fri 8 Jan 2027, 12 AM AoE | **Fri 8 Jan, 19:00** | Thu 7 Jan, 20:00 |
| Paper and artifact link | Mon 11 Jan 2027, 12 AM AoE | **Mon 11 Jan, 19:00** | Sun 10 Jan, 20:00 |

"12 AM AoE" is the *start* of that day. The conference page gives only the dates, without a time. The plan assumed the end of the day, so its target of 20:00 on Monday 11 January is one hour too late. Check <https://issta2027.hotcrp.com/deadlines> again on 2 January and on 6 January.

A missed abstract deadline ends the project, because the abstract is mandatory.

---

## The study in one page

**The problem.** A source map links generated JavaScript (compiled, minified or bundled) back to the original code. Debuggers and error monitors trust it. A wrong map does not change what the program does, so ordinary compiler testing never notices it.

**The method.** Put unique calls such as `P(100001)` into a program. Each call is a **marker**. Its true position is found by searching the original text. After a tool has processed the program, search the output for the same marker, look that position up in the source map, and compare the answer with the true position. No human judgement is needed.

**Example.** The original has two markers on different lines:

```js
const total =
  P(100001) +      // line 2
  P(100002);       // line 3
```

A minifier prints `const total=P(100001)+P(100002);`. Suppose the map sends the output position of `P(100002)` to line 2. That is a violation: the correct answer is line 3.

**The five verdicts**

| Verdict | Meaning | Violation? |
|---|---|---|
| EXACT | right file, line and column | no |
| SAME_LINE | right file and line, other column | no (reported as precision) |
| WRONG_LINE | right file, wrong line | **yes** |
| WRONG_FILE | wrong file | **yes** |
| UNMAPPED | the map gives no origin | **yes** |

A marker that is missing from the output is **LOST**. This usually means the tool removed dead code. It is counted separately and is never a violation.

**Two kinds of violation.** Keep them apart in every table.

- **EXPLICIT**: a map entry starts exactly at the marker, and it is wrong. The map makes a false claim.
- **INHERITED**: no entry starts at the marker, so the lookup falls back to an earlier entry. The map is only coarse, and the draft standard allows that.

**What you will report**

| Question | Answered by |
|---|---|
| RQ1. How accurate are the maps, per tool and mode? | E1, E1i, E2, E2b, E3 |
| RQ2. What causes the errors, in which stage, and since when? | E4, E5b |
| RQ3. Do three map-reading libraries agree on the same map? | E1 |
| RQ4. Can this check fail, and can it find real bugs? | E0-SF, E5, E6 |

**Expect few errors.** In the pilots, none of the 22 single-file and chain configurations had a line error, and neither did any bundler except webpack in production mode. A table full of zeros is a valid result, but only if you prove that the check *can* find errors. That is why Steps 7 and 12 matter as much as Step 9.

---

## Schedule

| Day | Date | Work | Done when |
|---|---|---|---|
| 1 | Sat 26 Dec | Steps 0–3 | Smoke test matches; rules hashed; oracle tests pass |
| 2 | Sun 27 Dec | Step 4: single-file modes and chains; webpack isolation; begin Step 5 | 30 modes pass their self-test |
| 3 | Mon 28 Dec | Step 4: bundler modes; continue Step 5; Step 6 | All 48 modes pass their self-test |
| 4 | Tue 29 Dec | Finish and freeze the generator; Step 7; pilot runs overnight | E0 passes; generator hashed |
| **5** | **Wed 30 Dec** | Step 8: **gate at 18:00**; start E1 overnight | Supervisor confirms the gate result |
| 6 | Thu 31 Dec | E1 continues; write the E2 and E2b samplers | At least two E1 seeds complete |
| 7 | Fri 1 Jan | E2, E2b, E1i; begin E4; list E5 candidates | Step 10 checks pass |
| 8 | Sat 2 Jan | E4: minimise, isolate, label; draft bug reports | Every violating mode has a root cause or a logged timeout |
| 9 | Sun 3 Jan | E5; E5b runs overnight | At least 10 historical bugs processed |
| 10 | Mon 4 Jan | Finish E5b; E3; E6 | Steps 12 and 13 checks pass |
| **11** | **Tue 5 Jan** | E7; Step 14. **No new experiments after today** | One command rebuilds every table and figure |
| 12 | Wed 6 Jan | Results and method sections; final abstract | Abstract approved by supervisor |
| **13** | **Thu 7 Jan** | Complete draft; **abstract registered by 20:00** | PDF within 18 pages; confirmation saved |
| 14 | Fri 8 Jan | Supervisor reviews; check every reference | Review notes answered |
| 15 | Sat 9 Jan | Revise; package and test the artifact | Clean-copy test passes; 0 identity leaks |
| **16** | **Sun 10 Jan** | Final checks; **submit by 20:00** | Submission receipt saved |
| – | Mon 11 Jan | Spare time only | Site closes at 19:00 |

From day 5, write for one hour each day while experiments run: background first, then method, then related work.

---

## Step 0. Settle these points with your supervisor

Get answers on day 1 and write them in `logs/decisions.md`.

1. **Time.** This is close to full-time work for 16 days, including the New Year holiday. List any days you cannot work.
2. **Machine.** Your own computer, or access to the lab workstation? See the requirements in Step 1.
3. **Reduced scope.** Already settled: your supervisor approved the cuts in amendment A1, items 4–6, on 25 December 2026 (Step 2). Ask now if any of them is unclear.
4. **Second rater.** Three tasks need two people who judge independently: labelling root causes, choosing historical bugs, and matching bugs. You are rater A. Who is rater B?
5. **AI tools.** Which ones may you use? ACM requires the paper to describe how AI was used in the research.
6. **Bug reports.** Who sends them to the tool maintainers? The default is that you draft and your supervisor approves and sends.
7. **Authorship** and author order, agreed before experiments start.
8. **Code storage.** The default is a local git repository, with no public or shared copy.

---

## Step 1. Set up the machine and run the smoke test

**Goal.** Reproduce a known result, so that you can trust your installation.

### 1.1 Requirements

| Item | Requirement |
|---|---|
| System | macOS on Apple silicon, or Linux x64. On Windows, use WSL2 with Ubuntu |
| Node.js | **Exactly 22.22.1.** The run-time check depends on its V8 version, and Rollup 5.1.0 refuses anything below 22.22.0 |
| Memory | 16 GB recommended. Each worker reached 1.34 GB in the pilot |
| Disk | 10 GB free |
| Others | git; Python 3.12; [uv](https://docs.astral.sh/uv/); Docker, for the artifact |
| Folder path | No spaces, apostrophes or accents |

The pilots ran on macOS with Apple silicon. On Linux, treat every expected value in this guide as something to confirm.

### 1.2 Create the project

Put `plan.md` in a new folder called `p2-source-map-accuracy`, open a terminal there, and run:

```bash
mkdir -p src/{adapters,oracle,runtime,gen,faults,realfiles,bundling,minimize,isolate,baselines,history,harness} scripts config pins envs vendor bench/historical results witnesses reports/drafts paper artifact logs analysis data
```

Save this as `env.sh`, and run `source env.sh` in every new terminal:

```sh
[ "$(basename "$PWD")" = "p2-source-map-accuracy" ] || { echo "run this from the project folder"; return 1; }
export P2_ROOT="$PWD" TMPDIR="$PWD/.tmp" XDG_CACHE_HOME="$PWD/.cache"
export npm_config_cache="$PWD/.cache/npm" MPLCONFIGDIR="$PWD/.cache/matplotlib"
mkdir -p "$TMPDIR" "$XDG_CACHE_HOME" "$npm_config_cache" "$MPLCONFIGDIR"
```

The plan's own `env.sh` (plan 8.4) also redirects `HOME`, because it was written for a shared machine. Use the plan's version only if you work on the lab workstation.

### 1.3 Install the pinned tools

Every version below was confirmed on the npm registry on 25 December. Do not upgrade any of them, even if a newer one appears.

```bash
npm init -y
```

```bash
npm install --ignore-scripts --save-exact typescript@7.1.2 ts6@npm:typescript@6.0.3 esbuild@0.28.2 \
  @swc/core@1.16.32 @babel/core@8.1.9 @babel/preset-env@8.1.5 @babel/preset-typescript@8.1.8 \
  terser@5.51.4 uglify-js@3.19.3 oxc-minify@0.163.0 rollup@5.1.0 rolldown@1.5.1 webpack@5.114.1 \
  @rspack/core@2.3.7 @jridgewell/trace-mapping@0.3.31 source-map@0.8.0 sm06@npm:source-map@0.6.1 \
  @jridgewell/remapping@2.3.5 @jridgewell/sourcemap-codec@1.6.0 @jridgewell/gen-mapping@0.3.13 \
  acorn@8.19.2 sourcemap-truth@0.1.1
```

Bun and the older webpack get their own folders. Replace `bun-darwin-aarch64` with `bun-linux-x64` on Linux:

```bash
for v in 1.4.4 1.5.0; do (mkdir -p "envs/bun-$v" && cd "envs/bun-$v" && npm init -y >/dev/null && npm install --ignore-scripts --save-exact "@oven/bun-darwin-aarch64@$v"); done
```

```bash
(mkdir -p envs/webpack-5.113.0 && cd envs/webpack-5.113.0 && npm init -y >/dev/null && npm install --ignore-scripts --save-exact webpack@5.113.0)
```

Then get the specification, its test suite and the esbuild source, which contains one baseline and seven changelog files:

```bash
git clone --depth 1 https://github.com/tc39/source-map-tests.git vendor/source-map-tests
```

```bash
git clone --depth 1 --filter=blob:limit=2m https://github.com/evanw/esbuild.git vendor/esbuild
```

```bash
curl -sL https://tc39.es/ecma426/ -o pins/ecma426-draft.html
```

The plan was written against the draft dated 14 December 2026. If the page now shows a later date, tell your supervisor and check whether clause 12.1 has changed.

Record the name, version and publish date of every package in `pins/pins.json` (`npm view <package>@<version> version time --json`).

### 1.4 Run the smoke test

Copy the script in **plan 8.5** into `scripts/smoke.cjs` and run:

```bash
node scripts/smoke.cjs
```

You must see this, character for character:

```
calibration original-run==text-search: true (9 executed probes, 10 static)
esbuild-min   {"EXACT":10,"SAME_LINE":0,"WRONG_LINE":0,"UNMAPPED":0,"LOST":0} run-time==static: true (9)
terser        {"EXACT":10,"SAME_LINE":0,"WRONG_LINE":0,"UNMAPPED":0,"LOST":0} run-time==static: true (9)
webpack-prod  {"EXACT":5,"SAME_LINE":0,"WRONG_LINE":5,"UNMAPPED":0,"LOST":0} run-time==static: true (9) 10003:want4got9 10004:want5got9 10005:want5got9 10006:want6got9 10007:want7got9
```

The five webpack errors are expected. They are your first positive control: they show that the check can find a real error.

**Check**

- [ ] `node -v` prints `v22.22.1`.
- [ ] The smoke output is identical. If not, stop and find out why before you write any code.
- [ ] `node node_modules/typescript/bin/tsc --version` prints 7.1.2.

---

## Step 2. Freeze the rules before you collect data

**Goal.** Prove later that you did not change the rules after seeing the results.

**2.1** Read plan sections 1, 2, 5 and 6 completely. You must be able to explain H1–H7 in your own words before you continue.

**2.2** Create `logs/amendments.md` with this text and fill in the brackets. Your supervisor approved the cuts in items 4–6 on 25 December 2026. Item 3 applies only if the pilot is too slow, and you confirm it with your supervisor at the gate (Step 8).

```markdown
# Amendment A1, [date and time]. No data had been collected when this was written.

1. Start date: 26 Dec 2026 instead of 22 Dec. All dates in plan section 2 and section 9
   move to the schedule in STUDENT_GUIDE.md. The gate is on Wed 30 Dec, 18:00.
   The experiment freeze is on Tue 5 Jan.
2. Deadlines: the submission site closes on Fri 8 Jan 19:00 (abstract) and
   Mon 11 Jan 19:00 (paper), UTC+7.
3. E1 uses seeds 0-9. If the timing of pilot P1 projects more than 24 hours of wall time
   for E1, seeds 0-4 are used in every cell. Only the timing decides, never the verdicts.
4. E5b covers four emitters (esbuild, Terser, webpack, TypeScript) instead of eight, with at
   most 10 releases each instead of 18, evenly spaced by publish date and always including
   the first and the pinned release. The H7 thresholds do not change.
5. E7 reruns the witnesses only, on the npm versions of 5 Jan.
6. All stretch work (S2-S6) is dropped.
7. Real files are fetched from the same 35 public repositories at the same commits.
8. Rater A: [name]. Rater B: [name, or tool and model].
9. Machine: [system, processor, memory]. Workers: [number].
```

**2.3** Hash the thresholds and the amendment:

```bash
awk '/^## 2\. /,/^## 3\. /' plan.md | shasum -a 256 | tee pins/prereg.sha256
```

The result must start with `03774e6b6436fea7`. Anything else means your copy of `plan.md` was changed.

```bash
shasum -a 256 logs/amendments.md | tee -a pins/prereg.sha256
```

Send both lines and the completed amendment to your supervisor by email, so that there is a dated record.

**2.4** Start `logs/ai_use.md`. For each use of an AI tool, record the date, the tool and model, the task, and how you checked the output. The draft methods paragraph in plan 12 assumes that AI agents did most of the work. Rewrite it at the end to describe what really happened.

**Check**

- [ ] The first hash starts with `03774e6b6436fea7`.
- [ ] Your supervisor has the completed A1 and both hashes.

From now on, never edit a threshold. If something must change, add a new dated amendment *before* you look at the data it affects. The paper reports every amendment.

---

## Step 3. Build the oracle

**Goal.** One small, well-tested module that gives a verdict for a marker. Everything else depends on it.

**3.1 The marker function.** Save as `src/runtime/preload.cjs`. It is used only for the run-time check.

```js
// Defines the global marker function P and records where each call happened.
const rows = [];
globalThis.P = function P(k) {
  const saved = Error.prepareStackTrace;
  Error.prepareStackTrace = (_, frames) => frames;
  const holder = {};
  Error.captureStackTrace(holder, P);          // frame 0 is now the caller of P
  const f = holder.stack[0];
  Error.prepareStackTrace = saved;
  rows.push([k, f.getLineNumber() - 1, f.getColumnNumber() - 1]);   // store zero-based
  return k;
};
process.on('exit', () => process.stdout.write(JSON.stringify(rows)));
```

Use it with `node --require ./src/runtime/preload.cjs program.js`.

**3.2 The lookup and the verdict.** Save as `src/oracle/oracle.mjs`. This code was tested on 25 December against the cases in 3.3.

```js
// Lines and columns are zero-based; columns are UTF-16 units (plain JS string indexes).
// `decoded` is the output of decode() from @jridgewell/sourcemap-codec:
// decoded[line] = [[genCol] | [genCol, sourceIndex, origLine, origCol, nameIndex?], ...]

const EOL = /\r\n|[\n\r\u2028\u2029]/;         // check this against the ECMA-426 draft text

export function findMarkers(text) {            // Map: marker number -> [[line, col], ...]
  const found = new Map();
  text.split(EOL).forEach((s, line) => {
    for (const m of s.matchAll(/(?<![\w$.])P\((\d{6})\)/g)) {
      const k = Number(m[1]);
      if (!found.has(k)) found.set(k, []);
      found.get(k).push([line, m.index]);
    }
  });
  return found;
}

// ECMA-426 draft 12.1: take the last mapping at or before the query (this may be on an
// earlier line) and return EVERY mapping that shares that mapping's generated position.
export function listLookup(decoded, line, col) {
  for (let l = Math.min(line, decoded.length - 1); l >= 0; l--) {
    const segs = decoded[l];
    let i = segs.length - 1;
    if (l === line) while (i >= 0 && segs[i][0] > col) i--;
    if (i < 0) continue;
    return { line: l, col: segs[i][0], hits: segs.filter((s) => s[0] === segs[i][0]) };
  }
  return null;
}

// truth = { source, line, col }; sourceOf(index) returns the cleaned source name.
export function judge(decoded, sourceOf, line, col, truth) {
  const at = listLookup(decoded, line, col);
  const origins = (at?.hits ?? []).filter((s) => s.length > 1)
    .map((s) => ({ source: sourceOf(s[1]), line: s[2], col: s[3] }));
  const inFile = origins.filter((o) => o.source === truth.source);
  const onLine = inFile.filter((o) => o.line === truth.line);

  const verdict = !origins.length ? 'UNMAPPED'
    : !inFile.length ? 'WRONG_FILE'
    : !onLine.length ? 'WRONG_LINE'
    : onLine.some((o) => o.col === truth.col) ? 'EXACT' : 'SAME_LINE';

  const basis = !at ? 'INHERITED_NONE'
    : at.line !== line ? 'INHERITED_CROSSLINE'
    : at.col !== col ? 'INHERITED_SAMELINE' : 'EXPLICIT';

  const violation = ['UNMAPPED', 'WRONG_FILE', 'WRONG_LINE'].includes(verdict);
  return {
    verdict, violation,
    kind: violation ? basis : null,
    crossline: basis === 'INHERITED_CROSSLINE',
    ambiguous: new Set(origins.map((o) => `${o.source}:${o.line}`)).size > 1,
  };
}
```

Read clause 12.1 and the line-terminator rule in `pins/ecma426-draft.html` yourself, and confirm that the code matches them.

**3.3 Tests.** Write `src/oracle/oracle.test.mjs` with `node:test`. The marker is at output line 1, column 10. Its true origin is `a.js`, line 4, column 2 (all zero-based). `sources` is `['a.js', 'b.js']`.

| Decoded map | Verdict | Kind |
|---|---|---|
| `[[], [[10,0,4,2]]]` | EXACT | – |
| `[[], [[10,0,4,0]]]` | SAME_LINE | – |
| `[[], [[10,0,9,0]]]` | WRONG_LINE | EXPLICIT |
| `[[], [[3,0,9,0]]]` | WRONG_LINE | INHERITED_SAMELINE |
| `[[[0,0,9,0]], []]` | WRONG_LINE | INHERITED_CROSSLINE |
| `[[], [[10,1,4,2]]]` | WRONG_FILE | EXPLICIT |
| `[[], [[10]]]` | UNMAPPED | EXPLICIT |
| `[[], []]` | UNMAPPED | INHERITED_NONE |
| `[[], [[11,0,4,2]]]` | UNMAPPED | INHERITED_NONE |
| `[[], [[10,0,9,0],[10,0,4,2]]]` | EXACT, and `ambiguous` is true | – |
| `[[[0,0,4,2]], []]` | EXACT, and `crossline` is true | – |

Also test `findMarkers` on a text with CRLF line ends and an emoji before the marker, and check that it ignores `o.P(100003)` and `(0,P)(100007)`.

**3.4 The three consumers.** Write `src/oracle/consumers.mjs`. It asks each library for its single answer and gives it the same verdict classes.

| Consumer | Call | Line it expects | Take care |
|---|---|---|---|
| trace-mapping 0.3.31 | `originalPositionFor(map, {line, column})` | 1-based | column is 0-based |
| Mozilla source-map 0.8.0 | `const c = await new SourceMapConsumer(map)` | 1-based | always call `c.destroy()` in `finally`, or memory leaks |
| Node `module.SourceMap` | `findEntry(line, column)` | 0-based | do not use `findOrigin` |

Add a test for a known difference. At a position on a line that has no segments, the first two return null and Node returns the mapping of the previous line. When two segments share a position, the first two return the first and Node returns the last.

**Check**

- [ ] `node --test` passes.
- [ ] You can explain to your supervisor why EXPLICIT and INHERITED are different.

---

## Step 4. Build the 48 adapters

**Goal.** One common interface to 13 tools in 48 modes.

**4.1 One interface for all.** Every adapter exports the same three things:

```js
export const mode = 'terser';
export async function version() { /* read it from the loaded package, never from memory */ }
export async function build({ files, entry, dir }) { /* return [{ name, code, map }, ...] */ }
```

Return a list, because a bundler can write several output files.

**4.2 The modes.** Plan 5.4 is the full definition. The calls below are starting points.

| Modes | Starting call |
|---|---|
| `ts6-esnext`, `ts6-es2015`, `ts6-es5` | `require('ts6').transpileModule(code, { fileName, compilerOptions })`. ES5 needs `ignoreDeprecations`; find the value in the documentation |
| `ts7-esnext`, `ts7-es2015` ✔ | `new (require('typescript/sync').API)().transpileModule(...)`. Use **numeric** enum values; strings crash it. There is no ES5 |
| `esb-esnext`, `esb-es2015`, `esb-min` ✔ | `esbuild.transformSync(code, { sourcemap: true, sourcefile, target, minify })` |
| `swc-es2022`, `swc-es5`, `swc-min` | `swc.transformSync(...)` and `swc.minifySync(...)` with source maps on, and `swcrc: false` |
| `babel-plain`, `babel-ie11` | `babel.transformSync(...)` with `sourceMaps: true, configFile: false, babelrc: false` |
| `terser` ✔, `terser-top` | `await terser.minify({ [name]: code }, { sourceMap: true })`; add `toplevel` and `module` for `-top` |
| `uglify`, `uglify-top` | `UglifyJS.minify({ [name]: code }, { sourceMap: true })`; add `toplevel` for `-top` |
| `oxcmin` | the synchronous minify function of `oxc-minify`, with source maps on |
| 12 chain modes | tool 1, then tool 2 (see 4.4) |
| `rollup-esm`, `rollup-cjs`, `rolldown`, `rolldown-min` | JavaScript API, `generate({ format, sourcemap: true })` |
| `esbb`, `esbb-min` | `esbuild.build({ bundle: true, sourcemap: true, write: false, ... })` |
| `wp-dev`, `wp-prod` ✔ | as in the smoke script, with `devtool: 'source-map'` |
| `rspack-dev`, `rspack-prod` | same configuration as webpack, through `@rspack/core` |
| `bun144`, `bun150` and their `-min` modes | command line: the Bun binary in `envs/bun-<v>`, `build`, with an external source map |
| 4 webpack isolation modes | see 4.3 |

✔ means that this call was run on 21 December and its form is recorded in the plan. For the rest, open the tool's documentation, confirm the option names for the pinned version, and use the **documented default with source maps on**.

For each mode, add a row to `config/modes.csv`: mode, tool, version, exact options, documentation URL, date you opened it, and the most detailed map setting the tool documents. This table goes into the paper.

**4.3 Do the webpack isolation first (day 2).** The scouts who prepared the plan disagreed about which minifier webpack 5.114.1 uses. Run the smoke program through these modes, and save the result in `results/e4/webpack_isolation_smoke.json`:

| Mode | What it removes |
|---|---|
| `wp-prod` | nothing (reference) |
| `wp-prod-terser` | replaces the default minifier with Terser |
| `wp-prod-nomin` | no minifier |
| `wp-prod-noconcat` | `optimization.concatenateModules: false` |
| `wp5113-prod` | uses the older webpack 5.113.0 |

Read the minimizer from `compiler.options.optimization.minimizer` and record its name. Until this is done, do not write anywhere that a specific webpack component is at fault.

**4.4 Chains.** There are six pairs: `ts7-esnext>terser`, `ts6-es2015>swc-min`, `babel-ie11>esb-min`, `swc-es5>uglify`, `esb-esnext>terser` and `rollup-esm>terser`. Each pair gives two modes:

- `/nat`: tool 2 receives the map of tool 1 and combines them itself. Check in the documentation whether tool 2 accepts an input map. If it does not, record the mode as "not supported".
- `/ext`: tool 2 runs without an input map, and `@jridgewell/remapping` combines the two maps.

The mode `ts6-es2015>swc-min /nat` should show errors, because of a known open bug (swc #10504). If it shows none, build it with `@swc/core@1.11.24` in its own folder and use that as the positive control. Record this as an amendment.

**4.5 Self-test for every adapter.** Use one fixed 10-marker program per corpus and assert that:

1. the loaded version equals the pinned version;
2. the output is not empty and the map has `version: 3`;
3. every marker is found or listed as LOST;
4. running the output gives the same positions as the text search.

**Check**

- [ ] All 48 modes pass their self-test, or are recorded as not supported with a reason.
- [ ] Every row of `config/modes.csv` has a documentation URL.

The shared adapter registry is in `src/adapters/index.js`; each mode exposes `mode`, `version()` and `build({ files, entry, dir })`. Select one adapter with `node src/harness/index.js --mode esb-min`, or run the registered set with `node src/harness/index.js --all`. The adapter tests exercise the common output/map contract and run-time marker positions for all 48 modes.

---

## Step 5. Build the program generator

**Goal.** 100,000 valid programs that anyone can regenerate from a seed. This is the largest coding task, so build it in small working stages.

**5.1 Two corpora, two printers**

| | Corpus S | Corpus M |
|---|---|---|
| Content | one script, 80–200 lines | 2–3 ES modules, 40–100 lines each |
| Markers | 40–120 | in every module |
| Extras | – | dynamic `import()`, one CommonJS module, a re-export cycle: each with probability 0.3 |

Generate one abstract program, then print it **twice**: with a **plain** printer (one statement per line, no comments) and with a **layout** printer (awkward line breaks, long lines, comments). The two printings are the two **arms**. Because the program is the same, any difference comes from the layout.

**5.2 Order of work**

1. Random numbers from a seed: hash `(corpus, seed, index)` with SHA-256 and use the hash to start a small deterministic generator. Never use `Math.random()`.
2. Five simple constructs and the plain printer. Run them through the harness at once.
3. The remaining constructs in plan 5.3, a few at a time.
4. Layout operators L1–L8, then L9–L12 if there is time.
5. Corpus M.
6. The `es2019` profile, which leaves out newer syntax so that old tool releases can read the programs.

**5.3 Rules for markers**

- The number has six digits, is unique in the program, lies between 100001 and 999999, and does not end in 0.
- Print exactly `P(123456)`. Never `(0,P)(...)`, `obj.P(...)`, or a space before the bracket.
- Never write marker text inside a comment or a string.
- For conditions and loop limits, read a global variable `__I`. Otherwise minifiers correctly delete the branch and you lose the marker.
- Record for each marker its construct, position kind and layout operators. Do **not** record its position. Always get that from `findMarkers`.

**5.4 Validity.** A program is valid if Node parses it and it ends within 1 second without an uncaught exception. If it fails, try again with a sub-seed, up to five times. Then use the next free index from 5,000 upward and log it.

**5.5 Freeze (Tue 29 Dec).** After the tests pass and before the pilot:

```bash
tar -czf pins/generator_G1.tar.gz src/gen && shasum -a 256 pins/generator_G1.tar.gz | tee pins/generator_G1.sha256
```

After this, change the generator only to fix a validity error, and log it as version G2 (plan 5.3).

**Keep the historical bugs away from the generator.** Do not open the bug lists of Step 12 before this freeze. If you tune the generator to known bugs, the recall result in RQ4 means nothing. Plan section 6 already names some candidates, so mention that in the threats to validity.

**Check**

- [ ] At least 95% of programs are valid, in each corpus and each arm.
- [ ] Regenerating 100 programs gives byte-identical files.
- [ ] `pins/generator_G1.sha256` exists.

---

## Step 6. Build the harness

**Goal.** Run everything in parallel, survive a crash, and store only what is needed.

**6.1 For each program and mode, a worker does this:**

1. Generate the program and find the true marker positions.
2. Build it in a private temporary folder, read the code and maps, and delete the folder.
3. Find the markers in the output; count LOST and DUPLICATED.
4. Judge each marker with the oracle and with the three consumers.
5. Run the output and compare positions: every program in corpus S, only seed 0 in corpus M.
6. Write one summary row, plus detail rows for violations and disagreements only.

If a marker appears more than once in the output, judge every copy and keep the worst verdict.

**6.2 Rules**

- Start with 3–4 workers. End each worker after 250 programs, because memory grows.
- Time limits: 30 seconds to build, 5 seconds to run. Kill the whole process group on a timeout.
- Record failures as `ADAPTER_ERROR` or `RUN_ERROR`. Do not drop them silently.
- After each (corpus, arm, seed), write a `DONE` file with the row count and the file hash. A restart skips finished parts.
- **Never store all outputs.** That would take about 45 GB. Programs can be regenerated from their seeds.
- Record tool version, Node version and machine in every row. Plan 5.6 has the full format.

**6.3** Write `scripts/check_acceptance.mjs`. Given an experiment name, it checks the conditions in the last column of the plan 6 table and prints PASS or FAIL.

**Check**

- [ ] 50 programs run through all modes without a crash.
- [ ] If you kill the run and restart it, the final files are identical.

For a single-program adapter check, run `node src/harness/index.js --mode <mode> [path/to/program.js]`. Add `--json` for machine-readable output. The default mode is `wp-prod`; `--all` runs the full adapter registry.

---

## Step 7. Calibrate: E0 and E0-SF

**Goal.** Show that the check raises no false alarms (E0) and does not miss errors (E0-SF). If this step is weak, no later number can be trusted.

**7.1 E0: no false alarms.** Use 2,000 programs from seed 1000.

| Test | Required result |
|---|---|
| Identity: build a map that sends every token to itself | 100% EXACT |
| Original run: positions reported by V8 against text search | 0 differences |
| Line shift: add 1, then 7, blank lines at the top | every expected line moves by exactly 1 or 7, in every mode |
| Consumers on the tc39 test suite | a result for all 101 tests and all consumers |
| TypeScript 7: API against command line, 100 programs | same verdicts |
| Mozilla: create and destroy 10,000 consumers | memory grows by less than 50 MB |
| source-map 0.6.1 against 0.8.0 | record whether the answers are identical |

**7.2 E0-SF: no missed errors.** Take 2,000 correct maps, damage each one on purpose, and see whether the check notices.

| Damage | Required result, at markers with exactly one segment |
|---|---|
| original line +1 | detected 100% |
| original line −1 | detected 100% |
| source file swapped | detected 100%, as WRONG_FILE |
| second segment added with a different origin | flagged `ambiguous` 100% |
| name index shifted | detected 0% (names are not checked, so this is the negative control) |

Also damage segments that cover **no** marker, and report how often that goes unnoticed. This is an honest limit of the method.

**Check**

- [ ] `results/e0/calibration.json` and `results/e0/seeded_faults.csv` exist, and every required result is met.
- [ ] Every difference was traced to a cause. Do not explain one away.

---

## Step 8. Pilot and gate

**Goal.** Decide with numbers which paper you are writing.

**8.1** Write `scripts/gate_day3.mjs`, which computes the table below, and add its hash to `pins/prereg.sha256` **before** you start the pilot.

**8.2** On Tuesday evening, run the pilot (P1): seed 1000, 1,000 programs per corpus and arm, all 48 modes. Pilot data never enters the final results.

**8.3** On Wednesday, minimise and isolate the violations found (Step 11), and run test G9.

**8.4 The gate, Wed 30 December, 18:00**

| | Condition |
|---|---|
| G1 | All 48 modes covered; at least 12 of 13 tools have at most 2% adapter errors |
| G2 | Identity test: 0 non-exact, over at least 2,000 programs |
| G3 | Original run: 0 differences over at least 50,000 executed markers; line shift: 0 differences |
| G4 | Run-time and static positions: 0 differences, or each one traced to a harness error that you fixed |
| G5 | At least 95% valid programs per corpus and arm; regeneration test passed |
| G6 | Smoke output still identical |
| G7 | All required results of 7.2 met |
| G8 | Consumers disagree only at positions flagged `ambiguous` or `crossline` |
| G9 | The frozen generator changes its verdict on at least one of three known fixes: Terser 5.13.1→5.14.0, Terser 5.16.1→5.16.2, webpack 5.113.0→5.114.1 |
| D | At least 2 root causes with EXPLICIT violations in at least 2 unrelated tools, not by design, at least 1 labelled new by both raters |

| Result | What you do |
|---|---|
| G1–G9 and D pass | **Defect paper.** Lead with the bugs |
| G1–G9 pass, D fails | **Measurement paper.** Lead with the accuracy table. This is the most likely result, and it is fine |
| Only G9 fails | **Characterisation paper:** what marker checks can and cannot see |
| Any of G1–G8 fails | Fix it by Thu 31 Dec, 18:00, and run the gate again |
| Still failing then | **Floor version** (plan 10): no generator; fixed template, real files, real bundles |

**8.5** Calculate the expected time for E1 from the pilot. If it is more than 24 hours at your number of workers, use seeds 0–4 (amendment A1, item 3). Tell your supervisor the projected time and get their agreement before you start E1.

**Check**

- [ ] `results/gate/gate_day3.json` is saved, and your supervisor has confirmed the result in writing.

---

## Step 9. Main campaign: E1 and E1i

**Goal.** The main accuracy table.

**E1.** Seeds 0–9 × 5,000 programs × 2 corpora × 2 arms, through all modes. The four webpack isolation modes use seeds 0–1 only. The plan estimates 25.5 core-hours on an Apple M3 Ultra, which is about 8.5 hours with 3 workers. Your pilot gives the figure for your own machine.

1. Start with seed 0 of both corpora. Check the row counts and errors before you start the rest.
2. Let it run overnight. Each morning, check the `DONE` files, the error rate and the free disk space.
3. Do not look for interesting results and then change something. Fix only harness errors, log them, and rerun every affected part completely.

**E1i.** Do the markers themselves change what the tools do? Take 1,000 plain programs per corpus. Build each one twice, once with markers and once with every marker replaced by `void 0`. Compare the outputs after removing the marker and `void 0` tokens. Report the share that is identical.

**Files.** `results/e1/cells.csv` has one row per mode, corpus, arm and consumer: surviving markers, LOST, violations, how many are EXPLICIT, and programs with a violation. Also write `consumers.csv`, `precision.csv` and `intrusiveness.csv`.

**Check**

- [ ] 40 `DONE` files (20 if you use seeds 0–4), each with 5,000 valid programs.
- [ ] Adapter errors are at most 2% in each mode, or explained in `errors.md`.

---

## Step 10. Real code: E2 and E2b

**Goal.** Show whether the result also holds for code that people really wrote.

**Never run this code.** Do not install its dependencies and do not execute it. You only compile it and read the maps.

**10.1** Fetch the repositories with the script in [Appendix C](#appendix-c-real-file-repositories).

**10.2 E2: single files.** The sampling rule is fixed in plan 5.5:

- Take `.ts`, `.js` and `.mjs` files. Leave out `.tsx`, `.d.ts`, files over 204,800 bytes, names containing `.min.`, and paths with a folder called `node_modules`, `dist`, `build` or `vendor`.
- Include all `.js` and `.mjs` files first. Then add `.ts` files shuffled with seed 20261222, at most 900 files per repository, until you have 7,000.
- Insert a marker right after the `{` of each function, method, arrow function, `if`, `else` and loop, at most 50 per file. Insert it on the same line, so that no line moves. If the block starts with a directive such as `'use strict'`, put the marker after it.
- `.ts` files go through 9 modes; `.js` files also go through 4 minifier modes (listed in plan 5.5).

Your pool should have about 29,005 `.ts`, 1,099 `.js` and 223 `.mjs` files. If your numbers are far off, your filter is different.

**10.3 E2b: real bundles.** Take entry files whose relative imports lead to 2–15 modules in total, at most 50 per repository, up to 500 bundles. Remove types with Node's `module.stripTypeScriptTypes(code, { mode: 'strip' })`, which keeps every position. Mark all package imports as external. Build with the 14 bundler modes.

**10.4** Record the public URL, commit and path of every file. Never record a local folder path.

**Check**

- [ ] E2: at least 4,500 files in the `.ts` modes, and all sampled `.js` and `.mjs` files that have an insertion point.
- [ ] E2b: at least 300 bundles from at least 10 repositories. If there are fewer, raise the limit to 100 per repository, log it, and report the number.

---

## Step 11. Root causes: E4

**Goal.** Turn thousands of violations into a short list of real causes.

1. **Group** violations by tool, mode, verdict and the syntax around the marker. Start with the largest group.
2. **Pick** the smallest program in the group.
3. **Minimise** it by delta debugging: remove lines, then tokens, while the same violation remains. Stop after 400 attempts or 120 seconds.
4. **Merge** groups whose minimised programs have the same structure.
5. **Isolate the stage.** For webpack, go through the modes in 4.3 and find the first one that fails. For a chain, test each tool alone.
6. **Rerun with the most detailed map setting** in `config/modes.csv`. If the violation disappears, label it "depends on configuration".
7. **Find the versions:** test earlier releases to find the first affected one, and any that fixes it.
8. **Label it.** Raters A and B search the changelog and the issue tracker separately, without discussing it, and choose one label:

| Label | Needs |
|---|---|
| new | no matching report found; search terms saved |
| known-open | link to the open issue |
| known-fixed | link and the fixing version |
| by-design | link to a **current** statement by a maintainer |
| unclear | a short reason |

Hide three known cases in the list without marking them, to measure how often each rater misses one. Save both files *before* you compare them. Your supervisor decides disagreements.

Stop when 150 programs have been minimised, or when 30 in a row give nothing new.

**For each cause, save** a folder in `witnesses/` with the original, the output, the map, the versions, the command and a two-line explanation. Rerun it once in a new process to confirm it.

**Bug reports.** Draft one per new cause in `reports/drafts/`. Send nothing until your supervisor approves it. The paper may say "reported" only for reports that were really sent, and "confirmed" only if a maintainer agreed.

**Check**

- [ ] The causes cover at least 95% of violating markers; the rest are listed with counts.
- [ ] Every cause has a witness, a stage and two independent labels.

---

## Step 12. Old bugs and old releases: E5 and E5b

**Goal.** Show that the check finds real bugs that were already fixed, and find out when mapping errors entered the tools.

**12.1 E5: can we find known bugs?** Start only after the generator is frozen, and finish the bug list before you look at any E5b result.

1. Collect 15 or more candidate bugs from changelogs and issues. Plan 6 lists where to begin.
2. Raters A and B apply the inclusion rule separately. A bug qualifies if:
   - it reports a wrong line, wrong file or missing mapping for executable code;
   - the fixing release is known;
   - both the broken and the fixed release install and load;
   - you can write an example in 30 minutes;
   - it does not need JSX, decorators or an input map.
3. For each bug, run the first 1,000 programs of seed 0 in each arm, on the broken and on the fixed release.
4. Count a **matched detection** only if a marker fails on the broken release, passes on the fixed one, *and* the minimised program shows the problem described in the issue.
5. Also write one small example from each issue and check that the oracle detects it.

Report misses openly. If fewer than 10 bugs qualify, present them as case studies and give no percentage.

**12.2 E5b: when did errors appear?** Use esbuild, Terser, webpack and TypeScript, with at most 10 releases each (amendment A1, item 4). For each release, run the first 1,000 programs of seed 0 in each arm, or 200 for webpack. When an EXPLICIT violation appears that was absent one release earlier, minimise it, label it and record the date.

**12.3 Installing old releases.** Install each into `envs/hist/<tool>-<version>` with `npm install --ignore-scripts --save-exact`, test that it loads, run it, and delete it.

| Tool | macOS on Apple silicon | Linux x64 |
|---|---|---|
| esbuild before 0.16 | also install `esbuild-darwin-arm64@<v>` (0.8.47 or later) | also install `esbuild-linux-64@<v>` |
| esbuild from 0.16 | also install `@esbuild/darwin-arm64@<v>` | also install `@esbuild/linux-x64@<v>` |
| SWC (E5 only) | also install `@swc/core-darwin-arm64@<v>` | also install `@swc/core-linux-x64-gnu@<v>` |
| Terser, webpack, TypeScript up to 6 | nothing extra | nothing extra |

For esbuild before 0.16, also set `ESBUILD_BINARY_PATH` to the binary in the platform package. If a release cannot parse at least 90% of the programs, run it again with the `es2019` profile.

**Check**

- [ ] At least 10 bugs, each with an install log, two rater decisions and a result on both releases.
- [ ] Every selected E5b release has a result or a logged installation failure.

---

## Step 13. Chains, method checks and drift: E3, E6, E7

**E3: chains.** This needs no new runs. For each marker in a chain, you already have three verdicts: tool 1 alone, tool 2 alone, and the final map. A **composition violation** is a marker for which both stages are correct and the final map is wrong. Count it per chain and per composition type.

**E6: method checks**, on seed 0 of E1:

- *Agreement:* do run-time and static positions match for every executed marker?
- *Static-only share:* how many violations are in code that never ran, so that a run-time test would miss them?
- *Baselines:* what would existing checks have found? Compare with token identity (re-implement the idea in esbuild's `scripts/verify-source-map.js`), `sourcemap-truth`, the clause 9.2.4 token-start check, map validity, and one fixed 150-line test program. Triage 20 flags that only a baseline raised.

**E7: drift.** On 5 January, install the newest version of each tool in a separate folder and rerun your witnesses. Report which bugs still exist. Do not replace any main result with these numbers.

**Check**

- [ ] The acceptance conditions for E3 and E6 in plan 6 print PASS.
- [ ] Every witness has a 5 January row.

---

## Step 14. Statistics, tables and figures

**14.1 The main number.** Violation rate = violating markers ÷ surviving markers. Report the exact counts beside every rate.

**14.2 Classes.** The threshold τ is 0.1%, which is one wrong line per 1,000 markers.

| Class | Rule |
|---|---|
| ACCURATE | the upper limit of the interval is below τ |
| VIOLATING | the lower limit is above τ |
| INDETERMINATE | anything else |
| DEFECT-FREE (separate flag) | no EXPLICIT violation on which the consumers agree |

A mode is ACCURATE only if **both** arms are. Always give the DEFECT-FREE flag next to the class. A mode can be "accurate" at 0.1% and still have a real bug.

**14.3 Intervals.** Markers in one program are not independent, so the unit is the **program**. Use the functions in [Appendix B](#appendix-b-statistics-code). They were tested on 25 December and reproduce the thresholds that plan 2 gives for H5.

- Cells with violations: ratio interval at the corrected level 0.05/m, where m is the family size (36 for H1, 10 for H2, 24 for H3).
- Cells with zero violations: exact bound. With 50,000 programs, at most 0.006% of programs can be affected. With 25,000 it is 0.012%, and zero cells still classify as ACCURATE.
- Cells between τ/3 and 3τ: also run the cluster bootstrap in plan 5.8.
- Historical recall: Wilson interval.

**14.4 One command rebuilds everything.** `make -C analysis all` must regenerate every table and figure from the result files, and write every number used in the text to `paper/macros.tex`. Never type a result into the paper by hand. Plan 13 lists the planned tables and figures.

**14.5 Decide H1–H7** strictly by the rules in plan 2. Report each outcome, including the ones you did not hope for.

**Check**

- [ ] Delete all tables and figures, run the command, and get the same files back.
- [ ] Your supervisor has checked five numbers of their choice against the raw data.

---

## Step 15. Write the paper

**Format.** `\documentclass[acmsmall,screen,review,anonymous]{acmart}`, at most 18 pages including figures and appendix. References and the Data Availability section do not count. A longer paper is rejected without review.

**Order of writing:** method → results → background → related work → threats → introduction → abstract. Plan 13 gives a page budget for each section and a draft abstract.

**Novelty.** The marker idea is **not** new. Fitzgerald described it in 2013, and Scala.js has used it since 2014. Credit them clearly. What is new is the first *measurement* across tools. Use the wording in plan 4, "Novelty wording".

| Do not write | Because |
|---|---|
| "exact oracle", "we invent markers" | not true |
| "no one has tested source maps" | individual projects do; say that no study compares tools |
| "bug", before Step 11 is complete | it may be by design |
| "confirmed" | unless a maintainer or your supervisor confirmed it |
| "real-world accuracy", for generated programs | the rate depends on the generator |
| "the esbuild author's page", for *Browser source map bugs* | the page shows no author; cite its title and URL. The project catalogue names one, so do not copy that entry |

**References.** Open and read every source before you cite it. Record it in `paper/refcheck.csv` with URL, date opened, title, authors and venue. One invented reference can get the paper rejected.

**Also needed:** a methods paragraph on AI use, based on `logs/ai_use.md`; a Data Availability section (draft in plan 13); every amendment; and threats to validity (plan 11).

**Check**

- [ ] At most 18 pages, with no TODO, `??` or placeholder left.
- [ ] Every claim points to a result file that passed its acceptance check.
- [ ] Every reference has a row in `refcheck.csv`.

---

## Step 16. Package the artifact and submit

**16.1 Artifact (Sat 9 Jan).** Copy source code, configuration, result rows, witnesses, pins, lockfiles and analysis scripts into `artifact/`. Then:

- Replace every absolute path with `/w/`.
- Search for your name, user name, computer name, email addresses, university, local folder names and issue links. The result must be **0 hits**. Leave out the `.git` folder, `logs/decisions.md` and `reports/`.
- Include real files only from repositories with an MIT or Apache-2.0 licence, together with the licence. List all others by URL, commit and path.
- Build the container from `node:22.22.1-slim`, and run a 30-minute smoke test inside it, from a clean copy.
- Your supervisor chooses the anonymous hosting site.

**16.2 Abstract (Thu 7 Jan).** Agree on title, abstract, author list, topics and conflicts of interest. Register by 20:00 and save the confirmation.

**16.3 Paper (Sun 10 Jan)**

- [ ] The PDF shows no name, no affiliation, no identifying link and no acknowledgement. Check the PDF properties too.
- [ ] The artifact link opens in a private browser window and does not show who owns it.
- [ ] The second reference check is done.
- [ ] Your supervisor has approved the final PDF.
- [ ] Submit by 20:00, download the submitted PDF and open it.

---

## Working rules

1. **Data only after rules.** Rules are fixed and hashed first. Changes are dated amendments.
2. **No claim without a file.** If you cannot name the result file, do not write the sentence.
3. **Never hide a failure.** Log crashes, exclusions and failed installs with counts.
4. **Verify surprising results** on one small program by hand before you believe them.
5. **Back up every evening** to a second private place: code, `pins/`, `logs/` and `results/`.
6. **Ask early.** If you are stuck for more than two hours, write to your supervisor.

**Send this report every evening:**

```
Day N, date
Finished today (with the check that passed):
Not finished, and why:
Numbers or behaviour that surprised me:
Decision I need from you:
Plan for tomorrow:
```

**Stop and call your supervisor at once if:** the smoke output changes; a calibration test fails; you want to change a threshold or the frozen generator; you find something that leaks private data; or you are more than one day behind.

---

## If you fall behind

Agree every cut with your supervisor, and record it as an amendment *before* you see the results it affects. Cut in this order:

1. E5b, the release history. H7 is then dropped, and the paper says so.
2. E2b, real bundles.
3. E1i, down to 200 programs per corpus.
4. E5, down to a few case studies without a recall percentage.
5. E1, from 10 seeds to 5.

**Never cut:** E0, E0-SF, E1, E2, the root cause of every violating mode, the static and run-time agreement check, the reference check, or the anonymity check.

---

## Common traps

| Trap | What to do |
|---|---|
| `npx tsc` and `node_modules/.bin/tsc` run TypeScript **6**, not 7 | Call `node node_modules/typescript/bin/tsc`, or use the API |
| TypeScript 7 crashes on string options | Use numeric enum values |
| The smoke script uses five-digit markers | The study uses six digits; do not copy its search pattern |
| Libraries count lines from 1 or from 0 | Convert at the edge, and store zero-based everywhere |
| `(0,P)(k)` makes V8 report a different column | Only the plain shape `P(k)` is allowed |
| Memory grows with the Mozilla library | Call `destroy()`, and restart workers |
| `TMPDIR` is not set on Linux, so the smoke script crashes | Run `source env.sh` first |
| `GIT_NO_LAZY_FETCH=1` from the plan's `env.sh` breaks the repository download | The script in Appendix C switches it off |
| LOST markers counted as errors | They are removed dead code; report them separately |
| Development builds of webpack and Rspack show many SAME_LINE verdicts | Their maps work per statement, by design; this is not an error |

---

## Appendix A. Glossary

| Term | Meaning |
|---|---|
| Emitter | A tool that writes source maps: a compiler, minifier or bundler |
| Consumer | A library that reads source maps |
| Mode | One tool with one fixed configuration, for example `esb-min` |
| Chain | Two tools, one after the other |
| Segment, mapping | One entry in a map: output position → original position |
| Marker | A unique call `P(123456)` |
| Oracle | The rule that decides whether a result is right or wrong |
| Corpus S, corpus M | Single-script programs, multi-module programs |
| Arm | Plain or layout printing of the same program |
| Cell | One mode × corpus × arm × consumer |
| Witness | A small program that shows one violation |
| Root cause | One responsible component plus one minimised pattern |
| Lineage | Tools that share code. They count once: Rolldown uses oxc, and Rspack uses SWC |

---

## Appendix B. Statistics code

Save as `analysis/intervals.py`. It needs only the Python standard library.

```python
from math import sqrt
from statistics import NormalDist


def ratio_interval(viol, surv, m=1, alpha=0.05):
    """viol[i], surv[i]: violating and surviving markers of program i. m: family size."""
    n, total = len(surv), sum(surv)
    r = sum(viol) / total
    s2 = sum((y - r * x) ** 2 for y, x in zip(viol, surv)) * n / (n - 1)
    half = NormalDist().inv_cdf(1 - alpha / m / 2) * sqrt(s2) / total
    return r, max(0.0, r - half), r + half


def zero_bound(n_programs, conf=0.95):
    """Upper bound on the share of violating programs when none of n violates."""
    return 1 - (1 - conf) ** (1 / n_programs)


def wilson(k, n, z=1.959964):
    """95% interval for k successes out of n."""
    p, d = k / n, 1 + z * z / n
    centre = p + z * z / (2 * n)
    half = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (centre - half) / d, (centre + half) / d
```

Test it: `zero_bound(50000)` must give 5.99e-05. The lower limit of `wilson(7, 10)` must be at least 0.35, and that of `wilson(6, 10)` must be below 0.35.

---

## Appendix C. Real-file repositories

These are the 35 public repositories and commits fixed in plan 5.5. Some contain no eligible file; keep them in the list anyway. The script downloads only `.ts`, `.js` and `.mjs` files and licences. The plan estimates about 0.2 GB of eligible files.

Save as `scripts/fetch_repos.sh`:

```bash
#!/usr/bin/env bash
# usage: bash scripts/fetch_repos.sh config/repos.txt data/repos
set -euo pipefail
unset GIT_NO_LAZY_FETCH                 # the checkout below has to fetch file contents
export GIT_LFS_SKIP_SMUDGE=1
mkdir -p "$2"
while read -r url sha; do
  [ -n "$url" ] || continue
  dir="$2/$(echo "$url" | sed -E 's#.*/([^/]+)/([^/]+)$#\1__\2#')"
  [ -f "$dir/.fetched" ] && continue
  rm -rf "$dir"; git init -q "$dir"
  git -C "$dir" remote add origin "$url"
  git -C "$dir" sparse-checkout set --no-cone '*.ts' '*.js' '*.mjs' '!*.d.ts' '/LICENSE*'
  git -C "$dir" fetch -q --depth 1 --filter=blob:none origin "$sha"
  git -C "$dir" checkout -q FETCH_HEAD
  [ "$(git -C "$dir" rev-parse HEAD)" = "$sha" ] && touch "$dir/.fetched"
  echo "$dir $(du -sh "$dir" | cut -f1)"
done < "$1"
```

Save as `config/repos.txt`:

```text
https://github.com/Aider-AI/aider 5dc9490bb35f9729ef2c95d00a19ccd30c26339c
https://github.com/All-Hands-AI/OpenHands 28464621d879e3e9b3ceeae9d70a71d96da6212d
https://github.com/BerriAI/litellm 30f33a949b8a2bb890a2baee18e2ab7ab015a4f7
https://github.com/Mirascope/mirascope debbd0317fe158417fcb539636b0405ecd6b8960
https://github.com/PrefectHQ/marvin 98d5bfa31494daaad4667ac2b5623ea699a7f12c
https://github.com/SWE-agent/SWE-agent 3ea751c087f32b16e039a2233dd6eefecef325d5
https://github.com/SWE-agent/mini-swe-agent 04d809ceab9df28f9adaed044884180159172930
https://github.com/ag2ai/ag2 585dba87e13911527710db9c7b47346e74e4f54b
https://github.com/agno-agi/agno 44219f8532e2fe6ce936850455f4b9a2567e4194
https://github.com/block/goose 50666ae0b9a51e260b52b7efbab2e4e020346e94
https://github.com/cline/cline cfe9cadab99617d5013bf89f07b079d105057791
https://github.com/continuedev/continue 5522c6f44ca0ac3528b37244818fbfa39b5af470
https://github.com/crewAIInc/crewAI 894898f84c4ac0a89f24bf7bee6c381eb0e67f51
https://github.com/deepset-ai/haystack 9872f764f16913f6919eddd955c25c78554bc00a
https://github.com/dottxt-ai/outlines c52af8472c6fe8a607a733ec11b709476af77a96
https://github.com/google-gemini/gemini-cli 9c1b0a610534d6f8120964cf2672c07807d8fc90
https://github.com/google/adk-python 460715b6c62c8e9ab00931c502381ee0364e39b6
https://github.com/griptape-ai/griptape 041bc35dae9e3bd9ac3037c18d53034f2a328bb1
https://github.com/guidance-ai/guidance 21b1d90dfbebff4b141df70c714c8af15aa5f4af
https://github.com/huggingface/smolagents 30bb1161095dbae2271e6bc3cc4c219cc3897a57
https://github.com/instructor-ai/instructor e12f8b49203b0c1f253d27c1e709d0a09b9fc5a8
https://github.com/langchain-ai/langchain 348c9dc572599947d2d7d33d6a5b8b936e92a1d4
https://github.com/langchain-ai/langchainjs 778566e60d9dde923a9074e6ebbe2129dcb9d580
https://github.com/langchain-ai/langgraph e539ac122f4126f6dd850581c1494948cf620e31
https://github.com/mastra-ai/mastra 7b8943327a87a6407fa86a22747cfc8bdf992baa
https://github.com/microsoft/autogen 027ecf0a379bcc1d09956d46d12d44a3ad9cee14
https://github.com/microsoft/semantic-kernel ca40aa7226531d28a721d0ca0e451d0aaf86dafc
https://github.com/openai/codex a505c71490885a44979df056284badbfdd75b3fb
https://github.com/openai/openai-agents-js 8831eae9d34365f9a397cbd52ae0366f304e1a96
https://github.com/openai/openai-agents-python fbd2dbcaaf74a2c447c6d3fa9d5645d83fd7e292
https://github.com/pydantic/pydantic-ai 5cbacfc8f86d653baa0ca2e31970cbf4f0fcec95
https://github.com/run-llama/llama_index 7169bcd0dca2e16aecc8e0247f34e50079d9c0d5
https://github.com/sst/opencode 631f67a9f330e2e0b1c064db358e67133a053655
https://github.com/stanfordnlp/dspy ecba33763316d2a4c6c756046a1118ecbff033e7
https://github.com/vercel/ai 6c6c2210b9532a4c369615c044a16d595f3db117
```
