import { buildKit } from './zos.mjs?v=20261224l';

export function simulate(compiler, lab, mode, amount, scenario) {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(amount);
  if (!match) throw Error('Enter CHF with up to two decimal places, for example 125.00.');
  const debit = BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0'));
  if (![1, 2, 3].includes(mode)) throw Error('Choose a callable settlement routine.');
  const { object } = buildKit(compiler, 'USER.APSIS', mode);
  if (object.length > 65536) throw Error('Object too large for the browser lab.');
  const address = lab.lab_deck();
  new Uint8Array(lab.memory.buffer, address, object.length).set(object);
  const size = lab.lab_run(object.length, debit, scenario);
  const ptr = lab.lab_report();
  const report = new TextDecoder().decode(new Uint8Array(lab.memory.buffer, ptr, size));
  if (report.startsWith('ERROR ')) throw Error(report.slice(6));
  return report;
}

async function load(url) {
  const res = await fetch(url);
  if (!res.ok) throw Error('Could not load the lab. Please retry.');
  return (await WebAssembly.instantiate(await res.arrayBuffer(), {})).instance.exports;
}

if (typeof document !== 'undefined') {
  const form = document.getElementById('zlab-form');
  const out = document.getElementById('zlab-output');
  const button = form.querySelector('button');
  let engines;
  form.addEventListener('input', () => { out.textContent = ''; });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    out.textContent = 'Compiling and running locally…';
    try {
      engines ??= await Promise.all([load('/assets/apsis.wasm?v=20261224l'), load('/assets/zlab.wasm?v=20261224m')]);
      const { mode, amount, scenario } = form.elements;
      out.textContent = simulate(...engines, Number(mode.value), amount.value.trim(), Number(scenario.value));
    } catch (error) {
      out.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  form.hidden = false;
}
