// Fixed layout from firmware/tinystories/pack.py and the qemu-virt code region.
const table = (1 << 20) + 1056512;
const control = table + 512 * 8;
const start = control + 4;

export function customize(image, prompt, steps) {
  if (image.length !== 2111275) throw Error('Unexpected image size. Reload the page and retry.');
  const encoder = new TextEncoder();
  if (encoder.encode(prompt).length > 512 || /[\p{C}\p{Zl}\p{Zp}]/u.test(prompt)) {
    throw Error('Use printable text up to 512 UTF-8 bytes.');
  }
  const pieces = [];
  const vocab = new Map();
  for (let id = 259; id < 512; id++) {
    const off = table + id * 8;
    pieces[id] = String.fromCharCode(...image.subarray(off + 1, off + 1 + image[off]));
    vocab.set(pieces[id], id);
  }
  const ids = [];
  for (const ch of prompt ? ' ' + prompt : '') {
    const bytes = encoder.encode(ch);
    const id = vocab.get(String.fromCharCode(...bytes));
    if (id !== undefined) ids.push(id);
    else for (const b of bytes) ids.push(b + 3);
  }
  // In tok512, smaller merge IDs have higher priority. Break ties left to right.
  for (;;) {
    let best = 512, at = -1;
    for (let i = 0; i + 1 < ids.length; i++) {
      if (ids[i] < 259 || ids[i + 1] < 259) continue;
      const merged = vocab.get(pieces[ids[i]] + pieces[ids[i + 1]]);
      if (merged < best) { best = merged; at = i; }
    }
    if (at < 0) break;
    ids.splice(at, 2, best);
  }
  if (!Number.isInteger(steps) || steps < 1 || ids.length + steps > 512) {
    throw Error('Allow at least one new token and at most 512 tokens including the prompt.');
  }
  const out = new Uint8Array(image);
  const view = new DataView(out.buffer);
  view.setUint16(control, ids.length, true);
  view.setUint16(control + 2, steps, true);
  out.fill(0, start, start + 1024);
  ids.forEach((v, i) => view.setUint16(start + 2 * i, v, true));
  return out;
}

if (typeof document !== 'undefined') {
  const form = document.getElementById('story-form');
  const status = document.getElementById('story-status');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'Loading firmware…';
    try {
      const file = 'tinystories-rv64.bin';
      const response = await fetch('/assets/' + file, {
        integrity: 'sha256-3Aw7IxipvCVWhb6V/r3ra9sBlkWpXByUNNU6nU1WWxQ='
      });
      if (!response.ok) throw Error('Could not load the firmware. Try again.');
      const data = customize(new Uint8Array(await response.arrayBuffer()),
        form.elements.prompt.value, form.elements.steps.valueAsNumber);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
      a.download = file;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      status.textContent = 'Image ready. Run the command below in your download folder.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  form.hidden = false;
}
