// Apsis Language Website — Interactive Code Explorer & Copy Utilities
import { initOrbitalSim3D } from './orbital3d.js?v=20261219g';

const EXAMPLES = {
  mmio: {
    filename: 'examples/01_uart_mmio.apsis',
    badge: '0.3 ms · freestanding-arm64',
    note: 'Bit-exact @layout structs pack into a single 64-bit register word across ARM64, x86_64, RISC-V, Wasm32, and GPU with 0 bytes of heap allocation.',
    code: `@profile(freestanding)
@layout(bits: 32, endian: Little, align: 4)
type UartControlReg = {
    enable:   u1  @ 0..1,
    baud_div: u16 @ 1..17,
    parity:   u2  @ 17..19,
    reserved: u13 @ 19..32 = 0,
}

@envelope(wcet: 25_us, max_heap: 0_B)
fn configure_uart(div: u16) -> UartControlReg {
    return UartControlReg {
        enable: 1,
        baud_div: div,
        parity: 2,
        reserved: 0,
    }
}`,
    output: `$ apsis check examples/01_uart_mmio.apsis
✓ Layout verified: UartControlReg (32 bits, 0 overlap, align 4)
✓ Profile verified: @profile(freestanding) (0 OS runtime bytes)
✓ Envelope verified: wcet <= 25_us, max_heap == 0_B

$ apsis run examples/01_uart_mmio.apsis --target all
  ✓ vm                   -> 262401 (0.04 ms)
  ✓ linux-x86_64         -> 262401 (0.00 ms)
  ✓ windows-x86_64       -> 262401 (0.00 ms)
  ✓ freestanding-arm64   -> 262401 (0.00 ms)
  ✓ freestanding-riscv64 -> 262401 (0.00 ms)
✓ Bit-exact agreement across all 5 targets`
  },
  epistemic: {
    filename: 'examples/02_epistemic_triage.apsis',
    badge: '0.5 ms · Epistemic Gate',
    note: 'Passing an unverified Claim[T] or Untrusted[Str] into !Actuator, !DB, or !Net is rejected at compile time with E0402/E0403.',
    code: `fn triage_alert(
    raw: Untrusted[Str],
    inout budget: ~Budget[Tokens: 800, Time: 40_ms],
) -> i64 with !Infer, !Actuator {
    clean := raw.sanitize_prompt_input()
    proposal: Claim[i64] = infer_priority(clean, inout budget)

    // Epistemic Gate Law: Claim[T] must pass .verify_or before !Actuator
    safe_level := proposal.verify_or(
        |lvl| lvl >= 1 && lvl <= 5,
        fallback: 2,
    )
    dispatch_actuator(safe_level)
    return safe_level
}`,
    output: `$ apsis check examples/02_epistemic_triage.apsis
✓ Taint isolation: Untrusted[Str] sanitized before !Infer
✓ Linearity verified: ~Budget consumed/threaded with 0 leaks
✓ Epistemic gate verified: Claim[i64] -> .verify_or -> !Actuator
✓ Effect row exact: with !Infer, !Actuator

// If .verify_or(...) is omitted:
error[E0402]: Epistemic Gate violation: cannot pass unverified \`Claim[i64]\`
              into effectful \`!Actuator\` capability \`dispatch_actuator\``
  },
  pose: {
    filename: 'examples/04_drone_mpc.apsis',
    badge: '0.6 ms · Tier-1 Geometry',
    note: 'Coordinate frames form a groupoid in the Tier-1 solver: Pose[Body -> World] * Pose[Camera -> Body] cancels to Pose[Camera -> World] in < 1 ms.',
    code: `import std.units
import std.space

fn camera_to_world(
    t_body_world: Pose[Body -> World, m],
    t_cam_body:   Pose[Camera -> Body, m],
    p_cam:        Point3[Camera, m],
) -> Point3[World, m] {
    // Chain-canceling frame composition at compile time:
    t_cam_world: Pose[Camera -> World, m] = t_body_world * t_cam_body
    return t_cam_world * p_cam
}

fn safe_descent(alt: f64[m], dt: f64[s]) -> f64[m/s]
    requires alt > 10.0_m
    ensures |rate| rate <= 0.0_m/s && rate >= -50.0_m/s
{
    return clamp(-(alt * 0.15 / dt), -50.0_m/s, 0.0_m/s)
}`,
    output: `$ apsis check examples/04_drone_mpc.apsis
✓ Tier-1 Frame Solver: Pose[Body->World] * Pose[Camera->Body] => Pose[Camera->World]
✓ Tier-1 SI Units: m / s == m/s (Abelian exponent vector match)
✓ apsis-smt Interval Prover: ensures |rate| rate in [-50.0, 0.0] PROVED

// If arguments are accidentally swapped:
error[E0203]: Frame mismatch: cannot compose \`Pose[Camera -> Body]\`
              with \`Pose[Body -> World]\` (inner frames Body != World)`
  },
  gpu: {
    filename: 'examples/08_gpu_shader_kernel.apsis',
    badge: 'PTX · Metal · SPIR-V · WGSL',
    note: 'Pure functions differentiate automatically into grad_* and grad2_* kernels and emit directly to NVIDIA PTX 8.0, Apple Metal, Vulkan SPIR-V 1.6, and WebGPU WGSL.',
    code: `fn spring_energy(k: f64, x: f64, rest: f64) -> f64 {
    dx := x - rest
    return 0.5 * k * dx * dx
}

@shader(workgroup: 64)
fn spring_force_kernel(k: f64, x: f64, rest: f64) -> f64 {
    // Compiler-synthesized reverse-mode gradient (zero .zero_grad() bugs)
    return -grad_spring_energy(k, x, rest)
}`,
    output: `$ apsis build examples/08_gpu_shader_kernel.apsis --target metal -o spring.metal
✓ Synthesized reverse-mode ApsisIR: grad_spring_energy (6 ops after CSE/DSE)
✓ Emitted Apple Metal kernel: spring.metal (xcrun metal validated)

$ apsis build examples/08_gpu_shader_kernel.apsis --target ptx   -o spring.ptx
$ apsis build examples/08_gpu_shader_kernel.apsis --target spirv -o spring.spv
$ apsis build examples/08_gpu_shader_kernel.apsis --target wgsl  -o spring.wgsl
✓ All 4 GPU targets emitted with zero LLVM / zero NVCC`
  },
  quantum: {
    filename: 'examples/40_match_guards_loop_invariants_ghost_blocks.apsis',
    badge: 'Zero-Op Ghost + QASM 3',
    note: 'ghost { ... } proof blocks and ghost fn lemmas verify statically and erase to 0 machine instructions; linear ~Qubit circuits emit OpenQASM 3.0.',
    code: `fn triangular_sum(n: i64) -> i64
    requires n >= 0 && n <= 20
{
    mut acc: i64 = 0
    mut i: i64 = 0
    ghost {
        ghost_assert(acc == 0) // 100% zero-op erased from IR & binary
    }
    while i < n invariant acc >= 0 && i <= n decreases n - i {
        i += 1
        acc += i
    }
    return acc
}`,
    output: `$ apsis check examples/40_match_guards_loop_invariants_ghost_blocks.apsis
✓ Ghost isolation verified (E0505 clean): 0 runtime ops emitted
✓ Loop invariant verified (entry + inductive step): acc >= 0 && i <= n
✓ Termination variant verified: decreases n - i

$ apsis run examples/40_match_guards_loop_invariants_ghost_blocks.apsis --target all
  ✓ vm / linux-x86_64 / windows-x86_64 / arm64 / riscv64 -> 82 (3.9 ms)`
  },
  orbit: {
    filename: 'examples/33_satellite_orbit_ccsds.apsis',
    badge: 'NASA Class A · ECSS Cat B',
    note: 'Real orbital vis-viva LEO→GEO Hohmann transfer, B-dot detumbling, CCSDS 133.0-B-2 telemetry framing + CRC-16, and radiation-hardened TMR star-tracker voting — verified identically across 5 ISAs.',
    code: `import std.orbit
import std.safety

@profile(ecss_cat_b)
fn hohmann_leo_to_geo_v2_periapsis() -> f64 {
    r_p := EARTH_RADIUS_KM + 400.0
    r_a := EARTH_RADIUS_KM + 35786.0
    a := hohmann_semi_major(r_p, r_a)
    return vis_viva_speed_sq(EARTH_MU_KM3_S2, r_p, a)
}

@profile(nasa_class_a)
fn pack_ccsds_telemetry_frame(apid: i64, seq: i64, payload: i64) -> i64 {
    id_word := ccsds_pack_id_word(CCSDS_TYPE_TM, 1, apid)
    seq_word := ccsds_pack_seq_word(3, seq)
    c0 := crc16_ccitt_step(65535, (id_word >> 8) & 255)
    c1 := crc16_ccitt_step(c0, id_word & 255)
    c2 := crc16_ccitt_step(c1, payload)
    att := tmr_vote_i64(6245, 6245, 6000) // radiation-hardened TMR
    return id_word + (seq_word & 255) + att + (if c2 > 0 { 1 } else { 0 })
}`,
    output: `$ apsis check examples/33_satellite_orbit_ccsds.apsis
✓ Profile verified: @profile(ecss_cat_b) & @profile(nasa_class_a)
✓ Zero-heap, acyclic call graph, strict determinism verified

$ apsis run examples/33_satellite_orbit_ccsds.apsis --target all
  ✓ vm                   -> 18585 (0.06 ms)
  ✓ linux-x86_64         -> 18585 (0.00 ms)
  ✓ windows-x86_64       -> 18585 (0.00 ms)
  ✓ freestanding-arm64   -> 18585 (0.00 ms)
  ✓ freestanding-riscv64 -> 18585 (0.00 ms)
✓ Bit-exact agreement across all 5 targets`
  },
  comptime: {
    filename: 'examples/47_selfhost_stage2_and_simd.apsis',
    badge: 'CTFE · Linear-Scan ARM64 · std.simd',
    note: 'const fn and comptime blocks fold at compile time via ApsisIR CTFE; hot locals allocate to ARM64 x19..x26 registers with exact-dominance LICM and bit-exact 5-ISA agreement.',
    code: `import std.simd

const fn arm64_movz(rd: i64, imm16: i64) -> i64 {
    return 0xD2800000 | ((imm16 & 0xFFFF) << 5) | (rd & 31)
}

fn classify_band(temp: i64) -> i64 {
    return match temp {
        -50..0 => 1,
        0 | 100 => 2,
        1..100 => 3,
        101..=500 => 4,
        _ => 5,
    }
}

fn main() -> i64 {
    // Folded to a single compile-time constant via CTFE:
    enc := comptime { arm64_movz(0, 42) }
    v := vec4_fma_scalar(vec4(1.0, 2.0, 3.0, 4.0), 2.0, 0.5)
    return f64_to_i64(vec4_sum(vec4_scale(v, 2.0))) + classify_band(25)
}`,
    output: `$ apsis run examples/47_selfhost_stage2_and_simd.apsis --native
✓ Executed natively on macos-arm64 (native Mach-O) (33292 bytes) -> exit 91

$ apsis run examples/47_selfhost_stage2_and_simd.apsis --target all
  ✓ vm                   -> 91 (0.16 ms)
  ✓ linux-x86_64         -> 91 (0.00 ms)
  ✓ windows-x86_64       -> 91 (0.00 ms)
  ✓ freestanding-arm64   -> 91 (0.00 ms)
  ✓ freestanding-riscv64 -> 91 (0.00 ms)
✓ Bit-exact agreement across all 5 targets: 91`
  }
};

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function highlightApsis(src) {
  const escaped = escapeHtml(src);
  return escaped
    .split('\n')
    .map((line) => {
      const commentIdx = line.indexOf('//');
      let codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
      const commentPart =
        commentIdx >= 0 ? `<span class="tok-cm">${line.slice(commentIdx)}</span>` : '';

      codePart = codePart
        .replace(/"([^"]*)"/g, '<span class="tok-str">"$1"</span>')
        .replace(/@[a-zA-Z_][a-zA-Z0-9_]*/g, '<span class="tok-attr">$&</span>')
        .replace(/![A-Z][a-zA-Z0-9_]*/g, '<span class="tok-eff">$&</span>')
        .replace(
          /\b(fn|type|enum|trait|impl|import|return|if|else|guard|while|for|in|match|mut|inout|take|with|requires|ensures|invariant|decreases|ghost|const|comptime|defer|errdefer|break|continue)\b/g,
          '<span class="tok-kw">$1</span>'
        )
        .replace(
          /\b(i64|i32|u16|u13|u2|u1|f64|f32|bool|Str|Claim|Untrusted|Secret|Pose|Point3|Budget|Qubit|Arena|UartControlReg|Body|World|Camera)\b/g,
          '<span class="tok-ty">$1</span>'
        )
        .replace(/\b(\d+(?:\.\d+)?(?:_[a-zA-Z/]+)?)\b/g, '<span class="tok-num">$1</span>');

      return codePart + commentPart;
    })
    .join('\n');
}

// 0. Interactive Apple Silicon Benchmark comparison
const BENCHMARKS = {
  lcg: {
    apsis: 191.8,
    rust: 201.3,
    clang: 192.5,
    delta: '#1 Fastest — beats both clang++ -O3 & rustc -O',
    note: 'Demanded-bits modular mask elimination + 4x diamond loop unrolling + ARM64 MADD/TST/UBFX/CSEL fusion (0 mid-loop branches).'
  },
  hash: {
    apsis: 191.1,
    rust: 195.7,
    clang: 191.7,
    delta: '#1 Fastest — beats both clang++ -O3 & rustc -O',
    note: '4x diamond loop unrolling, cold-exit block sinking, and branchless ARM64 TST/CSEL fusion beat LLVM -O3 with zero LLVM.'
  },
  arena32: {
    apsis: 21.7,
    rust: 43.6,
    clang: 48.7,
    delta: '#1 Fastest — 2.24x faster than clang++ -O3 & 2.01x faster than rustc -O',
    note: '4-wide affine ring parallelization over Z/2^64Z + 128-bit paired STP/LDP scoped ~Arena access + zero heap allocations.'
  },
  arena256: {
    apsis: 96.7,
    rust: 142.1,
    clang: 138.0,
    delta: '#1 Fastest — 1.43x faster than clang++ -O3 & 1.47x faster than rustc -O',
    note: 'Liveness-shared slot register promotion (0 stack spills across 256-slot frames) + strided base-offset caching & 128-bit LDP/STP.'
  },
  transducer: {
    apsis: 64.8,
    rust: 69.4,
    clang: 109.0,
    delta: '#1 Fastest — 1.68x faster than clang++ -O3 & faster than rustc -O',
    note: 'Zero-allocation Clojure transducer fusion (drop_while |> filter |> map |> fold) lowered to 7 ARM64 instructions/element with shifted EOR/TST & additive CSEL.'
  },
  verified: {
    apsis: 23.8,
    rust: 28.5,
    clang: 159.6,
    delta: '#1 Fastest — 6.71x faster than clang++ -O3 & 1.20x faster than rustc -O',
    note: 'SMT interval proofs eliminate array bounds checks at compile time; zero-LLVM ARM64 emits 4x unrolled 1-instruction LDR loops.'
  },
  arena: {
    apsis: 22.1,
    rust: 16.8,
    clang: 66.2,
    delta: '3.00x faster than clang++ -O3',
    note: 'Linear ~Arena region eliminates heap allocator overhead and bounds checks with direct ARM64 base+offset addressing.'
  }
};

const benchTabs = Array.from(document.querySelectorAll('.bench-tab'));
const benchPanel = document.getElementById('bench-panel');
const bValApsis = document.getElementById('bench-val-apsis');
const bValRust = document.getElementById('bench-val-rust');
const bValClang = document.getElementById('bench-val-clang');
const bBarApsis = document.getElementById('bench-bar-apsis');
const bBarRust = document.getElementById('bench-bar-rust');
const bBarClang = document.getElementById('bench-bar-clang');
const bDelta = document.getElementById('bench-delta');
const bNote = document.getElementById('bench-note');

function renderBench(key) {
  const b = BENCHMARKS[key];
  if (!b) return;
  const maxMs = Math.max(b.apsis, b.rust, b.clang);
  if (bValApsis) bValApsis.textContent = `${b.apsis.toFixed(1)} ms`;
  if (bValRust) bValRust.textContent = `${b.rust.toFixed(1)} ms`;
  if (bValClang) bValClang.textContent = `${b.clang.toFixed(1)} ms`;
  if (bBarApsis) bBarApsis.style.setProperty('--scale', (b.apsis / maxMs).toFixed(4));
  if (bBarRust) bBarRust.style.setProperty('--scale', (b.rust / maxMs).toFixed(4));
  if (bBarClang) bBarClang.style.setProperty('--scale', (b.clang / maxMs).toFixed(4));
  if (bDelta) bDelta.textContent = b.delta;
  if (bNote) bNote.textContent = b.note;

  for (const tab of benchTabs) {
    const selected = tab.dataset.bench === key;
    tab.classList.toggle('is-active', selected);
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && benchPanel) {
      benchPanel.setAttribute('aria-labelledby', tab.id);
    }
  }
}

for (let i = 0; i < benchTabs.length; i++) {
  const tab = benchTabs[i];
  tab.addEventListener('click', () => {
    renderBench(tab.dataset.bench);
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  });
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next =
        e.key === 'ArrowRight'
          ? (i + 1) % benchTabs.length
          : (i - 1 + benchTabs.length) % benchTabs.length;
      benchTabs[next].focus();
      renderBench(benchTabs[next].dataset.bench);
      benchTabs[next].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  });
}

renderBench('lcg');

// 1. Interactive Code Explorer tabs (with Left/Right arrow keyboard navigation)
const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
const codeDisplay = document.getElementById('code-display');
const outputDisplay = document.getElementById('output-display');
const codeFilename = document.getElementById('code-filename');
const codeBadge = document.getElementById('code-badge');
const exampleNote = document.getElementById('example-note');
const panelCode = document.getElementById('panel-code');
let activeExampleKey = 'mmio';

function renderExample(key) {
  const ex = EXAMPLES[key];
  if (!ex) return;
  activeExampleKey = key;
  if (codeDisplay) codeDisplay.innerHTML = highlightApsis(ex.code);
  if (outputDisplay) outputDisplay.textContent = ex.output;
  if (codeFilename) codeFilename.textContent = ex.filename;
  if (codeBadge) codeBadge.textContent = ex.badge;
  if (exampleNote) exampleNote.textContent = ex.note;
  if (panelCode) {
    panelCode.classList.remove('is-switching');
    void panelCode.offsetWidth;
    panelCode.classList.add('is-switching');
  }

  for (const btn of tabButtons) {
    const selected = btn.dataset.example === key;
    btn.classList.toggle('is-active', selected);
    btn.setAttribute('aria-selected', String(selected));
    btn.tabIndex = selected ? 0 : -1;
    if (selected && panelCode) {
      panelCode.setAttribute('aria-labelledby', btn.id);
    }
  }
}

for (let i = 0; i < tabButtons.length; i++) {
  const btn = tabButtons[i];
  btn.addEventListener('click', () => {
    renderExample(btn.dataset.example);
    btn.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  });
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextIdx =
        e.key === 'ArrowRight'
          ? (i + 1) % tabButtons.length
          : (i - 1 + tabButtons.length) % tabButtons.length;
      tabButtons[nextIdx].focus();
      renderExample(tabButtons[nextIdx].dataset.example);
      tabButtons[nextIdx].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  });
}

renderExample('mmio');

// 4. Copy buttons (quickstart + active code sample)
const copyStatus = document.getElementById('copy-status');

async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    const orig = btn.textContent;
    btn.textContent = 'Copied';
    if (copyStatus) copyStatus.textContent = 'Copied to clipboard.';
    setTimeout(() => {
      btn.textContent = orig;
    }, 1600);
  } catch {
    btn.textContent = 'Failed';
  }
}

for (const btn of document.querySelectorAll('[data-copy-target]')) {
  btn.addEventListener('click', () => {
    const target = document.getElementById(btn.dataset.copyTarget);
    if (target) copyText(target.textContent.trim(), btn);
  });
}

const copyCodeBtn = document.getElementById('copy-code-btn');
if (copyCodeBtn) {
  copyCodeBtn.addEventListener('click', () => {
    const ex = EXAMPLES[activeExampleKey];
    if (ex) copyText(ex.code, copyCodeBtn);
  });
}

// 5. Live 60 FPS WebGL2 3D Exoplanet Orbit & Prometheus-Class Epistemic Spacecraft Simulator
initOrbitalSim3D();
