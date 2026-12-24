import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildKit } from '../tour/zos.mjs';

const bytes = readFileSync(new URL('../assets/apsis.wasm', import.meta.url));
const { instance: { exports: wasm } } = await WebAssembly.instantiate(bytes, {});

test('z/OS objects match the two CLI builds and the correct binder mode', () => {
  const hashes = [
    'e26ea00cd5b92780bf129da9f4fceb4f341d5d3705c03b318babb1c64d6a4f1b',
    '812dfa73283b689dee5bcaf4b7a6972828d57e23beaa7d92408998c17142f315'
  ];
  for (const [mode, hash] of hashes.entries()) {
    const kit = buildKit(wasm, 'USER.APSIS', mode);
    assert.equal(createHash('sha256').update(kit.object).digest('hex'), hash);
    assert.equal(kit.object.length % 80, 0);
    assert.ok(kit.jcl.includes('USER.APSIS.OBJ(' + kit.member + ')'));
    assert.equal(kit.jcl.includes('//RUN '), !mode);
    assert.equal(kit.copybook.includes('APSSETTL-ARG-3'), Boolean(mode));
    assert.ok(kit.jcl.split('\n').every(line => line.length <= 71));
  }
});

test('invalid qualifiers and command text never produce a job', () => {
  for (const input of ['', 'USER..KIT', 'A\n//RUN', '1BANK', 'A'.repeat(40)]) {
    assert.throws(() => buildKit(wasm, input, 0));
  }
  assert.throws(() => buildKit(wasm, 'USER', 2));
});
