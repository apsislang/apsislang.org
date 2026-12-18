// Apsis Developer Reference Portal — Powered by live `apsis doc --std-json` output

const BUILTIN_TYPES = [
  { name: 'i8 / i16 / i32 / i64', kind: 'primitive', desc: 'Signed two\'s-complement integers. Supports physical unit suffixes (e.g. 100_m) and refinement subtypes (i64 in 0..=100).' },
  { name: 'u1..u64', kind: 'primitive', desc: 'Unsigned bit-exact integers, including sub-byte widths (u1, u2, u13) inside @layout(bits: N) MMIO registers.' },
  { name: 'f32 / f64', kind: 'primitive', desc: 'Hardware IEEE-754 floating-point scalars with NaN-safe comparisons and reverse-mode autodiff (grad_*, grad2_*).' },
  { name: 'bool / str / (T1, T2)', kind: 'primitive', desc: 'Booleans, UTF-8 string literals (len, str_len, str_byte_at, println), and zero-cost SROA tuples with destructuring.' },
  { name: 'Result[T, E] / Option[T]', kind: 'adt', desc: 'Zero-heap tagged error & optional values with postfix `?` propagation and exhaustive `match` checks (E0310).' },
  { name: 'Claim[T]', kind: 'epistemic', desc: 'Probabilistic / AI inference result. Cannot enter !Actuator, !DB, !Net, or !MMIO without `.verify_or(pred, fallback)` (E0402).' },
  { name: 'Untrusted[T]', kind: 'security', desc: 'Tainted external input. Propagates taint and must be explicitly sanitized before trusted sinks (E0403).' },
  { name: 'Secret[T]', kind: 'security', desc: 'Constant-time secret wrapper. Statically forbids secret-dependent branches, memory indexing, `/` `%`, and `!IO` leaks without `.declassify()` (E0406).' },
  { name: '~Arena / ~Budget / ~Qubit / ~Tx / ~Task / ~Chan', kind: 'linear', desc: 'Substructural linear resources: cannot be duplicated or silently dropped—must be consumed via `take` along every control-flow path (E0401).' },
  { name: 'Pose[A -> B, unit] / Point3 / Vec3 / Tensor[Shape]', kind: 'physics', desc: 'Compile-time groupoid 3D coordinate transforms (Pose[Body->World] * Pose[Cam->Body]) and statically shape-checked tensors.' }
];

const BUILTIN_ATTRS = [
  { name: '@layout(bits: N, endian: Little, align: A)', desc: 'Packs struct fields into bit-exact hardware MMIO registers with zero overlap and zero heap.' },
  { name: '@envelope(wcet, max_heap, max_stack, watts, max_temp)', desc: 'Static call-graph resource & physical bounds enforcement (E0414).' },
  { name: '@profile(freestanding | do178c_a | nasa_class_a | ecss_cat_b | iso26262_d | iec62304_c | iec61508_sil4)', desc: 'Mission-critical certification profiles enforcing zero-heap, acyclic calls, and determinism (E0420/E0421).' },
  { name: '@depends(p1, p2, ...)', desc: 'AdaCore SPARK-inspired information-flow contract proving the return value depends only on declared parameters (E0510).' },
  { name: '@shader(workgroup: 64)', desc: 'Marks a function as a GPU compute kernel for PTX 8.0, Metal, Vulkan SPIR-V 1.3, and WebGPU WGSL emission.' },
  { name: '@soa / @shard(tp: N, dp: M)', desc: 'Structure-of-Arrays SIMD-lane layout validation (E0423) and SPMD tensor mesh divisibility checks (E0424).' },
  { name: '@enclave / @rewrite / @crystallize / @test', desc: 'TEE enclave isolation (E0422), SMT-verified algebraic rewrite rules (E0502), conformal surrogate synthesis, and unit tests.' }
];

const ERROR_CODES = [
  { code: 'E0101', cat: 'Physics', summary: 'Incompatible SI dimensional units (e.g. adding meters to seconds).' },
  { code: 'E0203', cat: 'Geometry', summary: '3D coordinate frame mismatch in Pose[A -> B] composition or Point3 transform.' },
  { code: 'E0207', cat: 'Types', summary: 'Nominal `distinct` type mismatch (prevents mixing incompatible IDs/currencies).' },
  { code: 'E0208', cat: 'Types', summary: 'Invalid `?` propagation outside a `Result`/`Option`-returning function.' },
  { code: 'E0310', cat: 'Control Flow', summary: 'Non-exhaustive `match` on enum, `Result`, or `Option`.' },
  { code: 'E0311', cat: 'Control Flow', summary: '`break` or `continue` used outside an enclosing loop.' },
  { code: 'E0312', cat: 'Calls', summary: 'Unknown or duplicate named argument at call site.' },
  { code: 'E0313', cat: 'Calls', summary: 'Missing required parameter (no default value provided).' },
  { code: 'E0314', cat: 'Comptime', summary: '`const fn` must be pure and cannot declare side effects (`with !...`).' },
  { code: 'E0401', cat: 'Linearity', summary: 'Linear resource (`~Arena`, `~Budget`, `~Qubit`, `~Tx`) leaked, copied, or inconsistently consumed across branches.' },
  { code: 'E0402', cat: 'Epistemic', summary: 'Unverified `Claim[T]` passed to effectful capability without `.verify_or(...)`.' },
  { code: 'E0403', cat: 'Security', summary: 'Unsanitized `Untrusted[T]` taint passed to a trusted sink or `@enclave` boundary.' },
  { code: 'E0406', cat: 'Crypto', summary: 'Constant-time violation: branching on, indexing with, or leaking `Secret[T]` to `!IO` without `.declassify()`.' },
  { code: 'E0414', cat: 'Envelopes', summary: 'Static `@envelope(...)` / `@rate(hz)` / stack or power budget exceeded.' },
  { code: 'E0420–E0424', cat: 'Profiles', summary: 'Certification profile (`@profile`), `@enclave`, `@soa`, or `@shard` constraint violation.' },
  { code: 'E0501', cat: 'SMT', summary: 'Function `ensures` postcondition disproved by `apsis-smt` (with counterexample).' },
  { code: 'E0502', cat: 'SMT', summary: '`@rewrite` algebraic rule equivalence disproved.' },
  { code: 'E0503 / E0504', cat: 'SMT', summary: 'Refinement subtype (`T in lo..=hi`) or `type ... invariant` violation.' },
  { code: 'E0505 / E0506', cat: 'SMT', summary: 'Ghost isolation violation (`E0505`) or `while ... invariant` violation (`E0506`).' },
  { code: 'E0507', cat: 'SMT', summary: 'Inter-procedural call-site `requires` precondition statically violated.' },
  { code: 'E0508', cat: 'SMT', summary: 'Static array bounds violation (index provably outside `0..len`).' },
  { code: 'E0509', cat: 'SPARK AoRTE', summary: 'Guaranteed integer division or modulo by zero (divisor interval `[0, 0]`).' },
  { code: 'E0510', cat: 'SPARK Flow', summary: '`@depends(...)` information-flow violation: return value depends on an undeclared parameter.' },
  { code: 'E0601', cat: 'Traits', summary: 'Missing or incompatible method in `impl Trait for Type`.' },
  { code: 'E0610 / E0611', cat: 'Literals', summary: 'Compile-time invalid `regex"..."` or chemical `smiles"..."` literal.' }
];

const CLI_COMMANDS = [
  { cmd: 'apsis check <path> [--lock]', desc: 'Parse, type-check, unit/frame-check, effect-check, and SMT-verify files (~29 ms for all 48 examples).' },
  { cmd: 'apsis test <path>', desc: 'Verify and execute all `@test` functions in a file or directory.' },
  { cmd: 'apsis run <file> [--native | --target all | --target <isa>]', desc: 'Run on the Apsis VM, natively on the host CPU (`--native`), or verify bit-exact agreement across all 5 ISAs (`--target all`).' },
  { cmd: 'apsis build <file> --target <t> -o <out> [--cert] [--emit-header]', desc: 'Cross-compile to any of the 16 targets with zero LLVM/linker, optional Proof-Carrying Binary cert, and C11/Swift/JNI FFI headers.' },
  { cmd: 'apsis doc <file.apsis> [-o out.md] | apsis doc --std-json [-o out.json]', desc: 'Generate proof-aware Markdown docs for a module or the live JSON reference index for all 28 `std.*` modules.' },
  { cmd: 'apsis fmt <path> [--check]', desc: 'Format Apsis source files deterministically.' },
  { cmd: 'apsis lsp', desc: 'Launch the built-in JSON-RPC 2.0 Language Server (diagnostics, hover, go-to-def, symbols, completions, formatting).' },
  { cmd: 'apsis ir <file>', desc: 'Dump optimized `ApsisIR` (after CTFE, leaf inlining, strength reduction, LICM, CSE, DSE, and jump-threading).' },
  { cmd: 'apsis lift <file.c> [--verify]', desc: 'Lift pure C11 functions into `.apsis` without Clang and prove equivalence against the VM.' },
  { cmd: 'apsis repair <file.apsis> [--apply]', desc: 'Counterexample-guided automatic contract repair for failing `requires`/`ensures`.' },
  { cmd: 'apsis snap / diff / audit / repl', desc: 'Merkle-tree AST proof snapshots, semantic diffs, JSON compliance audits, and interactive REPL.' }
];

const TARGETS = [
  { name: 'macos-arm64', kind: 'Native CPU', container: 'Ad-hoc signed Mach-O', notes: 'Linear-scan regalloc (`x19..=x26`), FP64, `_write` stdout, native host execution.' },
  { name: 'ios-arm64', kind: 'Mobile CPU', container: 'Mach-O (PLATFORM_IOS)', notes: 'Apple iOS 17+ Mach-O + Swift/UIKit `--emit-header`.' },
  { name: 'linux-arm64', kind: 'Native CPU', container: 'ELF64 (EM_AARCH64)', notes: 'Zero-libc Linux syscalls (`SYS_write`/`SYS_exit`).' },
  { name: 'android-arm64', kind: 'Mobile CPU', container: 'ELF64 (EM_AARCH64)', notes: 'Zero-libc Android AArch64 + NDK/JNI `--emit-header`.' },
  { name: 'freestanding-arm64', kind: 'Bare Metal', container: 'Raw ARMv8-A binary', notes: 'Reset stub (`bl main; wfi`), verified in built-in AArch64 emulator.' },
  { name: 'linux-x86_64', kind: 'Native CPU', container: 'ELF64 (EM_X86_64)', notes: 'Int + SSE2 FP64 + Linux syscalls, verified in built-in x86_64 emulator.' },
  { name: 'windows-x86_64', kind: 'Native CPU', container: 'PE32+ (.exe)', notes: 'Zero-linker Windows `.exe`, verified in built-in PE32+ emulator.' },
  { name: 'linux-riscv64', kind: 'Native CPU', container: 'ELF64 (EM_RISCV)', notes: 'RV64IMFD Linux ELF64 (`ecall`), verified in built-in RV64 emulator.' },
  { name: 'freestanding-riscv64', kind: 'Bare Metal', container: 'Raw RV64IMFD binary', notes: 'Bare-metal RISC-V + hardware FP64, verified in built-in RV64 emulator.' },
  { name: 'wasm32', kind: 'Web', container: 'Wasm32 binary', notes: 'Direct binary Wasm32 emitter + `apsis-wasm` browser compiler bridge.' },
  { name: 'wasip1', kind: 'WASI', container: 'WASI Preview 1 (.wasm)', notes: 'Standalone `wasm32-wasip1` binary importing `wasi_snapshot_preview1::{fd_write, proc_exit}` with `_start` + stdout (`wasmtime`/`wasmer`).' },
  { name: 'ptx', kind: 'GPU Compute', container: 'NVIDIA PTX 8.0', notes: 'Multi-block CFG kernels (`sm_90`), zero NVCC.' },
  { name: 'metal', kind: 'GPU Compute', container: 'Apple Metal MSL', notes: 'Structured compute shaders, validated with `xcrun metal`.' },
  { name: 'spirv', kind: 'GPU Compute', container: 'Vulkan 1.3 SPIR-V', notes: 'Binary `GLCompute` shaders, validated with `spirv-val`.' },
  { name: 'wgsl', kind: 'GPU Compute', container: 'WebGPU WGSL 1.0', notes: '`@compute @workgroup_size(64)` shaders for browsers & wgpu.' },
  { name: 'qasm3', kind: 'Quantum QPU', container: 'OpenQASM 3.0', notes: 'Linear `~Qubit` circuits, `with_ancilla`, recursive subcircuits, and synthesized `adjoint_*`.' },
  { name: 'qir', kind: 'Quantum QPU', container: 'QIR 1.0 Base Profile (.ll)', notes: 'Direct QIR 1.0 LLVM IR emitter (`__quantum__qis__*`, `entry_point`, zero LLVM dependency).' },
  { name: 'r1cs', kind: 'Zero-Knowledge', container: 'BN254 R1CS', notes: 'Groth16/Plonk-ready arithmetic circuits with built-in witness verifier.' }
];

const CRATES = [
  { name: 'crates/apsis-core', role: 'Frontend, Type System & Formal Verification', modules: 'lexer, parser, ast, checker, smt (AoRTE / @depends / interval prover), mono, loader (28 std.* modules), literals, fmt, docgen, semdiff, repair, c_import, c_lift, lockfile' },
  { name: 'crates/apsis-ir', role: '16-Byte SoA IR, Optimizer, Autodiff & VM', modules: 'ir, opt (CTFE, inlining, strength reduction, LICM, CSE, DSE, jump-threading), autodiff (1st/2nd-order), crystallize, quantum, vm (hash-chained replay)' },
  { name: 'crates/apsis-codegen', role: 'Zero-LLVM Multi-Target Codegen & Emulators', modules: 'regalloc (linear-scan), arm64, arm64_emu, macho, x86_64, x86_64_emu, elf, riscv64, rv64_emu, wasm, gpu (PTX/Metal/SPIR-V/WGSL), qasm, r1cs, concurrency' },
  { name: 'crates/apsis-cli', role: 'Sovereign Toolchain Driver & LSP', modules: 'main (check/test/run/build/doc/fmt/lift/repair/snap/audit), lsp (JSON-RPC 2.0), repl, playground' },
  { name: 'crates/apsis-wasm', role: 'Zero-Dependency WebAssembly Compiler Bridge', modules: 'lib (`apsis_alloc`, `apsis_free`, `apsis_check_and_run` C-ABI JSON bridge for browsers)' }
];

let REF_DATA = null;
let ACTIVE_VIEW = 'overview';

function esc(s) {
  return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function formatInlineCode(s) {
  return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
}

function highlightSig(sig) {
  return esc(sig)
    .replace(/\b(const|ghost|fn|inout|take|mut|with)\b/g, '<span class="kw">$1</span>')
    .replace(/\b(i64|i32|u64|u32|u16|u8|u1|f64|f32|bool|str|Vec4)\b/g, '<span class="ty">$1</span>')
    .replace(/(![A-Z][a-zA-Z0-9_]*)/g, '<span class="ef">$1</span>');
}

function renderSidebar() {
  const host = document.getElementById('ref-std-nav');
  if (!REF_DATA) return;
  const byCat = new Map();
  for (const m of REF_DATA.modules) {
    if (!byCat.has(m.category)) byCat.set(m.category, []);
    byCat.get(m.category).push(m);
  }
  let html = '';
  for (const [cat, mods] of byCat) {
    html += `<div class="ref-nav-group"><div class="ref-nav-title">${esc(cat)}</div><ul class="ref-nav-list">`;
    for (const m of mods) {
      const count = m.functions.length + m.types.length + m.consts.length + m.units.length + m.spaces.length;
      const active = ACTIVE_VIEW === m.name ? ' is-active' : '';
      html += `<li><button type="button" class="ref-nav-btn${active}" data-view="${esc(m.name)}"><span>${esc(m.name)}</span><span class="ref-count">${count}</span></button></li>`;
    }
    html += '</ul></div>';
  }
  host.innerHTML = html;
  bindNavButtons();
}

function setActiveButton(view) {
  document.querySelectorAll('.ref-nav-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === view);
  });
}

function renderOverview() {
  const s = REF_DATA.stats;
  const cards = REF_DATA.modules
    .map(
      (m) => `
      <button type="button" class="ref-mod-card" data-jump="${esc(m.name)}">
        <strong>${esc(m.name)}</strong>
        <p>${esc(m.summary)}</p>
        <span class="ref-pill">${m.functions.length} fns</span>
        ${m.consts.length ? `<span class="ref-pill">${m.consts.length} consts</span>` : ''}
        ${m.units.length ? `<span class="ref-pill">${m.units.length} units</span>` : ''}
        ${m.types.length ? `<span class="ref-pill">${m.types.length} types</span>` : ''}
      </button>`
    )
    .join('');

  return `
    <div class="ref-card">
      <p class="eyebrow"><span class="pulse-dot" aria-hidden="true"></span> COMPILER-GENERATED REFERENCE &middot; LIVE FROM APSIS-CORE</p>
      <h1>Apsis Developer Reference</h1>
      <p class="ref-lead">
        Complete API documentation for all <strong>${s.modules} embedded <code>std.*</code> modules</strong>, built-in types, SPARK AoRTE &amp; SMT diagnostic codes, CLI commands, 16 compilation targets, and compiler crates. Looking for a guided walkthrough first? Start with the <a href="/tour/">Tour of Apsis</a> or try the <a href="/playground/">Web Playground</a>.
      </p>
      <div class="ref-stats">
        <div class="ref-stat"><div class="ref-stat-num">${s.modules}</div><div class="ref-stat-lbl">std.* Modules</div></div>
        <div class="ref-stat"><div class="ref-stat-num">${s.functions}</div><div class="ref-stat-lbl">Stdlib Functions</div></div>
        <div class="ref-stat"><div class="ref-stat-num">${s.consts + s.units}</div><div class="ref-stat-lbl">Consts &amp; SI Units</div></div>
        <div class="ref-stat"><div class="ref-stat-num">16</div><div class="ref-stat-lbl">Compile Targets</div></div>
      </div>
    </div>

    <div class="ref-card">
      <h2>Standard Library Modules (A–Z by Domain)</h2>
      <p class="ref-lead">Press <code>/</code> anywhere to fuzzy-search every function signature, type, unit, and error code.</p>
      <div class="ref-grid-cards">${cards}</div>
    </div>`;
}

function renderModule(mod) {
  let body = `
    <div class="ref-card">
      <p class="eyebrow">${esc(mod.category)}</p>
      <h1><code>${esc(mod.name)}</code></h1>
      <p class="ref-lead">${esc(mod.summary)}</p>
      <div class="ref-import-bar">
        <span>import ${esc(mod.name)}</span>
        <button type="button" class="copy-btn" data-copy="import ${esc(mod.name)}">Copy</button>
      </div>`;

  if (mod.units.length) {
    body += `<h3>SI Dimensional Units (${mod.units.length})</h3><div>${mod.units.map((u) => `<span class="ref-pill">unit ${esc(u)}</span>`).join('')}</div>`;
  }
  if (mod.spaces.length) {
    body += `<h3>Coordinate Spaces (${mod.spaces.length})</h3><div>${mod.spaces.map((sp) => `<span class="ref-pill ok">space ${esc(sp)}</span>`).join('')}</div>`;
  }
  if (mod.types.length) {
    body += `<h3>Types &amp; Enums (${mod.types.length})</h3>`;
    for (const t of mod.types) {
      body += `<div class="ref-item"><div class="ref-sig"><span class="kw">${esc(t.kind)}</span> <span class="fn">${esc(t.name)}</span> = ${esc(t.detail)}</div></div>`;
    }
  }
  if (mod.consts.length) {
    body += `<h3>Constants (${mod.consts.length})</h3>`;
    for (const c of mod.consts) {
      body += `<div class="ref-item"><div class="ref-sig"><span class="kw">const</span> <span class="fn">${esc(c.name)}</span>: <span class="ty">${esc(c.ty)}</span> = ${esc(c.value)}</div></div>`;
    }
  }
  if (mod.functions.length) {
    body += `<h3>Functions (${mod.functions.length})</h3>`;
    for (const f of mod.functions) {
      const badges = [
        ...f.attrs.map((a) => `<span class="ref-pill">${esc(a)}</span>`),
        ...f.requires.map((r) => `<span class="ref-pill ok">requires ${esc(r)}</span>`),
        ...f.ensures.map((e) => `<span class="ref-pill ok">ensures ${esc(e)}</span>`)
      ].join('');
      const docHtml = f.doc ? `<div class="ref-doc">${formatInlineCode(f.doc)}</div>` : '';
      body += `<div class="ref-item"><div class="ref-sig">${highlightSig(f.sig)}</div>${docHtml}${badges ? `<div class="ref-meta">${badges}</div>` : ''}</div>`;
    }
  }
  body += '</div>';
  return body;
}

function renderBuiltins() {
  return `
    <div class="ref-card">
      <h1>Built-in Types, Linear Resources &amp; Attributes</h1>
      <p class="ref-lead">Core language primitives enforced natively by <code>apsis-core</code> with zero external runtime.</p>
      <h3>Built-in Types</h3>
      ${BUILTIN_TYPES.map((t) => `<div class="ref-item"><div class="ref-sig"><span class="fn">${esc(t.name)}</span> <span class="ref-pill">${esc(t.kind)}</span></div><div class="ref-meta">${esc(t.desc)}</div></div>`).join('')}
      <h3>Compiler Attributes</h3>
      ${BUILTIN_ATTRS.map((a) => `<div class="ref-item"><div class="ref-sig"><span class="kw">${esc(a.name)}</span></div><div class="ref-meta">${esc(a.desc)}</div></div>`).join('')}
    </div>`;
}

function renderErrors() {
  return `
    <div class="ref-card">
      <h1>Compiler Diagnostic &amp; Error Codes</h1>
      <p class="ref-lead">Static compile-time guarantees enforced by the type checker, linearity checker, Tier-1 physics/geometry solver, and <code>apsis-smt</code>.</p>
      <table class="ref-table">
        <thead><tr><th>Code</th><th>Category</th><th>Meaning</th></tr></thead>
        <tbody>
          ${ERROR_CODES.map((e) => `<tr><td><span class="ref-pill err">${esc(e.code)}</span></td><td>${esc(e.cat)}</td><td>${esc(e.summary)}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderCli() {
  return `
    <div class="ref-card">
      <h1>CLI Toolchain &amp; 18 Compilation Targets</h1>
      <p class="ref-lead">Single zero-dependency binary: <code>cargo run -p apsis-cli -- &lt;command&gt;</code>.</p>
      <h3>CLI Commands</h3>
      ${CLI_COMMANDS.map((c) => `<div class="ref-item"><div class="ref-sig"><span class="fn">${esc(c.cmd)}</span></div><div class="ref-meta">${esc(c.desc)}</div></div>`).join('')}
      <h3>18 Compilation Targets (Zero-LLVM)</h3>
      <table class="ref-table">
        <thead><tr><th>Target</th><th>Class</th><th>Container</th><th>Capabilities</th></tr></thead>
        <tbody>
          ${TARGETS.map((t) => `<tr><td><code>${esc(t.name)}</code></td><td>${esc(t.kind)}</td><td>${esc(t.container)}</td><td>${esc(t.notes)}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderCrates() {
  return `
    <div class="ref-card">
      <h1>Compiler Workspace Crates</h1>
      <p class="ref-lead">100% pure Rust (<code>std</code>-only, zero external crates in <code>Cargo.lock</code>).</p>
      ${CRATES.map((c) => `<div class="ref-item"><div class="ref-sig"><span class="fn">${esc(c.name)}</span> &mdash; ${esc(c.role)}</div><div class="ref-meta"><strong>Modules:</strong> <code>${esc(c.modules)}</code></div></div>`).join('')}
    </div>`;
}

function renderSearchResults(q) {
  const needle = q.trim().toLowerCase();
  const hits = [];

  for (const m of REF_DATA.modules) {
    if (m.name.toLowerCase().includes(needle) || m.summary.toLowerCase().includes(needle)) {
      hits.push({ kind: 'module', title: m.name, sig: `import ${m.name}`, meta: m.summary, jump: m.name });
    }
    for (const f of m.functions) {
      const fdoc = f.doc || '';
      if (f.name.toLowerCase().includes(needle) || f.sig.toLowerCase().includes(needle) || fdoc.toLowerCase().includes(needle)) {
        hits.push({ kind: m.name, title: f.name, sig: f.sig, meta: fdoc || m.summary, jump: m.name });
      }
    }
    for (const c of m.consts) {
      if (c.name.toLowerCase().includes(needle)) {
        hits.push({ kind: m.name, title: c.name, sig: `const ${c.name}: ${c.ty} = ${c.value}`, meta: m.summary, jump: m.name });
      }
    }
    for (const t of m.types) {
      if (t.name.toLowerCase().includes(needle)) {
        hits.push({ kind: m.name, title: t.name, sig: `${t.kind} ${t.name} = ${t.detail}`, meta: m.summary, jump: m.name });
      }
    }
    for (const u of m.units) {
      if (u.toLowerCase().includes(needle)) {
        hits.push({ kind: m.name, title: `unit ${u}`, sig: `unit ${u}`, meta: m.summary, jump: m.name });
      }
    }
  }
  for (const e of ERROR_CODES) {
    if (e.code.toLowerCase().includes(needle) || e.summary.toLowerCase().includes(needle) || e.cat.toLowerCase().includes(needle)) {
      hits.push({ kind: 'error', title: e.code, sig: `${e.code} (${e.cat})`, meta: e.summary, jump: 'errors' });
    }
  }
  for (const t of BUILTIN_TYPES) {
    if (t.name.toLowerCase().includes(needle) || t.desc.toLowerCase().includes(needle)) {
      hits.push({ kind: 'builtin', title: t.name, sig: t.name, meta: t.desc, jump: 'builtins' });
    }
  }

  return `
    <div class="ref-card">
      <h2>Search Results for <code>${esc(q)}</code> (${hits.length})</h2>
      ${
        hits.length === 0
          ? '<p class="ref-lead">No matching modules, functions, types, or error codes found.</p>'
          : hits
              .slice(0, 60)
              .map(
                (h) => `
          <div class="ref-item" style="cursor:pointer" data-jump="${esc(h.jump)}">
            <div class="ref-sig">${highlightSig(h.sig)} <span class="ref-pill">${esc(h.kind)}</span></div>
            <div class="ref-meta">${esc(h.meta)}</div>
          </div>`
              )
              .join('')
      }
    </div>`;
}

function showView(view, pushHash = true) {
  ACTIVE_VIEW = view;
  setActiveButton(view);
  const main = document.getElementById('ref-main');
  if (view === 'overview') {
    main.innerHTML = renderOverview();
  } else if (view === 'builtins') {
    main.innerHTML = renderBuiltins();
  } else if (view === 'errors') {
    main.innerHTML = renderErrors();
  } else if (view === 'cli') {
    main.innerHTML = renderCli();
  } else if (view === 'crates') {
    main.innerHTML = renderCrates();
  } else {
    const mod = REF_DATA.modules.find((m) => m.name === view);
    main.innerHTML = mod ? renderModule(mod) : renderOverview();
  }
  if (pushHash) {
    history.replaceState(null, '', view === 'overview' ? '#overview' : `#${view}`);
  }
  bindMainActions();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function bindNavButtons() {
  document.querySelectorAll('.ref-nav-btn').forEach((btn) => {
    btn.onclick = () => {
      document.getElementById('ref-search').value = '';
      showView(btn.dataset.view);
    };
  });
}

function bindMainActions() {
  document.querySelectorAll('[data-jump]').forEach((el) => {
    el.onclick = () => {
      document.getElementById('ref-search').value = '';
      showView(el.dataset.jump);
    };
  });
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
      } catch (_) {}
    };
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const resp = await fetch('/docs/std-reference.json');
  REF_DATA = await resp.json();
  renderSidebar();

  const search = document.getElementById('ref-search');
  search.addEventListener('input', () => {
    const q = search.value.trim();
    if (!q) {
      showView(ACTIVE_VIEW, false);
      return;
    }
    document.getElementById('ref-main').innerHTML = renderSearchResults(q);
    bindMainActions();
  });

  document.addEventListener('keydown', (e) => {
    if ((e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) && document.activeElement !== search) {
      e.preventDefault();
      search.focus();
      search.select();
    }
  });

  const initial = location.hash ? location.hash.slice(1) : 'overview';
  showView(initial || 'overview', false);
});
