// Exercise the deployed playground code and compiler without a browser or network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const asset = path => readFileSync(new URL('../' + path, import.meta.url));
const reference = JSON.parse(asset('docs/std-reference.json'));
const { instance } = await WebAssembly.instantiate(asset('assets/apsis.wasm'), {});
const context = createContext({
  TextDecoder, TextEncoder, exports: instance.exports,
  document: { addEventListener() {} }
});
runInContext(asset('playground/playground.js').toString(), context);
const suites = runInContext(
  'wasmExports = exports; readPackedJson(wasmExports.apsis_std_test_sources())',
  context
);

test('the playground and reference list the same library modules', () => {
  assert.deepEqual(Object.keys(suites).sort(), reference.modules.map(m => m.name).sort());
});

for (const mod of reference.modules) {
  test(mod.name, () => {
    context.source = suites[mod.name];
    const result = runInContext('runWasm(source, true)', context);
    assert.ok(result.ok, JSON.stringify(result));
    const passed = new Set(result.tests.filter(t => t.ok).map(t => t.name));
    for (const fn of mod.functions) {
      assert.ok(passed.has('test_' + fn.name), 'Missing test for ' + fn.name);
    }
  });
}

for (const [preset, expected] of [['boot', '102102'], ['cobol', '37450'], ['monthly', '12350']]) {
  test(preset + ' runs and builds a QEMU virt image', () => {
    context.source = runInContext('PRESETS.' + preset + '.code', context);
    assert.equal(runInContext('runWasm(source)', context).result, expected);
    assert.equal(runInContext('runWasm(source, true)', context).passed, 2);
    const image = runInContext('invokeCompiler(source, wasmExports.apsis_qemu_virt)', context);
    assert.ok(image.ok, image.error);
    assert.match(image.hex, /^f32240f1[0-9a-f]+$/);
    assert.equal(image.hex.length % 8, 0);
  });
}

test('firmware rejects a main function with parameters', () => {
  context.source = 'fn main(x: i64) -> i64 { return x }';
  const image = runInContext('invokeCompiler(source, wasmExports.apsis_qemu_virt)', context);
  assert.equal(image.ok, false);
  assert.match(image.error, /parameterless/);
  assert.equal(image.hex, undefined);
});
