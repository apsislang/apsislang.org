// Shared by the feature atlas and the dynamically rendered specification reader.
const diagrams = {
  quartet: {
    title: 'The Apsis Quartet',
    link: 'Language specification',
    doc: 'specification',
    items: [
      {
        title: 'Value exclusivity',
        icon: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M7 10V7a5 5 0 1 1 10 0v3m-5 4v3"/>',
        code: 'let · inout · take',
        text: 'A function can change a value in place only when it has exclusive access.',
      },
      {
        title: 'Units and shapes',
        icon: '<path d="M4 3v17h17M4 20 17 7M13 7h4v4M4 8h3m-3 6h3m3 6v-3m6 3v-3"/>',
        code: 'f64[m/s] · Pose · Tensor',
        text: 'The compiler checks physical units, coordinate frames and tensor dimensions together.',
      },
      {
        title: 'Claim verification',
        icon: '<path d="M12 2 3.5 6v5c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V6L12 2ZM8 12l3 3 5-6"/>',
        code: 'Claim[T] · verify_or',
        text: 'A model or sensor reading must pass a check before it can drive an actuator or update a database.',
      },
      {
        title: 'Linear resources',
        icon: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 20V12m9-5-9 5-9-5m4.5-2.5 9 5"/>',
        code: '~Qubit · ~Budget · ~Tx',
        text: 'A linear resource must be transferred or consumed exactly once. It cannot be copied or silently dropped.',
      },
    ],
  },
  pipeline: {
    title: 'Compiler pipeline',
    link: 'Compiler architecture',
    doc: 'architecture',
    items: [
      { title: 'Parse', code: 'apsis-core', text: 'Read Apsis source, resolve imports and validate literals. Import C declarations without Clang.' },
      { title: 'Verify', code: 'apsis-core · prove', text: 'Check types, ownership and effects. Prove contracts and check memory and execution limits.' },
      { title: 'Optimize', code: 'apsis-ir', text: 'Lower the program to 16-byte ApsisIR instructions, optimize loops and generate derivatives.' },
      { title: 'Emit', code: 'apsis-codegen', text: 'Generate code directly for 26 targets, including CPUs, WebAssembly, GPUs and blockchains, without LLVM.' },
    ],
  },
};

customElements.define('apsis-diagram', class extends HTMLElement {
  connectedCallback() {
    const kind = this.getAttribute('kind');
    const diagram = diagrams[kind];
    if (!diagram) return;
    const tag = kind === 'pipeline' ? 'ol' : 'ul';
    const inReader = this.closest('.specs-prose');
    const link = inReader ? '' : `<a href="/specs/#${diagram.doc}">${diagram.link} →</a>`;
    this.innerHTML = `<figure class="diagram">
      <figcaption><strong>${diagram.title}</strong>${link}</figcaption>
      <${tag} class="diagram-items" role="list">
        ${diagram.items.map(({ title, code, text, icon }, i) => `
          <li>
            <div class="item-heading">
              ${icon ? `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${icon}</svg>` : `<span>0${i+1}</span>`}
              <strong>${title}</strong>
            </div>
            <code>${code}</code>
            <div>${text}</div>
          </li>`).join('')}
      </${tag}>
      ${kind === 'pipeline' ? '<div class="diagram-check"><code>apsis verify-codegen</code> compares the generated code’s results with the Apsis virtual machine.</div>' : ''}
    </figure>`;
  }
});
