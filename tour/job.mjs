// The compiled runner owns the entire job and its temporary catalog.
export function runPayment(wasm, rappen, scenario) {
  if (!Number.isInteger(rappen) || rappen < 0 || rappen > 49950 ||
      ![0, 1, 2].includes(scenario)) throw Error('Enter CHF 0.00 to 499.50.');
  const result = wasm.apsis_payment_job(rappen, scenario);
  const ptr = Number(result >> 32n);
  const size = Number(result & 0xffffffffn);
  try {
    const bytes = new Uint8Array(wasm.memory.buffer, ptr, size);
    const job = JSON.parse(new TextDecoder().decode(bytes));
    if (!job.ok) throw Error(job.error);
    return job;
  } finally {
    wasm.apsis_free(ptr, size);
  }
}

if (typeof document !== 'undefined') {
  const form = document.getElementById('job-form');
  const output = document.getElementById('job-output');
  const button = form.querySelector('button');
  let wasm;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const debit = Math.round(form.elements.debit.valueAsNumber * 100);
    const scenario = Number(form.elements.scenario.value);
    button.disabled = true;
    output.hidden = false;
    output.textContent = 'Running the payment job…';
    try {
      if (!wasm) {
        const response = await fetch('/assets/apsis.wasm?v=20261224j');
        if (!response.ok) throw Error('Could not load the compiler. Please retry.');
        wasm = (await WebAssembly.instantiate(await response.arrayBuffer(), {})).instance.exports;
      }
      const job = runPayment(wasm, debit, scenario);
      const note = {
        0: 'Payment and account audit completed.',
        8: 'Module unavailable. The account is unchanged.',
        12: 'Duplicate posting. The second debit was rolled back.'
      }[job.rc] || 'The job ended with an unexpected return code.';
      output.textContent = [
        note,
        'Balance CHF ' + (job.balance / 100).toFixed(2) + ' · Postings ' + job.postings,
        '', job.log, '', 'Account record (hex)', job.record.match(/../g).join(' ')
      ].join('\n');
    } catch (error) {
      output.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  form.hidden = false;
}
