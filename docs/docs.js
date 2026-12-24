// Apsis Developer Reference Portal — Powered by live `apsis doc --std-json` output

const BUILTIN_TYPES = [
  { name: 'i1..=i64 / isize / i128', kind: 'primitive', desc: 'Arbitrary bit-width signed two\'s-complement integers (`i5`, `i24`, `i64`, `isize`, `i128`) with static AoRTE bounds (`E0325`), SI unit suffixes, and refinement subtypes.' },
  { name: 'u1..=u64 / usize / u128', kind: 'primitive', desc: 'Arbitrary bit-width unsigned integers (`u1`, `u3`, `u11`, `u64`, `usize`, `u128`), bit-exact `@layout` MMIO fields, and modular `+%`/`-%`/`*%` wrapping (`E0325`).' },
  { name: 'char / never (!)', kind: 'primitive', desc: 'First-class Unicode scalar value (`\'A\'`, `\'\\u{03BB}\'`, `\'a\'..=\'z\'`, `.is_ascii_*`, `ord`, `char_from_u32`) and uninhabited bottom type `never` / `!` (`E0326`).' },
  { name: 'f16 / bf16 / f32 / f64 / Fixed[Bits, Frac]', kind: 'primitive', desc: 'IEEE-754 floats with 1st/2nd-order reverse-mode autodiff (`grad_*`) plus deterministic Q-format fixed-point `Fixed[32, 16]` for zero-drift DSP & avionics (`E0327`).' },
  { name: 'Complex[T] / Quaternion[T]', kind: 'physics', desc: 'Zero-heap SROA complex scalars (`3.0 + 4.0i`, `.conj()`, `.norm_sq()`) and 4D Hamilton `Quaternion[T]` attitude rotations (`.rotate_vec3(...)`, `E0328`).' },
  { name: 'bool / str / (T1, T2)', kind: 'primitive', desc: 'Booleans, UTF-8 string literals (len, str_len, str_byte_at, println), and zero-cost SROA tuples with destructuring.' },
  { name: 'Slice[T] / BoundedVec[T, Cap] / Fin[N]', kind: 'adt', desc: 'Zero-copy range views `arr[lo..hi]` (`E0329`), stack-inline `BoundedVec[T, Cap]` (`E0522`), and Lean-4-style dependent finite indices `Fin[N]` (`E0331`).' },
  { name: 'Simd[T, Lanes] / Grid[T, Rows, Cols]', kind: 'physics', desc: 'Explicit 2/4/8-lane vector registers with `.xyzw`/`.rgba` swizzles & `simd_select` (`E0332`) plus 2D `Grid` multi-indexing `g[r, c]` with per-axis `$` (`E0333`).' },
  { name: 'Result[T, E] / Option[T] / BitSet[Enum]', kind: 'adt', desc: 'Zero-heap tagged error & optional values (`?`, `okdefer`, `errdefer`, `E0310`) plus 1-word 64-bit enum bitsets (`in`, `!in`, `|`, `&`, `-`, `^`, `<=`, `len`, `E0320`).' },
  { name: 'Claim[T]', kind: 'epistemic', desc: 'Probabilistic / AI inference result. Cannot enter !Actuator, !DB, !Net, or !MMIO without `.verify_or(pred, fallback)` (E0402).' },
  { name: 'Untrusted[T]', kind: 'security', desc: 'Tainted external input. Propagates taint and must be explicitly sanitized before trusted sinks (E0403).' },
  { name: 'Secret[T]', kind: 'security', desc: 'Constant-time secret wrapper. Statically forbids secret-dependent branches, memory indexing, `/` `%`, and `!IO` leaks without `.declassify()` (E0406).' },
  { name: '~Arena / ~Budget / ~Qubit / ~Tx / ~Lamports / ~T[State]', kind: 'linear', desc: 'Substructural linear resources, conserved on-chain `~Lamports` tokens (`std.chain`), & linear typestate machines (`~Valve[Closed] -> ~Valve[Armed]`, `consume_linear`, `E0302`, `E0401`, `E0431`).' },
  { name: 'Pose[A -> B, unit] / Point3 / Vec3 / Tensor[Shape]', kind: 'physics', desc: 'Compile-time groupoid 3D coordinate transforms (Pose[Body->World] * Pose[Cam->Body]) and statically shape-checked tensors.' }
];

const BUILTIN_ATTRS = [
  { name: '@verified / @idempotent / @multimethod', desc: 'Requires 100% sound deductive proof via `apsis prove` with dual-kernel `.apc` certificates (`@verified`), proves two-step retry idempotence `f(f(s)) == f(s)` (`@idempotent`, `E0526`), and enables zero-vtable compile-time multiple dispatch across all parameter types (`@multimethod`, `E0215`).' },
  { name: '@total', desc: 'Enforces strict mathematical totality: pure (zero `!Effect`s), acyclic call graph (`E0432`), mandatory `decreases` on `while` loops (`E0512`), positive caller `requires` proofs (`E0507`), positive `.at(idx)` / `arr[idx]` bounds proofs (`E0508`), and constructive `ensures` proofs (`E0501`).' },
  { name: '@layout(bits: N, endian: Little, align: A) / @endian(big | little)', desc: 'Packs struct fields into bit-exact hardware MMIO or network wire registers (E0429) with bswap16/32/64.' },
  { name: '@envelope(wcet, max_heap, max_stack, watts, max_temp)', desc: 'Static call-graph resource, cycle-accurate WCET (`E0416`), spill-compacted backend prologue `max_stack` (`ARM64`/`x86_64`/`RISC-V64`/4 KB `solana-sbpf`/512 B `ebpf`, `E0414`), & physical bounds enforcement.' },
  { name: '@profile(freestanding | do178c_a | do278a_al1 | nasa_class_a | ecss_cat_b | iso26262_d | iec62304_c | en50128_sil4 | iec61508_sil4 | enterprise_eft)', desc: '10 mission-critical & enterprise certification profiles enforcing zero-heap, acyclic calls, strict determinism, and float-free exact currency arithmetic (`enterprise_eft`, `E0420`/`E0421`/`E0433`).' },
  { name: '@lemma / ghost fn / ghost calc', desc: 'Modular proof lemmas and step-by-step `calc { ... }` equational/inequality proof chains (E0519) erased to `0` IR ops.' },
  { name: '@simd / @unroll(N) / @property', desc: 'Statically verified loop-independence/unrolling contracts (E0520) and zero-cost Delphi/D computed `@property` getters & `inout` setters (E0324).' },
  { name: '@depends(p1, p2, ...) / @authorize(Role) / @no_ambient_effects', desc: 'SPARK information-flow (E0510), AURA principal authorization with `~Grant` (E0425), and Austral capability firewalls (E0426).' },
  { name: '@isr(irq: N) / @perceive', desc: 'Zero-heap hardware interrupt service routines (E0427) and zero-copy `!Sensor -> Claim[T]` epistemic perception pipelines (E0428).' },
  { name: '@shader(workgroup: 64) / @soa / @shard(tp: N, dp: M)', desc: 'GPU compute kernels (PTX 8.0, Metal, SPIR-V, WGSL), SIMD-lane SoA layout validation (E0423), and SPMD tensor mesh checks (E0424).' },
  { name: '@test / @bench / @fuzz / @static_assert / @embed_file', desc: 'Built-in unit tests, nanosecond microbenchmarks, coverage-guided property fuzzers, compile-time assertions (E0516), and asset embedding (E0023).' },
  { name: '@enclave / @rewrite / @crystallize', desc: 'TEE enclave isolation (E0422), SMT-verified algebraic rewrite rules (E0502), and split-conformal surrogate synthesis.' }
];

const ERROR_CODES = [
  { code: 'E0023', cat: 'Assets', summary: '`@embed_file("...")` target path missing or unreadable at compile time.' },
  { code: 'E0024', cat: 'Packages', summary: 'Zero-server Git package (`apsis add`) unfetched `.apsis/deps` cache or `SHA3-256` Merkle digest mismatch against `apsis.toml`.' },
  { code: 'E0101', cat: 'Physics', summary: 'Incompatible SI dimensional units (e.g. adding meters to seconds).' },
  { code: 'E0203', cat: 'Geometry', summary: '3D coordinate frame mismatch in Pose[A -> B] composition or Point3 transform.' },
  { code: 'E0207', cat: 'Types', summary: 'Nominal `distinct` type mismatch (prevents mixing incompatible IDs/currencies).' },
  { code: 'E0208', cat: 'Types', summary: 'Invalid `?` or `or { ... }` propagation on non-`Result`/`Option` expression.' },
  { code: 'E0209 / E0210', cat: 'Inference', summary: 'Ambiguous inferred struct literal `.{ ... }` (`E0209`) or enum shorthand `.Variant` (`E0210`) without target type context.' },
  { code: 'E0212–E0214', cat: 'Data & Broadcast', summary: 'Array destructuring `[a, b] := arr` length mismatch (`E0212`), broadcast `.+`/`.*` shape mismatch (`E0213`), or invalid struct spread `..base` (`E0214`).' },
  { code: 'E0215', cat: 'Resolution & Imports', summary: 'Unresolved standard library symbol (emits exact `import std.<mod>` hint for agents & `apsis repair`) or unverified callee inside `@total`.' },
  { code: 'E0216', cat: 'Resolution & Imports', summary: 'Unresolved value. Check the spelling and make sure the name is defined in this scope.' },
  { code: 'E0301', cat: 'Ownership', summary: 'Use or mutation of a binding after move (`take` or `freeze(take draft)`).' },
  { code: 'E0310', cat: 'Control Flow', summary: 'Non-exhaustive `match` on enum, `Result`, or `Option`.' },
  { code: 'E0311 / E0317', cat: 'Control Flow', summary: '`break`/`continue` outside loop (`E0311`) or referencing an unknown `' + "'label" + '` (`E0317`).' },
  { code: 'E0312 / E0313', cat: 'Calls', summary: 'Unknown/duplicate named argument (`E0312`) or missing required parameter (`E0313`).' },
  { code: 'E0314', cat: 'Comptime', summary: '`const fn` must be pure and cannot declare side effects (`with !...`).' },
  { code: 'E0315 / E0316', cat: 'Control Flow', summary: 'Non-diverging `guard ... else` block (`E0315`) or `errdefer` / `okdefer` used outside a `Result`/`Option` function (`E0316`).' },
  { code: 'E0318 / E0319', cat: 'Cond & EnumArray', summary: '`cond { ... }` missing `_`/`else` fallback (`E0318`), or non-exhaustive/mis-indexed `[Enum]T` array (`E0319`).' },
  { code: 'E0320–E0324', cat: 'D & Delphi Ergonomics', summary: 'Invalid `BitSet[Enum]` (`E0320`), ordinal `low`/`high`/`ord`/`succ`/`pred` misuse (`E0321`), non-constant `static if`/`static for`/`fields_of(T)` (`E0322`), stray `$` outside `[...]` (`E0323`), or invalid `@property` signature (`E0324`).' },
  { code: 'E0325–E0328', cat: 'Scalar & Math Types', summary: 'Invalid arbitrary bit-width integer (`E0325`), invalid `char` surrogate or falling-through `never` (`!`) function (`E0326`), mismatched `Fixed[Bits, Frac]` scale (`E0327`), or invalid `Complex[T]` / `Quaternion[T]` operation (`E0328`).' },
  { code: 'E0329–E0333', cat: 'Zero-Heap Compounds', summary: 'Invalid/mutated `Slice[T]` (`E0329`), malformed `BoundedVec[T, Cap]` (`E0330`), out-of-domain `Fin[N]` (`E0331`), invalid `Simd[T, Lanes]` lane count or swizzle (`E0332`), or wrong `Grid[T, Rows, Cols]` index arity (`E0333`).' },
  { code: 'E0401', cat: 'Linearity', summary: 'Linear resource (`~Arena`, `~Budget`, `~Qubit`, `~Tx`, `~Grant`) leaked, copied, or inconsistently consumed.' },
  { code: 'E0402', cat: 'Epistemic', summary: 'Unverified `Claim[T]` passed to effectful capability without `.verify_or(...)`.' },
  { code: 'E0403', cat: 'Security', summary: 'Unsanitized `Untrusted[T]` taint passed to a trusted sink or `@enclave` boundary.' },
  { code: 'E0406', cat: 'Crypto', summary: 'Constant-time violation: branching on, indexing with, or leaking `Secret[T]` to `!IO` without `.declassify()`.' },
  { code: 'E0414 / E0416', cat: 'Envelopes', summary: 'Static `@envelope(...)` / exact backend prologue `max_stack` (`E0414`) / `@rate(hz)` / cycle-accurate WCET budget (`E0416`) exceeded.' },
  { code: 'E0420–E0431', cat: 'Profiles, HW & Typestate', summary: '`@profile`, `@enclave`, `@soa`, `@shard`, `@authorize` (`E0425`), `allow !Pure` (`E0426`), `@isr` (`E0427`), `@perceive` (`E0428`), `@endian` (`E0429`), `<<...>>` bitstring width (`E0430`), or linear typestate `~T[State]` mismatch (`E0431`).' },
  { code: 'E0432', cat: 'Totality', summary: '`@total` totality violation: function declares side effects (`with !...`) or participates in a recursive call cycle.' },
  { code: 'E0433', cat: 'Determinism', summary: 'Floating-point (`f16`/`bf16`/`f32`/`f64`) operation rejected on deterministic consensus/kernel target (`solana-sbpf`, `ebpf`, `evm`, `zkvm-rv64`, `wasm-contract`); use `Fixed[Bits, Frac]`.' },
  { code: 'E0501', cat: 'Omega / SMT', summary: 'Function `ensures` postcondition disproved by `omega`/`grind`/`cc` or interval SMT (with counterexample).' },
  { code: 'E0502', cat: 'SMT', summary: '`@rewrite` algebraic rule equivalence disproved.' },
  { code: 'E0503 / E0504', cat: 'SMT', summary: 'Refinement subtype (`T in lo..=hi`) or `type ... invariant` violation (at construction or across `inout` mutations).' },
  { code: 'E0505 / E0506', cat: 'SMT', summary: 'Ghost isolation violation (`E0505`) or `while ... invariant` violation (`E0506`).' },
  { code: 'E0507 / E0508', cat: 'SMT', summary: 'Call-site `requires` precondition (`E0507`) or static array bounds (`E0508`) violated.' },
  { code: 'E0509 / E0511', cat: 'SPARK AoRTE', summary: 'Guaranteed divide-by-zero (`E0509`) or integer/shift overflow (`E0511`).' },
  { code: 'E0510', cat: 'SPARK Flow', summary: '`@depends(...)` information-flow violation: return value depends on an undeclared parameter.' },
  { code: 'E0512–E0517', cat: 'Proofs', summary: 'Non-decreasing `decreases` (`E0512`), failed static `assert` (`E0513`), dead branch (`E0514`), unused binding (`E0515`), `@static_assert` (`E0516`), or reachable `unreachable()` (`E0517`).' },
  { code: 'E0518', cat: 'Proof Hole', summary: 'Interactive `proof_hole()` inspection: displays live interval bounds, path facts, and postcondition `ensures` goal.' },
  { code: 'E0523', cat: 'Typed Hole', summary: 'Interactive expression hole (`?goal`, `???`, `todo("goal")`): displays expected type/SI unit/frame, `*`-starred type-matching locals in scope, active effects, and `ensures` goal.' },
  { code: 'E0519–E0522', cat: 'Calc, Loops & Capacity', summary: 'Unproved `calc { ... }` chain step (`E0519`), `@simd` / `@unroll(N)` loop contract (`E0520`), unguarded `succ`/`pred` ordinal overflow (`E0521`), or `BoundedVec[T, Cap]` static push overflow / empty pop underflow (`E0522`).' },
  { code: 'E0524–E0526', cat: 'Distributed & Retry Proofs', summary: 'Concurrent multi-actor retry/fault schedule invariant violation in `apsis model` (`E0524`), cross-service rolling-deploy Liskov wire skew violation in `apsis impact` (`E0525`), or non-idempotent `@idempotent` handler (`E0526`).' },
  { code: 'E0601', cat: 'Traits', summary: 'Missing or incompatible method in `impl Trait for Type`.' },
  { code: 'E0610 / E0611', cat: 'Literals', summary: 'Compile-time invalid `regex"..."` or chemical `smiles"..."` literal.' }
];

const CLI_COMMANDS = [
  { cmd: 'apsis build <file> --target zos-s390x [--amode 31|64] [--xplink] [--member NAME] [--entry fn --emit-header] [--zos-hlq PREFIX]', desc: 'Emit a GOFF object. Select --entry for a callable function. Its header is a COBOL copybook for AMODE 31, a HLASM DSECT for 64-bit OS linkage, or an LP64 C header with --amode 64 --xplink. The optional XPLINK binder job needs a separate APSDRV64 C main. No jobs are submitted.' },
  { cmd: 'apsis prove <file.apsis> [--strict] [--cert <out.apc>] [--check-cert <in.apc>] [--cache <dir>] [--compliance] [--sarif]', desc: 'Sound, certificate-producing deductive verifier (`forall`/`exists`, recursive `decreases`, `calc`, `@lemma`, `@idempotent`, `@depends` flow) with whole-function `ca:<sha256>` proof caching and dual zero-solver `.apc` kernels (Rust + pure-Apsis `selfhost/proof_kernel.apsis`).' },
  { cmd: 'apsis model <file.apsis> [--actors <N>] [--faults <K>] [--json]', desc: 'Exhaustive multi-actor concurrent retry & `@fault` interleaving BFS model checker (`E0524`): verifies what happens when another service retries an operation while the first attempt is still in-flight.' },
  { cmd: 'apsis impact <base.apsis> <head.apsis> [--fleet <dir>] [--mermaid] [--json]', desc: 'Cross-service PR blast-radius & rolling-deploy version-skew verifier (`E0525`): proves Liskov `requires` contravariance & `ensures` covariance across mixed `v1 <-> v2` pods and computes consumer-first rollout waves.' },
  { cmd: 'apsis mcp | apsis context [--compact] [--search <q>] [--mcp-config]', desc: 'Zero-dependency stdio Model Context Protocol (MCP) server (`apsis_check`, `apsis_prove`, `apsis_model`, `apsis_impact`, `apsis_run`, `apsis_test`, `apsis_repair`, `apsis_search_std`, `apsis_context`) and token-dense LLM cheat-sheet / 64-module stdlib search.' },
  { cmd: 'apsis check [path] [--json] [-e <code> | --stdin] [--lock | --frozen]', desc: 'Multi-core parallel parse, type/unit/frame/effect check, typed `?hole` (`E0523`), and `omega`/`grind`/`cc`/SMT verification with structured JSON + `help` hints (across the example suite).' },
  { cmd: 'apsis add <github.com/org/pkg[@rev]> [--rev <r>] [--name <a>] | apsis fetch', desc: 'Zero-server Git package manager: clones into `.apsis/deps/` and pins `{ git, rev, sha3 }` Merkle `SHA3-256` digests in `apsis.toml` (`E0024`).' },
  { cmd: 'apsis test [path | std | std.name] [--filter <name>] [--json] [-e <code> | --stdin] | apsis bench | apsis fuzz', desc: 'Run package tests in `src/` and `tests/`, all embedded suites with `apsis test std` or one with `apsis test std.math`, measure `@bench` throughput, or run deterministic SplitMix64 `@fuzz` campaigns.' },
  { cmd: 'apsis verify-codegen <file.apsis>', desc: 'Check deterministic builds, stack bounds and matching results across up to 11 execution targets. Exercises `main`, `@test` and 16 input vectors per `@fuzz` function.' },
  { cmd: 'apsis run [file] [--json] [-e <code> | --stdin] [--native | --target all | --target <isa>]', desc: 'Run inline `-e` snippets or files on ApsisVM, natively (`--native`), or compare results across up to 11 execution targets with `--target all`. Floating-point programs skip the integer-only backends.' },
  { cmd: 'apsis build <file> --target <t> -o <out> [--prove-codegen] [--cert] [--emit-header]', desc: 'Compile for a target listed below without LLVM or an external linker. Optionally verify the output, generate a certificate or emit C11/Swift/JNI/EVM-ABI headers.' },
  { cmd: 'apsis doc <file.apsis> [-o out.md] | apsis doc --std-json [-o out.json]', desc: 'Generate proof-aware Markdown docs for a module or the live JSON reference index for all 64 `std.*` modules.' },
  { cmd: 'apsis fmt <path> [--check]', desc: 'Format Apsis source files deterministically.' },
  { cmd: 'apsis lsp', desc: 'Launch the built-in JSON-RPC 2.0 Language Server (diagnostics, std.* doc hover, inlay hints, go-to-def, symbols, completions, formatting).' },
  { cmd: 'apsis ir <file> | apsis smt <file>', desc: 'Dump O3-optimized `ApsisIR` or export SMT-LIB2 verification obligations.' },
  { cmd: 'apsis bindgen <header.h | record.cpy> [-I dir] [--encoding code] [--lrecl 80] [-o record.apsis]', desc: 'Import C11 declarations or flat COBOL copybooks. The Apsis record holds decoded values. Comments describe source byte offsets and decimal scales.' },
  { cmd: 'apsis job <job.jcl | main.cbl | main.apsis> [--program NAME=file] [--load module.cbl:OUTPUT] [--catalog path]', desc: 'Run a local job. Bind EXEC programs and dynamic CALL targets explicitly. JCL DD names identify local datasets. Indexed COBOL, CICS file requests and a numeric SQL subset share a temporary or persistent catalog.' },
  { cmd: 'apsis ksds <import | export> NAME file --catalog path [--lrecl N --key-width K]', desc: 'Import fixed-length logical records with a leading numeric key, or export them in key order. Preserve packed fields and EBCDIC bytes.' },
  { cmd: 'apsis job main.cbl --db2 ALIAS', desc: 'Opt in to a real Db2 CLP connection for SQL-only jobs. This may commit changes. Requires a configured client and existing tables.' },
  { cmd: 'apsis job --submit-zowe job.jcl', desc: 'Submit the original deck to JES with the configured Zowe CLI profile. This is a live operation. Check the job output for step results.' },
  { cmd: 'apsis transcode <in> --from 500 --to utf8 -o <out>', desc: 'Convert text between UTF-8 and IBM 037, 500, 1047, 1140 and 1148. Keep COMP-3 bytes out of text conversion.' },
  { cmd: 'apsis lift <file.c | file.cob | file.cbl | binary> [--result FIELD] [--verify] [--link file.cbl:OUTPUT] [--data-encoding code] [-o out.apsis]', desc: 'Translate C11, supported binaries or scalar numeric COBOL. For COBOL, select one output and compare the Apsis VM with a decimal evaluator on sample inputs. Use -I for COPY directories and --link for static CALL. Fixed sequential file jobs use OPEN, READ, WRITE and CLOSE. Test file jobs on fixtures without --verify.' },
  { cmd: 'apsis build <file> --board qemu-virt [--rom weights.bin] [--require-proof] -o apsis-virt.bin', desc: 'Build bootable RV64 firmware with optional embedded model data up to 96 MiB. Use fn main() -> i64 without host I/O. Boot with qemu-system-riscv64 -machine virt -m 128M -nographic -bios apsis-virt.bin. The firmware prints the result over serial and shuts down.' },
  { cmd: 'apsis repair <file.apsis> [--apply] [--json] [-e <code> | --stdin]', desc: 'Multi-pass self-healing repair: auto-inserts missing `import std.*` (`E0215`), call-site `inout`/`take` (`E0305`/`E0303`), and `clamp_*` `ensures` bounds (`E0501`).' },
  { cmd: 'apsis snap / diff / audit [--tcb] [--json] / repl', desc: 'Merkle-tree AST proof snapshots, semantic diffs, Trusted Computing Base (`--tcb`) & compliance audits, and interactive REPL.' }
];

const TARGETS = [
  { name: 'zos-s390x', kind: 'IBM Z', container: 'GOFF (.obj, FB 80)', notes: 'Experimental integer backend. AMODE 31 and 64 OS linkage, plus a 64-bit XPLINK leaf interface. The IBM binder and native subsystem examples need a z/OS test environment.' },
  { name: 'macos-arm64', kind: 'Native CPU', container: 'Ad-hoc signed Mach-O', notes: 'Linear-scan regalloc (`x19..=x26`), FP64, `_write` stdout, native host execution.' },
  { name: 'ios-arm64', kind: 'Mobile CPU', container: 'Mach-O (PLATFORM_IOS)', notes: 'Apple iOS 17+ Mach-O + Swift/UIKit `--emit-header`.' },
  { name: 'linux-arm64', kind: 'Native CPU', container: 'ELF64 (EM_AARCH64)', notes: 'Zero-libc Linux syscalls (`SYS_write`/`SYS_exit`).' },
  { name: 'android-arm64', kind: 'Mobile CPU', container: 'ELF64 (EM_AARCH64)', notes: 'Zero-libc Android AArch64 + NDK/JNI `--emit-header`.' },
  { name: 'freestanding-arm64', kind: 'Bare Metal', container: 'Raw ARMv8-A binary', notes: 'Reset stub (`bl main; wfi`), verified in built-in AArch64 emulator.' },
  { name: 'linux-x86_64', kind: 'Native CPU', container: 'ELF64 (EM_X86_64)', notes: 'Int + SSE2 FP64 + Linux syscalls, verified in built-in x86_64 emulator.' },
  { name: 'windows-x86_64', kind: 'Native CPU', container: 'PE32+ (.exe)', notes: 'Zero-linker Windows `.exe`, verified in built-in PE32+ emulator.' },
  { name: 'windows-arm64', kind: 'Native CPU', container: 'ARM64 PE32+ (.exe)', notes: 'Windows console executable. The entry stub calls `main`, restores the caller’s registers and returns the result. Tested in the ARM64 emulator.' },
  { name: 'freestanding-x86_64', kind: 'Bare Metal', container: 'Raw x86_64 binary (.bin)', notes: 'Enter at byte zero in 64-bit mode at privilege level 0 with a 16-byte-aligned stack. Enable SSE2 for floats. After `main`, the CPU loops on `hlt` with the result in `rax`.' },
  { name: 'linux-riscv64', kind: 'Native CPU', container: 'ELF64 (EM_RISCV)', notes: 'RV64IMFD Linux ELF64 (`ecall`), verified in built-in RV64 emulator.' },
  { name: 'freestanding-riscv64', kind: 'Bare Metal', container: 'Raw RV64IMFD binary', notes: 'The default payload expects a loader. Use `--board qemu-virt` to include stack setup, floating-point enablement, UART output and shutdown for QEMU.' },
  { name: 'solana-sbpf', kind: 'Smart Contract', container: 'ELF64 .so (EM_SBPF 0x0107)', notes: '64-bit sBPF (`r0..r10`), `entrypoint`, Murmur3-32 `sol_log_64_`, static 4,096 B per-frame limit (`E0414`), float-free (`E0433`), verified in CU-accurate sBPF VM.' },
  { name: 'ebpf', kind: 'Linux Kernel', container: 'ELF64 .o (EM_BPF 247)', notes: 'Relocatable Linux eBPF (`xdp` section, `.symtab`), static 512 B transitive stack limit (`E0414`), read-only `r10` verifier, verified in built-in eBPF VM.' },
  { name: 'evm', kind: 'Smart Contract', container: 'EVM .bin + .abi.json', notes: 'Cancun/Shanghai 256-bit stack bytecode (`PUSH0`), Keccak-256 4-byte ABI selector dispatcher, `--emit-header` JSON ABI, verified in gas-metered EVM.' },
  { name: 'zkvm-rv64', kind: 'zkVM / PolkaVM', container: 'ELF64 RV64IM (.zkvm.elf)', notes: 'Deterministic float-free `RV64IM` (`e_flags=0`, `E0433`) for Polkadot JAM/PolkaVM, Succinct SP1, and RISC Zero.' },
  { name: 'wasm-contract', kind: 'Smart Contract', container: 'Contract Wasm32 (.contract.wasm)', notes: 'Deterministic float-free Wasm32 (`E0433`, zero host imports) with `contractmetav0` SHA3-256 custom section (Soroban, CosmWasm, NEAR).' },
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
  { name: 'crates/apsis-core', role: 'Frontend, Type System & Sound Deductive Verification', modules: 'lexer, parser, ast, checker, prove (vcgen, solver, kernel .apc, flow, model concurrent BFS, impact rolling-deploy skew), smt (omega / grind / cc / @lemma / AoRTE), mono (@multimethod), loader (64 std.* modules + Git deps), sha3, literals, fmt, docgen, semdiff, repair, c_import, c_lift, lockfile' },
  { name: 'crates/apsis-ir', role: '16-Byte SoA IR, O3 Optimizer, Autodiff & VM', modules: 'ir, opt (CTFE, inlining, demanded-bits mask elim, 4x diamond loop unrolling, LICM, CSE, DSE, jump-threading), autodiff (1st/2nd-order), crystallize, quantum, vm (hash-chained replay)' },
  { name: 'crates/apsis-codegen', role: 'Zero-LLVM Multi-Target Codegen & Emulators', modules: 'regalloc (linear-scan), arm64, arm64_emu, macho, x86_64, x86_64_emu, elf, pe, riscv64 (+ zkvm-rv64), rv64_emu, bpf (Solana sBPF + Linux eBPF + VM), evm (Cancun EVM + ABI + gas VM), wasm (wasm32 + wasip1 + wasm-contract), gpu, qasm, r1cs, bin_lift, concurrency' },
  { name: 'crates/apsis-cli', role: 'Sovereign Toolchain Driver, MCP Server, Package Manager & LSP', modules: 'main (check/add/fetch/test/bench/fuzz/verify-codegen/run/build/context/doc/fmt/lift/repair/snap/audit), mcp (stdio JSON-RPC 2.0 MCP), lsp (JSON-RPC 2.0), repl, playground' },
  { name: 'crates/apsis-wasm', role: 'Zero-Dependency WebAssembly Compiler Bridge', modules: 'lib (`apsis_alloc`, `apsis_free`, `apsis_check_and_run` C-ABI JSON bridge with line diagnostics & On-Chain/BPF inspector)' }
];

let REF_DATA = null;
let ACTIVE_VIEW = 'overview';

function esc(s) {
  return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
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
      <p class="eyebrow">Generated from apsis-core</p>
      <h1>Apsis Developer Reference</h1>
      <p class="ref-lead">
        Complete API documentation for all <strong>${s.modules} embedded <code>std.*</code> modules</strong>, built-in types, SPARK AoRTE &amp; SMT diagnostic codes, CLI commands, ${TARGETS.length} compilation targets, and compiler crates. Looking for a guided walkthrough first? Start with the <a href="/tour/">Tour of Apsis</a> or try the <a href="/playground/">Web Playground</a>.
      </p>
      <div class="ref-stats">
        <div class="ref-stat"><div class="ref-stat-num">${s.modules}</div><div class="ref-stat-lbl">std.* Modules</div></div>
        <div class="ref-stat"><div class="ref-stat-num">${s.functions}</div><div class="ref-stat-lbl">Stdlib Functions</div></div>
        <div class="ref-stat"><div class="ref-stat-num">${s.consts + s.units}</div><div class="ref-stat-lbl">Consts &amp; SI Units</div></div>
        <div class="ref-stat"><div class="ref-stat-num">${TARGETS.length}</div><div class="ref-stat-lbl">Compile Targets</div></div>
      </div>
    </div>

    <div class="ref-card">
      <h2>Editor Extension (VS Code &middot; Cursor &middot; Antigravity &middot; VSCodium)</h2>
      <p class="ref-lead">
        Hover over a call to see the signature, comments and contracts. Get completions and parameter help offline. Install the compiler for live diagnostics, type hints and formatting. Download <a href="/assets/apsis-lang-0.4.0.vsix" download><code>apsis-lang-0.4.0.vsix</code></a> (Command Palette &rarr; <strong>Extensions: Install from VSIX&hellip;</strong>) or install via CLI (replace <code>code</code> with <code>cursor</code>, <code>agy</code>, <code>windsurf</code>, or <code>codium</code>):
      </p>
      <div class="ref-import-bar">
        <span>curl -fsSL https://apsislang.org/assets/apsis-lang-0.4.0.vsix -o /tmp/apsis-lang.vsix &amp;&amp; code --install-extension /tmp/apsis-lang.vsix</span>
        <button type="button" class="copy-btn" data-copy="curl -fsSL https://apsislang.org/assets/apsis-lang-0.4.0.vsix -o /tmp/apsis-lang.vsix && code --install-extension /tmp/apsis-lang.vsix">Copy</button>
      </div>
    </div>

    <div class="ref-card">
      <h2>Standard Library Modules (A–Z by Domain)</h2>
      <p class="ref-lead">Press <code>/</code> anywhere to search every function signature, type, unit, and error code.</p>
      <div class="ref-grid-cards">${cards}</div>
    </div>`;
}

function entryKey(kind, name) {
  return kind + '-' + encodeURIComponent(name);
}

function renderModule(mod) {
  let body = `
    <div class="ref-card">
      <p class="eyebrow">${esc(mod.category)}</p>
      <h1><code>${esc(mod.name)}</code></h1>
      <p class="ref-lead">${esc(mod.summary)}</p>
      <p><a href="/playground/#${esc(mod.name)}">Run unit tests in the playground &rarr;</a> or use <code>apsis test ${esc(mod.name)}</code> locally.</p>
      <div class="ref-import-bar">
        <span>import ${esc(mod.name)}</span>
        <button type="button" class="copy-btn" data-copy="import ${esc(mod.name)}">Copy</button>
      </div>`;

  if (mod.units.length) {
    body += `<h3>SI Dimensional Units (${mod.units.length})</h3><div>${mod.units.map((u) => `<span class="ref-pill" id="${entryKey('unit', u)}" tabindex="-1">unit ${esc(u)}</span>`).join('')}</div>`;
  }
  if (mod.spaces.length) {
    body += `<h3>Coordinate Spaces (${mod.spaces.length})</h3><div>${mod.spaces.map((sp) => `<span class="ref-pill ok">space ${esc(sp)}</span>`).join('')}</div>`;
  }
  if (mod.types.length) {
    body += `<h3>Types &amp; Enums (${mod.types.length})</h3>`;
    for (const t of mod.types) {
      body += `<div class="ref-item" id="${entryKey('type', t.name)}" tabindex="-1"><div class="ref-sig"><span class="kw">${esc(t.kind)}</span> <span class="fn">${esc(t.name)}</span> = ${esc(t.detail)}</div></div>`;
    }
  }
  if (mod.consts.length) {
    body += `<h3>Constants (${mod.consts.length})</h3>`;
    for (const c of mod.consts) {
      body += `<div class="ref-item" id="${entryKey('const', c.name)}" tabindex="-1"><div class="ref-sig"><span class="kw">const</span> <span class="fn">${esc(c.name)}</span>: <span class="ty">${esc(c.ty)}</span> = ${esc(c.value)}</div></div>`;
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
      body += `<div class="ref-item" id="${entryKey('fn', f.name)}" tabindex="-1"><div class="ref-sig">${highlightSig(f.sig)}</div>${docHtml}${badges ? `<div class="ref-meta">${badges}</div>` : ''}</div>`;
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
      ${BUILTIN_TYPES.map((t) => `<div class="ref-item" id="${entryKey('builtin', t.name)}" tabindex="-1"><div class="ref-sig"><span class="fn">${esc(t.name)}</span> <span class="ref-pill">${esc(t.kind)}</span></div><div class="ref-meta">${esc(t.desc)}</div></div>`).join('')}
      <h3>Compiler Attributes</h3>
      ${BUILTIN_ATTRS.map((a) => `<div class="ref-item"><div class="ref-sig"><span class="kw">${esc(a.name)}</span></div><div class="ref-meta">${esc(a.desc)}</div></div>`).join('')}
    </div>`;
}

function renderErrors() {
  return `
    <div class="ref-card">
      <h1>Compiler Diagnostic &amp; Error Codes</h1>
      <p class="ref-lead">Static compile-time guarantees enforced by the type checker, linearity checker, Tier-1 physics/geometry solver, and <code>apsis-smt</code> (<code>omega</code>/<code>grind</code>/<code>cc</code>).</p>
      <div class="ref-table-wrap" tabindex="0" role="region" aria-label="Compiler diagnostic error codes">
        <table class="ref-table">
          <thead><tr><th>Code</th><th>Category</th><th>Meaning</th></tr></thead>
          <tbody>
            ${ERROR_CODES.map((e) => `<tr id="${entryKey('error', e.code)}" tabindex="-1"><td><span class="ref-pill err">${esc(e.code)}</span></td><td data-label="Category">${esc(e.cat)}</td><td data-label="Meaning">${formatInlineCode(e.summary)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderCli() {
  return `
    <div class="ref-card">
      <h1>CLI Toolchain &amp; ${TARGETS.length} Compilation Targets</h1>
      <p class="ref-lead">Single zero-dependency binary: <code>apsis &lt;command&gt;</code> (or <code>cargo run -p apsis-cli -- &lt;command&gt;</code>).</p>
      <h3>CLI Commands</h3>
      ${CLI_COMMANDS.map((c) => `<div class="ref-item"><div class="ref-sig"><span class="fn">${esc(c.cmd)}</span></div><div class="ref-meta">${formatInlineCode(c.desc)}</div></div>`).join('')}
      <h3 id="targets" tabindex="-1">${TARGETS.length} Compilation Targets (Zero-LLVM)</h3>
      <p>Build with <code>apsis build main.apsis --target &lt;name&gt;</code>. For <code>windows-arm64</code> and <code>freestanding-x86_64</code>, use <code>fn main() -&gt; i64</code> without printing, filesystem calls or command-line arguments. Open the <a href="/playground/#contracts">throttle example</a> and select <strong>Native ISA</strong> to see both emulators return 100.</p>
      <div class="ref-table-wrap" tabindex="0" role="region" aria-label="${TARGETS.length} compilation targets">
        <table class="ref-table">
          <thead><tr><th>Target</th><th>Class</th><th>Container</th><th>Capabilities</th></tr></thead>
          <tbody>
            ${TARGETS.map((t) => `<tr id="${entryKey('target', t.name)}" tabindex="-1"><td><code>${esc(t.name)}</code></td><td data-label="Class">${esc(t.kind)}</td><td data-label="Container">${esc(t.container)}</td><td data-label="Capabilities">${formatInlineCode(t.notes)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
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
        hits.push({ kind: m.name, title: f.name, sig: f.sig, meta: fdoc || m.summary, jump: m.name + '/' + entryKey('fn', f.name) });
      }
    }
    for (const c of m.consts) {
      if (c.name.toLowerCase().includes(needle)) {
        hits.push({ kind: m.name, title: c.name, sig: `const ${c.name}: ${c.ty} = ${c.value}`, meta: m.summary, jump: m.name + '/' + entryKey('const', c.name) });
      }
    }
    for (const t of m.types) {
      if (t.name.toLowerCase().includes(needle)) {
        hits.push({ kind: m.name, title: t.name, sig: `${t.kind} ${t.name} = ${t.detail}`, meta: m.summary, jump: m.name + '/' + entryKey('type', t.name) });
      }
    }
    for (const u of m.units) {
      if (u.toLowerCase().includes(needle)) {
        hits.push({ kind: m.name, title: `unit ${u}`, sig: `unit ${u}`, meta: m.summary, jump: m.name + '/' + entryKey('unit', u) });
      }
    }
  }
  for (const t of TARGETS) {
    if ([t.name, t.container, t.kind].some((value) => value.toLowerCase().includes(needle))) {
      hits.push({ kind: 'target', title: t.name, sig: t.name, meta: `${t.kind} · ${t.container}`, jump: 'cli/' + entryKey('target', t.name) });
    }
  }
  for (const e of ERROR_CODES) {
    if (e.code.toLowerCase().includes(needle) || e.summary.toLowerCase().includes(needle) || e.cat.toLowerCase().includes(needle)) {
      hits.push({ kind: 'error', title: e.code, sig: `${e.code} (${e.cat})`, meta: e.summary, jump: 'errors/' + entryKey('error', e.code) });
    }
  }
  for (const t of BUILTIN_TYPES) {
    if (t.name.toLowerCase().includes(needle) || t.desc.toLowerCase().includes(needle)) {
      hits.push({ kind: 'builtin', title: t.name, sig: t.name, meta: t.desc, jump: 'builtins/' + entryKey('builtin', t.name) });
    }
  }

  const rank = ({ title }) => {
    const text = title.toLowerCase();
    return text === needle ? 0 : text.startsWith(needle) ? 1 : text.includes(needle) ? 2 : 3;
  };
  hits.sort((a, b) => rank(a) - rank(b));

  return `
    <div class="ref-card">
      <h2>Search results for <code>${esc(q)}</code> (${hits.length > 60 ? "first 60 of " : ""}${hits.length})</h2>
      ${
        hits.length === 0
          ? '<p class="ref-lead">No matching modules, functions, types, targets or error codes found.</p>'
          : hits
              .slice(0, 60)
              .map(
                (h) => `
          <a class="ref-item ref-result" href="#${esc(h.jump)}" data-jump="${esc(h.jump)}">
            <div class="ref-sig">${highlightSig(h.sig)} <span class="ref-pill">${esc(h.kind)}</span></div>
            <div class="ref-meta">${esc(h.meta)}</div>
          </a>`
              )
              .join('')
      }
    </div>`;
}

function closeMobileSidebar() {
  const sidebar = document.getElementById('ref-sidebar');
  const toggle = document.getElementById('ref-mobile-toggle');
  if (sidebar && toggle) {
    sidebar.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
  }
}

function updateMobileLabel(view) {
  const lbl = document.getElementById('ref-mobile-label');
  if (!lbl) return;
  const activeBtn = document.querySelector(`.ref-nav-btn[data-view="${CSS.escape(view)}"]`);
  const title = activeBtn ? activeBtn.querySelector('span')?.textContent || activeBtn.textContent : view;
  lbl.textContent = `Section: ${title.trim()}`;
}

function showView(fragment, pushHash = true) {
  const [view, key] = fragment.split('/');
  const search = document.getElementById('ref-search');
  if (pushHash && location.hash !== '#' + fragment) {
    if (search.value) history.replaceState({ query: search.value }, '');
    history.pushState(null, '', '#' + fragment);
  }
  search.value = '';
  ACTIVE_VIEW = view;
  setActiveButton(view);
  updateMobileLabel(view);
  closeMobileSidebar();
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
  bindMainActions();
  const entry = key && document.getElementById(key);
  if (entry && main.contains(entry)) {
    entry.focus({ preventScroll: true });
    entry.scrollIntoView({ block: 'center', behavior: 'instant' });
  } else {
    if (pushHash) main.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

function bindNavButtons() {
  document.querySelectorAll('.ref-nav-btn').forEach((btn) => {
    btn.onclick = () => {
      showView(btn.dataset.view);
    };
  });
}

function bindMainActions() {
  document.querySelectorAll('[data-jump]').forEach((el) => {
    el.onclick = (e) => {
      if (el.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
      e.preventDefault();
      showView(el.dataset.jump);
    };
  });
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = 'Copied!';
      } catch (_) {
        btn.textContent = 'Copy failed';
      }
      setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
    };
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const resp = await fetch('/docs/std-reference.json?v=20261224l');
    if (!resp.ok) throw new Error('Reference unavailable');
    REF_DATA = await resp.json();
  } catch {
    document.getElementById('ref-main').innerHTML = '<p role="alert">Could not load the reference. <a href="">Reload to try again</a></p>';
    return;
  }
  renderSidebar();

  const mobileToggle = document.getElementById('ref-mobile-toggle');
  const sidebar = document.getElementById('ref-sidebar');
  if (mobileToggle && sidebar) {
    mobileToggle.addEventListener('click', () => {
      const next = !sidebar.classList.contains('is-open');
      sidebar.classList.toggle('is-open', next);
      mobileToggle.setAttribute('aria-expanded', String(next));
    });
  }

  const search = document.getElementById('ref-search');
  function updateSearch() {
    closeMobileSidebar();
    const q = search.value.trim();
    if (!q) {
      showView(location.hash.slice(1) || 'overview', false);
      return;
    }
    document.getElementById('ref-main').innerHTML = renderSearchResults(q);
    bindMainActions();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  search.addEventListener('input', () => {
    if (history.state?.query) history.replaceState(null, '');
    updateSearch();
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.querySelector('.ref-result')?.click();
    if (e.key === 'Escape') {
      search.value = '';
      search.dispatchEvent(new Event('input'));
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) && document.activeElement !== search) {
      e.preventDefault();
      search.focus();
      search.select();
    }
  });

  function restoreView() {
    showView(location.hash.slice(1) || 'overview', false);
    if (history.state?.query) {
      search.value = history.state.query;
      updateSearch();
    }
  }
  window.addEventListener('popstate', restoreView);
  restoreView();
});
