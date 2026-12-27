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
