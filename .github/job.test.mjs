import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runPayment } from '../tour/job.mjs';

const bytes = readFileSync(new URL('../assets/apsis.wasm', import.meta.url));
const { instance: { exports: wasm } } = await WebAssembly.instantiate(bytes, {});

test('COBOL payment reconciles the packed record and SQL posting', () => {
  const result = runPayment(wasm, 12500, 0);
  assert.equal(result.rc, 0);
  assert.equal(result.balance, 37450);
  assert.equal(result.postings, 1);
  assert.equal(result.record, '303030343200000037450c');
  assert.match(result.log, /AUDIT PGM=CHECKBAL RC=0000/);
});

test('A missing program skips the audit and preserves the opening balance', () => {
  const result = runPayment(wasm, 12500, 1);
  assert.equal(result.rc, 8);
  assert.match(result.log, /AUDIT SKIPPED/);
  assert.equal(result.balance, 50000);
  assert.equal(result.postings, 0);
});

test('Duplicate posting rolls back only the second payment', () => {
  const result = runPayment(wasm, 120, 2);
  assert.equal(result.rc, 12);
  assert.equal(result.balance, 49830);
  assert.equal(result.postings, 1);
  assert.match(result.log, /REPEAT PGM=PAYMENT RC=0012/);
});

test('The job starts fresh each time, including at the debit limits', () => {
  for (const [debit, balance] of [[49950, 0], [0, 50000], [1, 49949]]) {
    assert.equal(runPayment(wasm, debit, 0).balance, balance);
  }
  for (const invalid of [-1, 49951, 0.5, NaN]) assert.throws(() => runPayment(wasm, invalid, 0));
});
