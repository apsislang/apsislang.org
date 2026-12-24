import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { customize } from '../tour/story.mjs';

const image = readFileSync(new URL('../assets/tinystories-rv64.bin', import.meta.url));
test('RV64 firmware matches the Python packer and CLI', () => {
  const hash = data => createHash('sha256').update(data).digest('hex');
  assert.equal(hash(customize(image, 'A small robot', 40)), 'b3c14eebccbca15edd02384dc5098c5427a9e1cc690dfd4d8465f3184e83dd09');
  assert.equal(hash(image), 'dc0c3b2318a9bc255685be95febdeb6bdb019645a95c1c9434d53a9d4d565b14');
  assert.equal(hash(customize(image, '', 48)), hash(image));
  assert.ok(image.includes('MIT License'));
  const integrity = createHash('sha256').update(image).digest('base64');
  assert.ok(readFileSync(new URL('../tour/story.mjs', import.meta.url),'utf8').includes('sha256-' + integrity));
});
test('Reject damaged images and invalid generation requests', () => {
  assert.throws(() => customize(image.subarray(0, 100), '', 1));
  for (const steps of [NaN, 0, 3.5, 512]) assert.throws(() => customize(image, 'hello', steps));
  for (const prompt of ['\n', 'é'.repeat(257)]) assert.throws(() => customize(image, prompt, 1));
});
