import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildKit } from '../tour/zos.mjs';

const bytes = readFileSync(new URL('../assets/apsis.wasm', import.meta.url));
const { instance: { exports: wasm } } = await WebAssembly.instantiate(bytes, {});

test('z/OS objects match the four CLI builds and the correct binder mode', () => {
  const hashes = [
    'e26ea00cd5b92780bf129da9f4fceb4f341d5d3705c03b318babb1c64d6a4f1b',
    '812dfa73283b689dee5bcaf4b7a6972828d57e23beaa7d92408998c17142f315',
    '2375063f4b9daba9233bd777e9cdd0f3a0ac443cf7a2ee757b25edabdb24cdd5',
    '91ec40374c70164ac692fdfca62a584756a4dc7db35126c135ca4683ae62c346'
  ];
  for (const [mode, hash] of hashes.entries()) {
    const kit = buildKit(wasm, 'USER.APSIS', mode);
    assert.equal(createHash('sha256').update(kit.object).digest('hex'), hash);
    assert.equal(kit.object.length % 80, 0);
    assert.ok(kit.jcl.includes('USER.APSIS.OBJ(' + kit.member + ')'));
    assert.equal(kit.jcl.includes('//RUN '), !mode);
    assert.equal(kit.copybook.includes('APSSETTL-ARG-3'), mode === 1);
    assert.equal(kit.header.includes('int APSXP64('), mode === 2);
    assert.equal(kit.dsect.includes('APSOS64A DSECT'), mode === 3);
    assert.equal(kit.jcl.includes('AMODE=64'), mode >= 2);
    assert.equal(kit.jcl.includes('ENTRY CELQSTRT'), mode === 2);
    assert.ok(kit.jcl.split('\n').every(line => line.length <= 71));
  }
});

test('invalid qualifiers and command text never produce a job', () => {
  for (const input of ['', 'USER..KIT', 'A\n//RUN', '1BANK', 'A'.repeat(40)]) {
    assert.throws(() => buildKit(wasm, input, 0));
  }
  assert.throws(() => buildKit(wasm, 'USER', 4));
});

test('lab job reconstructs the browser batch deck and has no permanent DSN', () => {
  const job = readFileSync(new URL('../assets/zos/APSTEST.jcl', import.meta.url), 'ascii');
  const cards = job.split('//CARDS DD *\n')[1].split('\n/*')[0].split('\n');
  assert.ok(cards.every((line, i) => /^[0-9A-F]+$/.test(line) &&
    line.length === (i % 3 === 2 ? 32 : 64)));
  const deck = Buffer.from(cards.join(''), 'hex');
  assert.deepEqual(deck, Buffer.from(buildKit(wasm, 'USER.APSIS', 0).object));
  const check = deck.reduce((v, b) => (v * 257 + b) % 1000000007, 0);
  assert.ok(job.includes('if sig <> ' + check + ' then exit 12'));
  assert.ok(job.split('\n').every(line => line.length <= 71));
  for (const [,dsn] of job.matchAll(/DSN=([^,]+)/g)) assert.ok(dsn.startsWith('&&'));
  assert.ok(buildKit(wasm, 'USER.APSIS', 2).header.split('\n').every(l => l.length <= 72));
});
