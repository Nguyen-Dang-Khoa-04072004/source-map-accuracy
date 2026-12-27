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
