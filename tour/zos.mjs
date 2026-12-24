export function buildKit(wasm, prefix, example) {
  if (![0, 1, 2, 3].includes(example)) throw Error('Choose a program.');
  const input = new TextEncoder().encode(prefix);
  if (!input.length || input.length > 39) throw Error('Use a data set prefix of 1–39 characters.');
  const address = wasm.apsis_alloc(input.length);
  if (!address) throw Error('Could not allocate compiler memory.');
  let result;
  try {
    new Uint8Array(wasm.memory.buffer, address, input.length).set(input);
    result = wasm.apsis_zos_kit(address, input.length, example);
  } finally {
    wasm.apsis_free(address, input.length);
  }
  const ptr = Number(result >> 32n);
  const size = Number(result & 0xffffffffn);
  if (!ptr) throw Error('Could not allocate output memory.');
  try {
    const bytes = new Uint8Array(wasm.memory.buffer, ptr, size);
    const kit = JSON.parse(new TextDecoder().decode(bytes));
    if (!kit.ok) throw Error(kit.error);
    const object = Uint8Array.from(kit.hex.match(/../g), b => parseInt(b, 16));
    return { member: kit.member, object, jcl: kit.jcl, copybook: kit.copybook, header: kit.header, dsect: kit.dsect };
  } finally {
    wasm.apsis_free(ptr, size);
  }
}

if (typeof document !== 'undefined') {
  const form = document.getElementById('zos-form');
  const output = document.getElementById('zos-files');
  const button = form.querySelector('button');
  let wasm;
  const urls = [];
  function clear() {
    urls.splice(0).forEach(url => URL.revokeObjectURL(url));
    output.replaceChildren();
  }
  function download(name, data, type) {
    const link = document.createElement('a');
    link.download = name;
    link.textContent = name;
    link.href = URL.createObjectURL(new Blob([data], { type }));
    urls.push(link.href);
    output.append(link);
  }
  form.addEventListener('input', clear);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    clear();
    button.disabled = true;
    output.textContent = 'Compiling locally…';
    try {
      if (!wasm) {
        const response = await fetch('/assets/apsis.wasm?v=20261224l');
        if (!response.ok) throw Error('Could not load the compiler. Please retry.');
        wasm = (await WebAssembly.instantiate(await response.arrayBuffer(), {})).instance.exports;
      }
      const kit = buildKit(wasm, form.elements.prefix.value.trim(), Number(form.elements.example.value));
      output.textContent = kit.object.length / 80 + ' records · Download';
      download(kit.member + '.obj', kit.object, 'application/octet-stream');
      download(kit.member + '.jcl', kit.jcl, 'text/plain');
      if (kit.header) download(kit.member + '.h', kit.header, 'text/plain');
      if (kit.dsect) download(kit.member + '.dsect', kit.dsect, 'text/plain');
      if (kit.copybook) download(kit.member + '.cpy', kit.copybook, 'text/plain');
    } catch (error) {
      output.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  form.hidden = false;
}
