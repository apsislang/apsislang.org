import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { simulate } from '../tour/zlab.mjs';

async function engine(name) {
  const bytes = readFileSync(new URL('../assets/' + name + '.wasm', import.meta.url));
  return (await WebAssembly.instantiate(bytes, {})).instance.exports;
}
const compiler = await engine('apsis');
const lab = await engine('zlab');
const run = (...args) => simulate(compiler, lab, ...args);

for (const [mode, member] of [[1, 'APSSETTL'], [2, 'APSXP64'], [3, 'APSOS64']]) {
  test(member + ' compiles, binds and executes in WebAssembly', () => {
    const report = run(mode, '125.00', 0);
    assert.ok(report.startsWith(member + ' AMODE'));
    assert.match(report, /SYNCPOINT COMMIT\nSTATUS=0000 CLOSING=37450 VSAM=37450 DB2=37450 POSTINGS=1/);
    assert.match(run(mode, '0.01', 1), /CLOSING=49949 VSAM=50000 DB2=50000 POSTINGS=0/);
    assert.match(run(mode, '125.5', 0), /CLOSING=37400/);
  });
}
test('transactions roll back and start with independent state', () => {
  for (const [scenario, code, mirror, rows] of [[2,24,50000,1],[3,4,49999,0],[4,8,50000,0],[5,32,50000,0]]) {
    const trace = run(2, '125', scenario);
    assert.ok(trace.includes('ROLLBACK\nSTATUS=' + String(code).padStart(4,'0') +
      ' CLOSING=0 VSAM=50000 DB2=' + mirror + ' POSTINGS=' + rows));
  }
  assert.match(run(3, '499.51', 0), /STATUS=0028/);
  assert.match(run(3, '499.50', 0), /STATUS=0000 CLOSING=0 /);
});
test('rejects invalid input without rounding or writing past the deck', () => {
  for (const s of ['', '-1', '1e3', '1.001', '1000000000']) assert.throws(() => run(1, s, 0), /CHF/);
  assert.throws(() => run(0, '1', 0), /callable/);
  assert.throws(() => run(1, '1', 9), /unknown scenario/);
  const len = lab.lab_run(65537, 1n, 0);
  assert.equal(new TextDecoder().decode(new Uint8Array(lab.memory.buffer, lab.lab_report(), len)), 'ERROR deck too large');
});
