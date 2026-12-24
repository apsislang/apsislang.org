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
