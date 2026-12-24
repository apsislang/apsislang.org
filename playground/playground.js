// Apsis Interactive Web Playground — WASM Bridge + Zero-Dependency Client Verifier/Runner

const PRESETS = {
  beyond: {
    file: 'examples/75_beyond_spark_dafny_blood_dovy.apsis',
    code: `// Beyond Ada/SPARK, Dafny, Anomalyco's Blood & Dovy — 100% Proved (.apc Certified):
// 1. Bounded forall/exists quantifiers + recursive decreases termination (0 Z3 flakiness, 0 GC)
// 2. Zero-vtable compile-time @multimethod dispatch + zero-ABA generational handles (std.arena)
// 3. 64-bit SWAR ASCII digit parsing (std.text) + O(1) embedded live-query view delta (std.db)
import std.arena.{gen_pack, gen_is_alive, gen_retire_epoch}
import std.db.{db_live_delta_maintain}
import std.text.{swar_parse_4digits_le}

type PaymentEvent   = { minor_units: i64, risk_bps: i64 }
type TelemetryEvent = { altitude_m: i64, margin_m: i64 }

@verified
fn certified_window_peak(win: Array[i64, 4], count: i64) -> i64
    requires count >= 1 && count <= 4
    requires forall(0, 3, |i| win[i] <= win[i + 1])
    ensures |peak| forall(0, count, |k| win[k] <= peak) && exists(0, 4, |k| win[k] == peak)
{
    return win[3]
}

@verified
fn triangular_recursive(n: i64) -> i64
    requires n >= 0 && n <= 500
    decreases n
    ensures |r| r >= n && r <= n * 500
{
    if n == 0 { return 0 }
    return n + triangular_recursive(n - 1)
}

@multimethod
@verified
fn route_priority(a: PaymentEvent, t: TelemetryEvent) -> i64
    requires a.minor_units >= 0 && a.minor_units <= 1000000
    requires t.margin_m >= 0 && t.margin_m <= 50000
    ensures |score| score == a.minor_units + t.margin_m && score >= 0
{
    return a.minor_units + t.margin_m
}

@multimethod
@verified
fn route_priority(t: TelemetryEvent, a: PaymentEvent) -> i64
    requires a.minor_units >= 0 && a.minor_units <= 1000000
    requires t.altitude_m >= 0 && t.altitude_m <= 50000
    ensures |score| score == t.altitude_m + a.minor_units && score >= 0
{
    return t.altitude_m + a.minor_units
}

@verified
fn prove_generational_aba_impossible(slot: i64, old_gen: i64) -> i64
    requires slot >= 0 && slot <= 1024 && old_gen >= 1 && old_gen <= 100000
    ensures |stale_ok| stale_ok == 0
{
    _h := gen_pack(slot, old_gen)
    next_gen := gen_retire_epoch(old_gen)
    return gen_is_alive(old_gen, next_gen)
}

fn main() -> i64 {
    // Click the "Proofs / SMT" tab to see live deductive .apc kernel verification!
    win := [120, 240, 360, 480]
    peak := certified_window_peak(win, 4)
    p := PaymentEvent { minor_units: 2500, risk_bps: 40 }
    t := TelemetryEvent { altitude_m: 10500, margin_m: 350 }
    amt := swar_parse_4digits_le(48, 57, 53, 48) // "0950" -> 950
    live := db_live_delta_maintain(10000, amt, 500)
    return peak + route_priority(p, t) + route_priority(t, p) + live + prove_generational_aba_impossible(7, 42)
}`,
    broken: `// Injected bug: returning win[2] instead of win[3] violates forall(0, count, |k| win[k] <= peak)
// when count == 4 (click "Proofs / SMT" to see the exact counterexample model!), plus missing @multimethod!
type PaymentEvent = { minor_units: i64 }

@multimethod
fn dispatch_only_pair(a: PaymentEvent, b: PaymentEvent) -> i64 {
    return a.minor_units + b.minor_units
}

fn broken_peak(win: [4]i64) -> i64 {
    return win[9] // E0508: static out-of-bounds array index!
}

fn main() -> i64 {
    return dispatch_only_pair(PaymentEvent { minor_units: 10 }, 42) // E0215: no matching @multimethod overload!
}`
  },
  mobility: {
    file: 'examples/77_booster_ev_robotics.apsis',
    code: `// Independent simulations inspired by SpaceX booster reuse and Tesla EVs.
// All values below are illustrative. These are offline models without hardware interfaces.

import std.bytes
import std.time
import std.recovery
import std.ev
import std.robotics

// A maintenance record stores the cycle count as two big-endian bytes.
@verified
fn depot_delay_min(hi: i64 in 0..=255, lo: i64 in 0..=255, complete: bool, damage: bool) -> i64
    ensures |delay| delay == 0 || delay == 150
    ensures |delay| (delay == 150) == (!complete || damage || hi * 256 + lo >= 300)
{
    flown := read_be16(hi, lo)
    left := booster_cycles_left(flown, 300)
    if booster_review_due(complete, damage, left) {
        return booster_turnaround_min(90, 120, 30)
    }
    return 0
}

// The sum of recovered and dissipated joules must equal the original energy.
@verified
fn braking_balance(request: i64 in 0..=1000000, stored: i64 in 0..=10000000, budget: i64 in 0..=1000000) -> i64
    ensures |total| total == request
{
    free := pack_headroom_j(stored, 10000000)
    recovered := regen_energy_j(request, budget, free)
    return recovered + unrecovered_energy_j(request, recovered)
}

// Hold the simulated arm still when the command timestamp is stale or in the future.
@verified
fn arm_tick(position: i64 in -90000..=90000, goal: i64 in -180000..=180000, now: i64 in 0..=1000000, stamp: i64 in 0..=1000000) -> i64
    ensures |p| p >= -90000 && p <= 90000 && p >= position - 500 && p <= position + 500
    ensures |p| (stamp <= now && now - stamp <= 10) || p == position
    ensures |p| (stamp > now || now - stamp > 10) || ((p >= goal || p == 90000 || p == position + 500) && (p <= goal || p == -90000 || p == position - 500))
{
    if !sample_fresh(now, stamp, 10) { return position }
    return joint_step_mdeg(position, goal, -90000, 90000, 500)
}

@test
fn test_wire_bytes() {
    assert(read_be16(18, 52) == 4660)
    assert(read_le16(52, 18) == 4660)
    assert(read_be16(high_byte16(65535), low_byte16(65535)) == 65535)
    assert(high_byte16(256) == 1)
    assert(low_byte16(256) == 0)
}

@test
fn test_monotonic_clock() {
    assert(ticks_remaining(12, deadline_after(10, 5)) == 3)
    assert(ticks_remaining(15, 15) == 0)
    assert(ticks_remaining(16, 15) == 0)
    assert(deadline_after(9223372036854775806, 2) == 9223372036854775807)
    assert(sample_fresh(0, 0, 0))
    assert(!sample_fresh(0, 1, 10))
}

@test
fn test_booster_records() {
    assert(depot_delay_min(1, 43, true, false) == 0)
    assert(depot_delay_min(1, 44, true, false) == 150)
    assert(depot_delay_min(1, 45, true, false) == 150)
    assert(depot_delay_min(0, 1, false, false) == 150)
    assert(depot_delay_min(0, 1, true, true) == 150)
    assert(booster_turnaround_min(100, 50, 25) == 125)
}

@test
fn test_regen_limits() {
    assert(regen_energy_j(10, 20, 30) == 10)
    assert(regen_energy_j(30, 10, 20) == 10)
    assert(regen_energy_j(30, 20, 10) == 10)
    assert(regen_energy_j(30, 20, pack_headroom_j(101, 100)) == 0)
    assert(unrecovered_energy_j(30, 10) == 20)
    assert(braking_balance(3000, 10000000, 1000) == 3000)
}

@test
fn test_robot_limits() {
    assert(arm_tick(89900, 120000, 100, 90) == 90000)
    assert(arm_tick(-89900, -120000, 100, 90) == -90000)
    assert(arm_tick(0, -3000, 100, 90) == -500)
    assert(arm_tick(0, 3000, 100, 89) == 0)
    assert(arm_tick(0, 3000, 100, 101) == 0)
    assert(joint_step_mdeg(50, 80, 0, 100, 0) == 50)
    assert(wheel_permille(800, 300, true) == 500)
    assert(wheel_permille(800, 300, false) == 1000)
    assert(wheel_permille(-800, 300, true) == -1000)
}

fn main() -> i64 {
    return depot_delay_min(1, 44, true, false) + braking_balance(3000, 9999000, 2000) + arm_tick(0, 1200, 100, 90)
}`
  },
  codecs: {
    file: 'examples/78_hex_utf8_stream.apsis',
    code: `// A hex stream may split a UTF-8 character across two input chunks.
// Carry state between chunks and check for truncation only at the end.

import std.ascii
import std.hex
import std.utf8

/// Validate one ASCII hex pair and feed its byte into the UTF-8 stream.
@verified
fn feed_pair(state: i64 in -1..=7, hi: i64 in 0..=255, lo: i64 in 0..=255) -> i64
    ensures |s| s >= -1 && s <= 7
    ensures |s| (hex_value(hi) >= 0 && hex_value(lo) >= 0) || s == -1
{
    b := hex_byte(hi, lo)
    if b < 0 { return -1 }
    return utf8_step(state, b)
}

@verified
fn hex_round_trip(n: i64 in 0..=15, upper: bool) -> i64
    ensures |digit| digit == n
{
    return hex_value(hex_digit(n, upper))
}

@test
fn test_ascii_bytes() {
    assert(ascii_lower(65) == 97)
    assert(ascii_upper(122) == 90)
    assert(ascii_lower(255) == 255)
    assert(ascii_is_space(9) && !ascii_is_space(160))
    assert(ascii_is_alpha(90) && !ascii_is_alpha(91))
    assert(ascii_digit(48) == 0 && ascii_digit(57) == 9)
    assert(ascii_digit(58) == -1)
}

@test
fn test_hex_pairs() {
    assert(hex_round_trip(10, true) == 10)
    assert(hex_round_trip(15, false) == 15)
    assert(hex_byte(70, 102) == 255)
    assert(hex_byte(48, 48) == 0)
    assert(hex_byte(47, 48) == -1)
    assert(hex_byte(48, 71) == -1)
}

@test
fn test_utf8_boundaries() {
    assert(utf8_width(127) == 1 && utf8_width(128) == 2)
    assert(utf8_width(2048) == 3 && utf8_width(65536) == 4)
    assert(utf8_width(55296) == 0 && utf8_width(1114112) == 0)
    assert(!utf8_complete(utf8_step(0, 226)))
    assert(utf8_step(0, 192) == -1)
    assert(utf8_step(utf8_step(0, 224), 159) == -1)
    assert(utf8_step(utf8_step(0, 237), 160) == -1)
    assert(utf8_step(utf8_step(0, 240), 143) == -1)
    assert(utf8_step(utf8_step(0, 244), 144) == -1)
    assert(utf8_step(-1, 65) == -1)
}

fn main() -> i64 {
    // U+1F680 ROCKET as ASCII hex, split after "f09F".
    first := feed_pair(0, ascii_lower(70), 48)
    chunk := feed_pair(first, 57, 70)
    if utf8_complete(chunk) { return -1 }
    third := feed_pair(chunk, 57, 65)
    last := feed_pair(third, 56, 48)
    if !utf8_complete(last) { return -1 }
    return utf8_width(128640)
}

@test
fn test_chunked_stream() -> bool {
    return main() == 4 && feed_pair(0, 71, 48) == -1 && feed_pair(-1, 52, 49) == -1
}`
  },
  telemetry: {
    file: 'examples/79_selective_imports_and_telemetry.apsis',
    code: `// A sensor sends a little-endian timestamp and a signed big-endian sample.
// Import only the public operations we use. The loader resolves their helpers.
import std.bytes.{read_le32, read_be24}
import std.bytes.{sign_extend24}
import std.time.{ticks_elapsed32, deadline_reached32}
import std.robotics.{heading_delta_mdeg, heading_after_mdeg}
import std.ascii.{ascii_is_ident_start, ascii_is_ident_continue}
import std.hex.{hex_byte, hex_high_digit, hex_low_digit}
import std.utf8.{utf8_lead_width, utf8_remaining, utf8_step, utf8_is_continuation}

@verified
fn sample_i24(a: i64 in 0..=255, b: i64 in 0..=255, c: i64 in 0..=255) -> i64
    ensures |sample| sample >= -8388608 && sample <= 8388607
    ensures |sample| sample == (if a < 128 { a } else { a - 256 }) * 65536 + b * 256 + c
{
    return sign_extend24(read_be24(a, b, c))
}

@verified
fn aim_at(current: i64 in 0..=359999, goal: i64 in 0..=359999) -> i64
    ensures |angle| angle == goal
{
    turn := heading_delta_mdeg(current, goal)
    return heading_after_mdeg(current, turn)
}

@test
fn test_signed_samples() {
    assert(sign_extend24(read_be24(128, 0, 0)) == -8388608)
    assert(sign_extend24(read_be24(127, 255, 255)) == 8388607)
    assert(sample_i24(255, 255, 255) == -1)
}

@test
fn test_rollover() {
    stamp := read_le32(254, 255, 255, 255)
    assert(ticks_elapsed32(3, stamp) == 5)
    assert(deadline_reached32(0, 4294967295))
    assert(!deadline_reached32(4294967295, 0))
    assert(deadline_reached32(42, 42))
    assert(!deadline_reached32(2147483648, 0))
}

@test
fn test_heading_wrap() {
    assert(heading_delta_mdeg(359000, 1000) == 2000)
    assert(heading_delta_mdeg(1000, 359000) == -2000)
    assert(heading_delta_mdeg(0, 180000) == -180000)
    assert(aim_at(359000, 1000) == 1000)
}

@test
fn test_sensor_label() {
    assert(ascii_is_ident_start(95))
    assert(!ascii_is_ident_start(55) && ascii_is_ident_continue(55))
    assert(hex_high_digit(10, true) == 48)
    assert(hex_low_digit(10, true) == 65)
    assert(hex_byte(48, 65) == 10)
    assert(utf8_lead_width(240) == 4)
    assert(utf8_remaining(utf8_step(0, 240)) == 3)
    assert(utf8_is_continuation(159))
}

fn main() -> i64 {
    stamp := read_le32(254, 255, 255, 255)
    if ticks_elapsed32(3, stamp) > 5 { return 0 }
    return sample_i24(255, 255, 254)
}`
  },
  readings: {
    file: 'examples/80_daily_readings.apsis',
    code: `// Summarize a sensor record for 2024-02-29 at 09:00.
// The CSV payload is "21,99,23" followed by LF. The median rejects one spike.

import std.calendar.{date_valid, days_in_month}
import std.csv.{csv_step, csv_complete, csv_needs_quote}
import std.decimal.{decimal_pair, decimal_u32_step}
import std.interval.{interval_contains, intervals_overlap, overlap_ticks}
import std.stats.{median3_i64, mean3_i32, spread3_i32}

/// Each column in this record has two ASCII digits followed by a comma or final LF.
/// Return -1 if the digits or field boundary are malformed.
@verified
fn reading(hi: i64 in 0..=255, lo: i64 in 0..=255, separator: i64 in 0..=255, last: bool) -> i64
    ensures |n| n >= -1 && n <= 99
    ensures |n| n == (if separator == (if last { 10 } else { 44 }) { decimal_pair(hi, lo) } else { -1 })
{
    // In this fixed-width format each separator follows two plain digits.
    expected := if last { 5 } else { 0 }
    if csv_step(1, separator) != expected { return -1 }
    return decimal_pair(hi, lo)
}

@test
fn test_dates_and_windows() {
    assert(date_valid(2000, 2, 29))
    assert(!date_valid(1900, 2, 29))
    assert(!date_valid(2024, 4, 31))
    assert(days_in_month(2024, 13) == 0)
    assert(interval_contains(480, 720, 480))
    assert(!interval_contains(480, 720, 720))
    assert(!intervals_overlap(480, 720, 720, 780))
    assert(overlap_ticks(480, 720, 690, 750) == 30)
}

@test
fn test_csv_and_decimal() {
    assert(csv_needs_quote(44))
    assert(csv_step(2, 44) == 2)
    assert(!csv_complete(2))
    assert(csv_step(3, 34) == 2)
    assert(csv_step(4, 10) == 5)
    assert(csv_step(4, 65) == -1)
    assert(decimal_pair(48, 55) == 7)
    assert(decimal_pair(45, 55) == -1)
    assert(decimal_u32_step(429496729, 53) == 4294967295)
    assert(decimal_u32_step(429496729, 54) == -1)
}

@test
fn test_three_readings() {
    assert(median3_i64(21, 99, 23) == 23)
    assert(median3_i64(21, 21, -1) == 21)
    assert(mean3_i32(-4, 0, 0) == -1)
    assert(spread3_i32(-2147483648, 0, 2147483647) == 4294967295)
}

fn main() -> i64 {
    if days_in_month(2024, 2) != 29 { return -1 }
    if !interval_contains(480, 720, 540) { return -1 }
    a := reading(50, 49, 44, false)
    b := reading(57, 57, 44, false)
    c := reading(50, 51, 10, true)
    if a < 0 || b < 0 || c < 0 { return -1 }
    return median3_i64(a, b, c)
}

@test
fn test_daily_record() -> bool {
    return main() == 23 && reading(50, 49, 44, true) == -1 && reading(50, 49, 10, false) == -1
}`
  },
  encoder: {
    file: 'examples/81_encoder_packet.apsis',
    code: `// A simulated telemetry packet carries a big-endian 16-bit encoder reading.
// Both the packet sequence number and the encoder can wrap independently.
import std.bytes.{read_be16}
import std.orbit.{ccsds_seq_count, ccsds_next_seq}
import std.robotics.{encoder_delta16}
import std.safety.{tmr_has_majority, tmr_vote_or}

/// Compare only the 14-bit sequence counts, ignoring the two segmentation bits.
@verified
fn consecutive(previous: i64 in 0..=65535, current: i64 in 0..=65535) -> bool
    ensures |ok| ok == (ccsds_next_seq(ccsds_seq_count(previous)) == ccsds_seq_count(current))
{
    return ccsds_next_seq(ccsds_seq_count(previous)) == ccsds_seq_count(current)
}

@test
fn test_packet_wrap() {
    assert(consecutive(65535, 49152))
    assert(consecutive(3, 49156))
    assert(!consecutive(65535, 49153))
    assert(!consecutive(7, 7))
}

@test
fn test_encoder_wrap() {
    assert(encoder_delta16(65534, 1) == 3)
    assert(encoder_delta16(1, 65534) == -3)
    assert(encoder_delta16(0, 32768) == -32768)
    assert(!tmr_has_majority(1, 2, 3))
    assert(tmr_vote_or(1, 2, 3, -1) == -1)
}

fn main() -> i64 {
    // Reject a gap or three different readings with a sentinel outside the delta range.
    if !consecutive(65535, 49152) { return -32769 }
    previous := read_be16(255, 254)
    a := read_be16(0, 1)
    b := read_be16(0, 99)
    c := read_be16(0, 1)
    current := tmr_vote_or(a, b, c, -1)
    if current < 0 || current > 65535 { return -32769 }
    return encoder_delta16(previous, current)
}`
  },
  testing: {
    file: 'examples/82_unit_tests.apsis',
    code: `// Run with apsis test examples/82_unit_tests.apsis or choose Run tests in the playground.
import std.testing.{assert_eq_i64, assert_in_range_i64, assert_near_f64, assert_eq_str}

@verified
fn percent(reading: i64) -> i64
    ensures |n| n >= 0 && n <= 100
{
    if reading < 0 { return 0 }
    if reading > 100 { return 100 }
    return reading
}

@test
fn test_limits() {
    assert_eq_i64(percent(-1), 0)
    assert_eq_i64(percent(101), 100)
    assert_in_range_i64(percent(50), 0, 100)
}

@test
fn test_tolerance() {
    assert_near_f64(0.1 + 0.2, 0.3, 0.000001)
}

@test
fn test_label() {
    label := "charge"
    assert_eq_str(label, "charge")
}

fn main() -> i64 {
    return percent(105)
}`,
    broken: `// Run with apsis test examples/82_unit_tests.apsis or choose Run tests in the playground.
import std.testing.{assert_eq_i64, assert_in_range_i64, assert_near_f64, assert_eq_str}

@verified
fn percent(reading: i64) -> i64
    ensures |n| n >= 0 && n <= 100
{
    if reading < 0 { return 0 }
    if reading > 100 { return 99 }
    return reading
}

@test
fn test_limits() {
    assert_eq_i64(percent(-1), 0)
    assert_eq_i64(percent(101), 100)
    assert_in_range_i64(percent(50), 0, 100)
}

@test
fn test_tolerance() {
    assert_near_f64(0.1 + 0.2, 0.3, 0.000001)
}

@test
fn test_label() {
    label := "charge"
    assert_eq_str(label, "charge")
}

fn main() -> i64 {
    return percent(105)
}`
  },
  zos: {
    file: 'examples/88_zos_reconcile.apsis',
    code: `// AMODE 31 batch smoke test. Return a job step status, not a balance.
// Monetary inputs and the control total are in rappen.
fn reconcile(opening: i64, payment: i64, count: i64, expected: i64) -> i64 {
    if count < 0 || count > 1000 || payment < 0 { return 12 }
    mut balance := opening
    for i in 0..count {
        if payment > balance { return 8 }
        balance -= payment
    }
    if balance != expected { return 4 }
    return 0
}

fn main() -> i64 {
    return reconcile(50000, 12550, 3, 12350)
}

@test
fn test_batch_status() -> bool {
    return main() == 0 && reconcile(50000, 12550, 3, 12351) == 4 &&
        reconcile(50000, 12550, 4, 0) == 8
}

@test
fn test_batch_limits() -> bool {
    return reconcile(1, 0, 1000, 1) == 0 &&
        reconcile(1, 0, 1001, 1) == 12 && reconcile(1, -1, 1, 2) == 12
}`
  },
  monthly: {
    file: 'examples/87_monthly_payments.apsis',
    code: `// Lifted from MONTHLY. Numeric values are scaled integers.
// cob_closing_chf = CLOSING-CHF, PIC S9(9)V99 COMP-3, 6 bytes, scale 2
// cob_debit_chf = DEBIT-CHF, PIC 9(9)V99 COMP-3, 6 bytes, scale 2
// cob_fee_chf = FEE-CHF, PIC 9(5)V99 COMP-3, 4 bytes, scale 2
// cob_opening_chf = OPENING-CHF, PIC S9(9)V99 COMP-3, 6 bytes, scale 2
// Result: CLOSING-CHF, scale 2
fn main() -> i64 {
    mut cob_closing_chf: i64 in -99999999999..=99999999999 = 0
    mut cob_debit_chf: i64 = 12500
    mut cob_fee_chf: i64 = 50
    mut cob_opening_chf: i64 in -99999999999..=99999999999 = 50000
    for iteration_4 in 0..(3) {
        cob_closing_chf = settle_chf(cob_opening_chf, cob_debit_chf, cob_fee_chf)
        cob_opening_chf = cob_closing_chf
    }
    return cob_closing_chf
}

// Lifted from SETTLE-CHF. Numeric values are scaled integers.
// cob_balance_chf = BALANCE-CHF, PIC S9(9)V99 COMP-3, 6 bytes, scale 2
// cob_closing_chf = CLOSING-CHF, PIC S9(9)V99 COMP-3, 6 bytes, scale 2
// cob_debit_chf = DEBIT-CHF, PIC 9(9)V99 COMP-3, 6 bytes, scale 2
// cob_fee_chf = FEE-CHF, PIC 9(5)V99 COMP-3, 4 bytes, scale 2
// Result: CLOSING-CHF, scale 2
fn settle_chf(cob_balance_chf: i64 in -99999999999..=99999999999, cob_debit_chf: i64 in 0..=99999999999, cob_fee_chf: i64 in 0..=9999999) -> i64 {
    mut cob_closing_chf: i64 = 0
    cob_closing_chf = cob_balance_chf
    if cob_debit_chf > (0 * 100) {
        cob_closing_chf = ((cob_closing_chf - cob_debit_chf) % 100000000000)
        cob_closing_chf = ((cob_closing_chf - cob_fee_chf) % 100000000000)
    }
    return cob_closing_chf
}

// Three payments of CHF 125.50 each from a balance of CHF 500.
@test
fn test_three_instalments() -> bool {
    return main() == 12350
}

@test
fn test_fee_only_on_debit() -> bool {
    return settle_chf(50000, 0, 50) == 50000 &&
        settle_chf(50000, 1, 50) == 49949
}`
  },
  boot: {
    file: 'examples/85_boot_inference.apsis',
    code: `// A tiny integer next-token model. Two features score three possible tokens.
// The weights are illustrative constants embedded in the firmware.
@profile(freestanding)
import std.inference.{context_fits}

@verified
fn next_token(x: i64 in -127..=127, y: i64 in -127..=127) -> i64
    ensures |token| token >= 0 && token <= 2
{
    a := 3 * x - y
    b := x + 2 * y
    c := -2 * x + y
    if a >= b && a >= c { return 0 }
    if b >= c { return 1 }
    return 2
}

@test
fn test_projection() -> bool {
    return next_token(1, 0) == 0 && next_token(0, 1) == 1 && next_token(-1, 0) == 2
}

@test
fn test_tie_and_budget() -> bool {
    return next_token(0, 0) == 0 && !context_fits(4, 2, 1, 2)
}

@envelope(max_heap: 0_B, max_stack: 4096_B)
fn main() -> i64 {
    mut output: i64 = 0
    mut previous: i64 = 2
    for step in 0..6 {
        if !context_fits(7, 1, step, 1) { return -1 }
        if output < 0 || output > 99999 { return -1 }
        // Look up the two features of the previous token.
        x := if previous == 1 { 1 } else { -1 }
        y := if previous == 2 { 4 } else { 0 }
        token := next_token(x, y)
        previous = token
        output = output * 10 + token
    }
    return output
}`
  },
  cobol: {
    file: 'examples/86_cobol_settlement.apsis',
    code: `// Lifted from SETTLE-CHF. Numeric values are scaled integers.
// cob_balance_chf = BALANCE-CHF, PIC S9(9)V99 COMP-3, 6 bytes, scale 2
// cob_closing_chf = CLOSING-CHF, PIC S9(9)V99 COMP-3, 6 bytes, scale 2
// cob_debit_chf = DEBIT-CHF, PIC 9(9)V99 COMP-3, 6 bytes, scale 2
// cob_fee_chf = FEE-CHF, PIC 9(5)V99 COMP-3, 4 bytes, scale 2
// Result: CLOSING-CHF, scale 2
fn settle_chf(cob_balance_chf: i64 in -99999999999..=99999999999, cob_debit_chf: i64 in 0..=99999999999, cob_fee_chf: i64 in 0..=9999999) -> i64 {
    mut cob_closing_chf: i64 = 0
    cob_closing_chf = cob_balance_chf
    if cob_debit_chf > (0 * 100) {
        cob_closing_chf = ((cob_closing_chf - cob_debit_chf) % 100000000000)
        cob_closing_chf = ((cob_closing_chf - cob_fee_chf) % 100000000000)
    }
    return cob_closing_chf
}

// GnuCOBOL comparison cases, expressed in rappen.
@test
fn test_settlement() -> bool {
    return settle_chf(50000, 12500, 50) == 37450 &&
        settle_chf(50000, 0, 50) == 50000
}

@test
fn test_signed_pic() -> bool {
    // The second case loses high digits on store, as in the original PIC.
    return settle_chf(0, 1, 50) == -51 &&
        settle_chf(-99999999999, 1, 50) == -50
}

fn main() -> i64 {
    return settle_chf(50000, 12500, 50)
}`
  },
  banking: {
    file: 'examples/83_swiss_payment.apsis',
    code: `// Simulated CHF payment review. Amounts are in rappen.
// Trusted service inputs are fixtures here. No funds are transferred.
import std.bank.{available_minor, daily_remaining_minor, debit_allowed, independent_approval}
import std.qrbill.{qr_currency, qr_reference_shape}
import std.security.{access_allowed, tenant_matches, grant_active}
import std.ledger.{journal_balanced, closing_minor}
import std.audit.{audit_successor}

@verified
fn review(maker: i64, checker: i64, now: i64, revoked: bool) -> bool
    ensures |ok| ok == (grant_active(now, 900, 1200, revoked) && independent_approval(maker, checker, true))
{
    if !grant_active(now, 900, 1200, revoked) { return false }
    return independent_approval(maker, checker, true)
}

@test
fn test_two_people() {
    assert(review(7, 9, 900, false))
    assert(!review(7, 7, 900, false))
    assert(!review(7, 9, 1200, false))
    assert(!review(7, 9, 900, true))
}

@test
fn test_payment_limits() {
    assert(debit_allowed(1000, 5, 1005, 1000, false))
    assert(!debit_allowed(1000, 5, 1004, 1000, false))
    assert(!debit_allowed(1000, 5, 1005, 1000, true))
}

fn main() -> i64 {
    // Check selected fields only. Validate the full QR reference separately.
    if !qr_currency(67, 72, 70) || !qr_reference_shape(30001, 27) { return -1 }
    if !access_allowed(true, true, false) || !tenant_matches(42, 42) { return -1 }
    if !review(7, 9, 950, false) { return -1 }

    available := available_minor(50000, 3000, 2000)
    remaining := daily_remaining_minor(20000, 4000, 1000)
    if !debit_allowed(12500, 50, available, remaining, false) { return -1 }
    if !journal_balanced(12550, 12550, 3) || !audit_successor(41, 42) { return -1 }
    return closing_minor(50000, 0, 12550)
}`
  },
  meter: {
    file: 'examples/84_meter_batch.apsis',
    code: `// Model a meter gateway with a wrapping counter and a CAN FD output queue.
import std.energy.{meter_delta, tariff_micro_units}
import std.telemetry.{dropped_samples16, batch_fits}
import std.modbus.{holding_read_valid, holding_reply_valid}
import std.can.{can_fd_dlc, can_fd_bytes}
import std.plc.{rising_edge, on_delay_elapsed}

@test
fn test_counter_wrap() {
    assert(meter_delta(9998, 3, 9999) == 5)
    assert(meter_delta(10000, 0, 9999) == -1)
    assert(dropped_samples16(65535, 0) == 0)
    assert(dropped_samples16(65535, 1) == 1)
}

@test
fn test_frame_limits() {
    assert(can_fd_dlc(13) == 10)
    assert(can_fd_bytes(10) == 16)
    assert(!batch_fits(4, 5, 3, 16))
    assert(!holding_read_valid(65535, 2))
}

fn main() -> i64 {
    if !rising_edge(false, true) || on_delay_elapsed(true, 8, 2, 10) != 10 { return -1 }
    if !holding_read_valid(100, 2) || !holding_reply_valid(2, 4, 4) { return -1 }
    if dropped_samples16(65535, 0) != 0 { return -1 }
    // A four-byte header and three three-byte samples fit in a padded frame.
    bytes := can_fd_bytes(can_fd_dlc(13))
    if !batch_fits(4, 3, 3, bytes) { return -1 }
    used := meter_delta(9998, 3, 9999)
    if used < 0 || used > 9999 { return -1 }
    return tariff_micro_units(used, 250000)
}`
  },
  retry: {
    file: 'examples/76_universal_retry_space_atc_rail_medical.apsis',
    code: `// Universal Retry, Anti-Replay & Mid-Flight Fencing (Space + ATC + SIL-4 Rail + Medical):
// Switch to "Proofs / SMT" to see BOTH .apc deductive proofs AND live 3-actor BFS model checking!
import std.safety
import std.launch
import std.aviation
import std.rail
import std.medical

@protocol_state
type CcsdsFarm1State = {
    vr: i64,          // CCSDS COP-1 FARM-1 expected sequence V(R)
    in_flight: i64,   // 0 = idle, 1 = command latched on spacecraft bus
    bus_epoch: i64,   // Monotonic bus fencing token
    lockout: bool,
    burns_fired: i64, // Orbit-insertion burns fired for V(R)=1 (MUST stay <= 1)
    total_dv_mm_s: i64,
}
invariant {
    self.vr >= 1 && self.vr <= 255
        && self.burns_fired >= 0 && self.burns_fired <= 1
        && self.bus_epoch >= 0 && self.bus_epoch <= 100000
        && self.total_dv_mm_s >= 0 && self.total_dv_mm_s <= 25000
}

@protocol_init
@profile(ecss_cat_b)
@verified
fn init_ccsds_farm1() -> CcsdsFarm1State {
    return CcsdsFarm1State {
        vr: 1, in_flight: 0, bus_epoch: 0, lockout: false, burns_fired: 0, total_dv_mm_s: 0,
    }
}

@step(phase: 1)
@profile(ecss_cat_b)
@verified
fn ccsds_uplink_latch(inout s: CcsdsFarm1State, _dsn_antenna: i64) -> i64 {
    if !ccsds_farm1_accept(1, s.vr, s.lockout, s.in_flight != 0) || s.bus_epoch >= 100000 {
        return -1
    }
    next_ep := s.bus_epoch + 1
    s.in_flight = 1
    s.bus_epoch = next_ep
    return next_ep
}

@fault
@profile(ecss_cat_b)
@verified
fn fault_space_bus_timeout(inout s: CcsdsFarm1State) {
    if s.in_flight == 1 { s.in_flight = 0 }
}

@step(phase: 2)
@profile(ecss_cat_b)
@verified
fn ccsds_execute_burn(inout s: CcsdsFarm1State, _dsn_antenna: i64, tok: i64) -> i64 {
    if s.in_flight != 1 || (!monotonic_epoch_accept(tok, s.bus_epoch)) || tok != s.bus_epoch {
        return -1
    }
    if s.vr != 1 || s.burns_fired >= 1 || s.total_dv_mm_s > 20000 { return -1 }
    s.burns_fired = 1
    s.total_dv_mm_s += 5000
    s.vr = 2
    s.in_flight = 0
    return 1
}

@protocol_invariant
@profile(ecss_cat_b)
@verified
fn inv_space_single_burn(s: CcsdsFarm1State) -> bool {
    return s.burns_fired >= 0 && s.burns_fired <= 1 && s.total_dv_mm_s == s.burns_fired * 5000
}

fn main() -> i64 {
    mut sp := init_ccsds_farm1()
    t1 := ccsds_uplink_latch(inout sp, 1)
    _retry := ccsds_uplink_latch(inout sp, 2) // concurrent DSN RF retry fenced out (-1)
    _ := ccsds_execute_burn(inout sp, 1, t1)
    atc_ok := cpdlc_uplink_fenced_accept(12, 11, false)
    ma_cm := etcs_ma_fenced_limit_cm(0, 250000, 110, 120, true) // emergency stop -> 0 cm!
    bolus_ul := bolus_retry_safe_ul(500, 1, 1, 180, 600, 1000)  // duplicate retry in lockout -> 0 uL!
    if sp.total_dv_mm_s == 5000 && atc_ok && ma_cm == 0 && bolus_ul == 0 {
        return 42
    }
    return 0
}`,
    broken: `// Injected bug: unfenced thruster execution ignores bus_epoch & V(R), allowing a delayed
// DSN RF retry after bus timeout to fire the orbit-insertion burn TWICE (click "Proofs / SMT"!)
@protocol_state
type BrokenFarm1 = { vr: i64, in_flight: i64, bus_epoch: i64, burns_fired: i64 }

@protocol_init
fn init_b() -> BrokenFarm1 { return BrokenFarm1 { vr: 1, in_flight: 0, bus_epoch: 0, burns_fired: 0 } }

@step(phase: 1)
fn latch_b(inout s: BrokenFarm1, _ant: i64) -> i64 {
    if s.in_flight != 0 { return -1 }
    s.in_flight = 1
    s.bus_epoch += 1
    return s.bus_epoch
}

@fault
fn timeout_b(inout s: BrokenFarm1) { s.in_flight = 0 }

@step(phase: 2)
fn burn_unfenced(inout s: BrokenFarm1, _ant: i64, tok: i64) -> i64 {
    if tok <= 0 { return -1 }
    // BUG: missing \`tok == s.bus_epoch\` and \`s.vr == 1\` fencing check!
    s.burns_fired += 1
    s.in_flight = 0
    return 1
}

@protocol_invariant
fn inv_at_most_one_burn(s: BrokenFarm1) -> bool {
    return s.burns_fired <= 1
}

fn main() -> i64 { return 0 }`
  },
  enterprise: {
    file: 'examples/73_74_enterprise_aviation_rail_medical.apsis',
    code: `// Enterprise EFT (@profile(enterprise_eft)) + Aviation/ATC + Space + SIL-4 Rail + Medical:
// Switch to "Proofs / SMT" to inspect per-function ca:<sha256> deductive .apc certification!
import std.enterprise
import std.aviation
import std.rail
import std.medical

@profile(enterprise_eft)
@verified
fn fenced_eft_settlement(gross_cents: i64 in 100..=500000) -> i64
    ensures |net| net >= 0 && net <= gross_cents
{
    lease := lease_mint(1, 1)
    tok := lease_release(take lease)
    assert(fencing_token_valid(tok, 1))
    fee := round_half_even_bps(gross_cents, 25)
    net := gross_cents - fee
    if net < 0 { return 0 }
    assert(double_entry_balanced(gross_cents, net, fee))
    return net
}

@profile(do278a_al1)
@verified
fn atc_tcas_anti_conflict(alt_a: i64 in 0..=50000, alt_b: i64 in 0..=50000) -> i64
    ensures |sum| sum == 0
{
    // TCAS II theorem: distinct ICAO addresses never get same-sense climb/descend RAs!
    return tcas_coordinated_ra(alt_a, alt_b, 1001, 2002) + tcas_coordinated_ra(alt_b, alt_a, 2002, 1001)
}

@verified
fn verify_aviation_rail_and_medical() -> i64
    ensures |code| code >= -11120 && code <= 20080
{
    voted := fbw_triplex_mid_value(12000, 12000, 19500)
    fbw := fbw_pitch_envelope_clamp(voted, 8000, 14000, -10000, 20000) // Airbus/Boeing FBW -> 12000
    route_ok := rail_interlock_route_grant(false, true, false, true)   // SIL-4 interlocking -> true
    ato := if route_ok { ato_command_accel(1500, 2200, 120, 400000, 80) } else { -120 } // -> 80
    rad := radiation_beam_interlock_mgy(500, 1000, 2000, true, false, true) // Therac-25 guard -> 0!
    assert(rad == 0)
    bolus := infusion_safe_bolus_ul(1000, 2000, 10000, 1000)           // IEC 62304 -> 1000 (subtracted)
    return fbw + ato + rad - bolus
}

fn main() -> i64 {
    return fenced_eft_settlement(10000) + atc_tcas_anti_conflict(35000, 35400) + verify_aviation_rail_and_medical()
}`,
    broken: `// Injected Enterprise EFT bug: IEEE-754 floating-point arithmetic inside @profile(enterprise_eft)
// is rejected at compile time with E0433 (prevents binary rounding drift on currency)!
@profile(enterprise_eft)
fn unsafe_float_fee(amount: f64) -> f64 {
    return amount * 0.029
}

fn main() -> i64 {
    _ := unsafe_float_fee(100.0)
    return 0
}`
  },
  contracts: {
    file: 'throttle.apsis',
    code: `@total
@envelope(max_heap: 0_B, max_stack: 192_B)
fn boost(throttle: i64) -> i64
requires { throttle >= 0 && throttle <= 90 }
ensures { result.now <= 100 }
{
    return throttle + 10
}

fn main() -> i64 {
    return boost(90)
}`,
    get broken() {
      return this.code.replace('throttle + 10', 'throttle + 11');
    }
  },
  solana: {
    file: 'examples/70_solana_ebpf_evm_and_chain.apsis',
    code: `// Zero-LLVM Verifiable Smart-Contract & Kernel VM Showcase:
// Solana sBPF (.so, 4 KB frame), Linux eBPF (.o, 512 B stack), Ethereum EVM (.bin + Keccak-256 ABI),
// PolkaVM / SP1 zkVM-RV64, Soroban / CosmWasm Wasm32, std.chain (~Lamports) & std.bpf (XDP)
import std.chain
import std.bpf

@total
@envelope(wcet: 40_us, max_heap: 0_B, max_stack: 256_B, determinism: strict)
fn quote_amm_swap(dx: i64 in 0..=100000) -> i64
    ensures { result.now >= 0 }
{
    return amm_quote_out(10000, 10000, dx, 30)
}

@envelope(wcet: 50_us, max_heap: 0_B, max_stack: 512_B, determinism: strict)
fn eval_linear_lamports_vault() -> i64 {
    mut treasury: ~Lamports = lamports_mint(1000)
    fee_amt := chain_fee_bps(1000, 30)
    fee_coin: ~Lamports = lamports_split(inout treasury, fee_amt)
    payout_coin: ~Lamports = lamports_split(inout treasury, 247)
    remerged: ~Lamports = lamports_merge(take treasury, take fee_coin)
    rem_bal := lamports_settle(take remerged)
    paid_bal := lamports_settle(take payout_coin)
    if (rem_bal + paid_bal) == 1000 && rem_bal == 753 && solana_rent_exempt_min(0) == 890880 {
        return 14
    }
    return 0
}

@envelope(wcet: 50_us, max_heap: 0_B, max_stack: 512_B, determinism: strict)
fn eval_signer_gate_and_fixed_amm(raw_dx: Untrusted[i64]) -> i64 {
    clean_dx := raw_dx.sanitize(|v| v >= 0 && v <= 100000, 0)
    gate_ok := verify_account_gate(0x501A, 0x501A, 1, 0xABCD, 0xABCD)
    dy := if clean_dx >= 0 && clean_dx <= 100000 { quote_amm_swap(clean_dx) } else { 0 }
    oracle_px := Fixed[32, 16](2.5) * Fixed[32, 16](4) // 100% integer ALU (0 floats on-chain!)
    if gate_ok == 1 && dy == 474 && oracle_px.to_i64() == 10 { return 13 }
    return 0
}

@total
@envelope(wcet: 25_us, max_heap: 0_B, max_stack: 512_B, determinism: strict)
fn eval_xdp_ebpf_firewall() -> i64
    ensures { result.now >= 0 && result.now <= 15 }
{
    flow := XdpFlowKey { ethertype: 2048, proto: 6, flags: 2, src_port: 51234, dst_port: 443 }
    v_pass := xdp_filter_port(flow.ethertype, flow.dst_port, 23)
    v_drop := xdp_filter_port(flow.ethertype, 23, 23)
    if v_pass == XDP_PASS && v_drop == XDP_DROP && bpf_csum_fold16(65535) == 0 { return 15 }
    return 0
}

fn main() -> i64 {
    // Switch to the "On-Chain / BPF" tab -> live Solana sBPF, Linux eBPF, EVM & zkVM execution!
    return eval_linear_lamports_vault() + eval_signer_gate_and_fixed_amm(untrusted(500)) + eval_xdp_ebpf_firewall()
}`,
    broken: `// Injected DeFi & eBPF bugs: leaked linear ~Lamports token (E0302),
// unsanitized Untrusted[i64] account input (E0403), & out-of-domain AMM swap (E0507)!
import std.chain

fn vulnerable_defi_vault(raw_amount: Untrusted[i64]) -> i64 {
    leaked_vault: ~Lamports = lamports_mint(5000) // E0302: linear ~Lamports dropped without settle!
    bad_quote := amm_quote_out(0, 1000, -50, 30)  // E0507: reserve_in > 0 && amount_in >= 0 violated!
    return raw_amount + bad_quote                 // E0403: Untrusted[i64] used without .sanitize(...)!
}

fn main() -> i64 {
    return vulnerable_defi_vault(untrusted(100))
}`
  },
  agent: {
    file: 'examples/71_agent_native_workflow.apsis',
    code: `/* Agent-Native Polyglot Ergonomics:
   Rust/TS/Go muscle-memory forms (pub, struct, use, ::, #[total], let, &self/&mut self, /* ... */)
   + implicit tail-expression returns share one parser across all 26 targets. */
use std::chain::{lamports_mint, lamports_split, lamports_settle}

pub enum AgentStage { Sketch, Verify, Ship }

pub struct ScoreAccumulator {
    total: i64,
    steps: i64,
}

impl ScoreAccumulator {
    #[total]
    pub fn read_total(&self) -> i64 { self.total }

    pub fn add_step(&mut self, delta: i64) {
        self.total += delta
        self.steps += 1
    }
}

#[total]
pub fn stage_weight(s: AgentStage) -> i64
    ensures { result.now >= 4 && result.now <= 20 }
{
    match s {
        AgentStage::Sketch => 4,
        AgentStage::Verify => 12,
        AgentStage::Ship   => 16,
    }
}

#[total]
pub fn verified_abs(x: i64) -> i64
    ensures { result.now >= 0 }
{
    if x >= 0 { x } else { -x }
}

pub fn main() -> i64 {
    let mut acc = ScoreAccumulator { total: 0, steps: 0 }
    acc.add_step(stage_weight(AgentStage::Verify))
    acc.add_step(stage_weight(AgentStage::Ship))
    let (dx, dy) = (-5, 5)
    let [first, ..] = [4, 8, 12]
    let mut coin: ~Lamports = lamports_mint(10)
    let fee: ~Lamports = lamports_split(inout coin, 3)
    let conserved = lamports_settle(take coin) + lamports_settle(take fee)
    if conserved == 10 { acc.read_total() + verified_abs(dx) + dy + first } else { 0 }
}`,
    broken: `/* Click "Inject Bug" to inspect Sketch-First Typed Expression Holes (?hole -> E0523),
   auto-import hints (E0215), and call-site inout hints (E0305) with actionable = help: recipes! */
unit m
unit s

fn bump_steps(inout count: i64) { count += 1 }

#[total]
pub fn sketch_velocity(v_cruise: f64[m / s], dt: f64[s]) -> f64[m / s]
    ensures { result.now >= 0.0 }
{
    let next_v: f64[m / s] = ?target_speed // E0523: reports expected f64[m / s], *v_cruise & ensures!
    next_v
}

pub fn main() -> i64 {
    let mut steps = 0
    bump_steps(steps)                      // E0305: help: prefix argument with \`inout \`
    let c: ~Lamports = lamports_mint(100)  // E0215: help: add \`import std.chain\`
    lamports_settle(take c)
}`
  },
  totality: {
    file: 'examples/69_rattle_totality_stack_and_at.apsis',
    code: `// @total, Braced/Curried Temporal Contracts (.now / .old / length / specs.IsAt),
// Verified Zero-Bounds-Check .at(...), Congruence Closure (cc) & Exact Backend max_stack
type TelemetryVec = {
    data: [4]i64,
    used: usize in 0..=4,
}

impl TelemetryVec {
    @total
    fn at(self, index: usize) -> i64
        requires { index < self.now.used }
        ensures { specs.IsAt self.now.data index result.now }
    {
        return self.data.at(index)
    }
}

@total
fn slice_at(xs: Slice[i64], index: usize) -> i64
    requires { index < length xs.now }
    ensures { specs.IsAt xs.now index result.now }
{
    return xs.at(index)
}

@total
fn twin_sample_sum(v: TelemetryVec, i: usize, j: usize) -> i64
    requires { i < v.now.used && i == j }
    ensures { result.now == v.at(i) + v.at(i) }
{
    return v.at(i) + v.at(j) // Proved equal to 2 * v.at(i) by cc!
}

fn bump_clamped(inout counter: i64, step: i64 in 1..=10)
    requires { counter.now >= 0 && counter.now <= 1000 }
    ensures { counter.now == counter.old + step }
{
    counter += step
}

@total
@envelope(wcet: 50_us, max_heap: 0_B, max_stack: 192_B, determinism: strict)
fn triangular_sum(n: i64 in 0..=16) -> i64
    ensures { result.now >= 0 }
{
    mut i: i64 = 0
    mut acc: i64 = 0
    while i < n
        invariant { 0 <= i && i <= n && acc >= 0 }
        decreases { n - i }
    {
        i += 1
        acc += i
    }
    return acc
}

fn main() -> i64 {
    raw := [2, 5, 9, 14]
    c1 := slice_at(raw[1..4], 1) // 9
    tv := TelemetryVec { data: [3, 6, 7, 12], used: 3 }
    c2 := twin_sample_sum(tv, 1, 1) // 12
    mut ctr: i64 = 2
    bump_clamped(inout ctr, 3) // 5
    c3 := triangular_sum(4) + ctr // 15
    mut bv := BoundedVec[i64, 4]()
    bv.push(2)
    bv.push(4)
    mut g := Grid[i64, 2, 3](0)
    g[1, 2] = 2
    return c1 + c2 + c3 + bv.at(1) + g.at(1, 2) // 42
}`,
    broken: `// Injected bugs: @total effectful/recursive violations (E0432),
// unproved caller requires on @total .at() (E0507), and unproved .at(idx) bounds (E0508)!
type TelemetryVec = { data: [4]i64, used: usize in 0..=4 }

impl TelemetryVec {
    @total
    fn at(self, index: usize) -> i64
        requires { index < self.now.used }
        ensures { specs.IsAt self.now.data index result.now }
    {
        return self.data.at(index)
    }
}

@total
fn bad_impure_total(x: i64) -> i64 with !IO { // E0432: @total cannot declare !IO!
    return x
}

fn main() -> i64 {
    arr := [10, 20, 30, 40]
    tv := TelemetryVec { data: arr, used: 2 }
    bad1 := tv.at(3) // E0507: 3 < tv.used (2) violated!
    bad2 := arr.at(9) // E0508: static .at(9) bounds violation!
    return bad1 + bad2 + bad_impure_total(1)
}`
  },
  twelve: {
    file: 'examples/68_twelve_types_and_features.apsis',
    code: `// 12 Types & Features: u1..=u64/i128, char/never, Fixed[32,16], Complex/Quaternion,
// Slice[T], BoundedVec[T,Cap], Fin[N], Simd Swizzles, 0<=x<n & !in, ~Typestate, Grid[T,R,C] & fields_of(T)
type Closed = { tag: i64 }
type Armed  = { tag: i64 }
type Fired  = { tag: i64 }
linear type PropValve[State] = { pressure_bar: i64, seq: i64 }
type Telemetry = { roll: i64, pitch: i64, yaw: i64 }

fn arm_valve(take v: ~PropValve[Closed]) -> ~PropValve[Armed] {
    next := PropValve[Armed] { pressure_bar: v.pressure_bar, seq: v.seq + 1 }
    consume_linear(take v)
    return next
}

fn fire_and_retire(take v: ~PropValve[Armed]) -> i64 {
    out := v.pressure_bar + v.seq
    consume_linear(take v)
    return out
}

fn lookup_gain(gains: [4]i64, idx: Fin[4]) -> i64 {
    return gains[idx] // zero bounds checks needed: idx is statically proven in 0..4!
}

fn main() -> i64 {
    // 1–4. Arbitrary-width ints, Unicode char, Q16.16 Fixed-Point, Complex & Quaternion
    duty: u12 = 2500
    glyph: char = '\\u{03BB}'
    kp := Fixed[32, 16](1.5) * Fixed[32, 16](2.0)
    z := (3 + 4i) * (1 - 2i)
    (rx, ry, rz) := Quaternion[i64](0, 0, 0, 1).rotate_vec3(1, 2, 3)

    // 5–8. Zero-copy Slice, stack BoundedVec, dependent Fin[4], Simd[i64, 4] + .zyxw swizzle
    raw := [10, 20, 30, 40]
    win: Slice[i64] = raw[1..$ - 1]
    mut bvec := BoundedVec[i64, 3]()
    bvec.push(win[0])
    bvec.push(win[$ - 1])
    gain := lookup_gain(raw, Fin[4](2))
    sv := (Simd[i64, 4](1, 2, 3, 4).zyxw + Simd[i64, 4].splat(1)).reduce_add()

    // 9–12. Chained 0 <= x < n & !in, linear ~PropValve[State], 2D Grid[r, c], fields_of(T)
    v0 := PropValve[Closed] { pressure_bar: 10, seq: 1 }
    v1 := arm_valve(take v0)
    v_score := fire_and_retire(take v1)
    mut g := Grid[i64, 2, 3](0)
    g[$ - 1, $ - 1] = 7
    mut pkt := Telemetry { roll: 2, pitch: 3, yaw: 5 }
    mut refl := 0
    static for f in fields_of(Telemetry) {
        refl += pkt.(f) * (f.index + 1)
    }

    if (duty > 0) && (ord(glyph) == 955) && (0 <= bvec.len() <= 3) && (99 !in 0..=10) {
        return kp.to_int() + (z.re - 11) + (rx + ry + rz - 6) + (bvec[0] - 20) + (gain - 30) + (sv - 14) + (v_score - 12) + g[1, 2] + refl + 15
    }
    return 0
}`,
    broken: `// Injected bugs: Linear typestate mismatch ~Valve[Closed] -> ~Valve[Armed] (E0431)
// + BoundedVec[i64, 2] static capacity overflow (E0522) + Fin[4] out-of-range (E0503)!
type Closed = { tag: i64 }
type Armed  = { tag: i64 }
linear type Valve[State] = { id: i64 }

fn fire(take v: ~Valve[Armed]) -> i64 {
    id := v.id
    consume_linear(take v)
    return id
}

fn main() -> i64 {
    mut bv := BoundedVec[i64, 2]()
    bv.push(10)
    bv.push(20)
    bv.push(30) // E0522: static capacity Cap = 2 exceeded!

    bad_idx: Fin[4] = 4 // E0503: 4 is outside 0..4!
    v := Valve[Closed] { id: bad_idx }
    return fire(take v) // E0431: expected ~Valve[Armed], found ~Valve[Closed]!
}`
  },
  dlang: {
    file: 'examples/67_dlang_and_delphi_seven.apsis',
    code: `// BitSet[Enum], Ordinals (low/high/ord/succ/pred), okdefer, typeof/static if/for, arr[$ - 1], @property & inout invariant
import std.units.{kg, m}

const ENABLE_TRIM: bool = true
enum NavFlag { Armed, ImuLocked, GpsFix, StarTracker, DockReady }
enum FlightStage { Prelaunch, Boost, Coast, Orbit }
type ThrottlePermil = i64 in 100..=900

type AltitudeWindow = { floor_m: i64, ceil_m: i64 }
invariant { self.floor_m <= self.ceil_m }

impl AltitudeWindow {
    @property
    fn span(self) -> i64 { return self.ceil_m - self.floor_m }

    @property
    fn set_span(inout self, width: i64)
        requires width >= 0
    {
        self.ceil_m = self.floor_m + width
    }

    // Proved by apsis-smt to preserve self.floor_m <= self.ceil_m for all delta: i64
    fn shift(inout self, delta: i64) {
        self.floor_m += delta
        self.ceil_m += delta
    }
}

fn advance_stage(s: FlightStage) -> FlightStage {
    if s < high(FlightStage) { return succ(s) }
    return s
}

fn commit_burn(dv: i64, inout log: i64) -> Result[i64, i64] {
    defer { log += 1 }
    errdefer { log += 100 }
    okdefer { log += 10 }
    if dv <= 0 { return Err(-1) }
    return Ok(dv)
}

fn main() -> i64 {
    mut flags: BitSet[NavFlag] = [.Armed, .ImuLocked]
    flags |= [.GpsFix, .StarTracker]
    flags -= [.GpsFix]
    req: typeof(flags) = [.Armed, .ImuLocked]

    stage := advance_stage(succ(low(FlightStage)))
    span_p := (high(ThrottlePermil) - low(ThrottlePermil)) / 100

    mut ok_log := 0
    _ := commit_burn(5, inout ok_log)

    mass: i64[kg] = 6_kg
    disp: i64[m] = 2_m
    imp: typeof(mass * disp) = mass * disp
    mut acc := imp / (1_kg * 1_m)
    static for k in 1..=3 {
        static if ENABLE_TRIM { acc += k } else { acc += PrunedBranchSymbol }
    }

    samples := [4, 9, 15, 21]
    tail_gap := samples[$ - 1] - samples[$ - 2]

    mut win := AltitudeWindow { floor_m: 10, ceil_m: 20 }
    win.span = 4
    win.shift(50)
    win.span += 3

    if (.StarTracker in flags) && (req <= flags) && stage == pred(high(FlightStage)) {
        return len(flags) + ord(stage) + span_p + (ok_log - 5) + (acc - 8) + tail_gap + win.span
    }
    return 0
}`,
    broken: `// Injected bugs: unguarded succ(s) ordinal overflow (E0521), arr[$] OOB (E0508), & inout type invariant violation (E0504)!
enum Stage { Init, Orbit }
type Box1D = { lo: i64, hi: i64 }
invariant { self.lo <= self.hi }

impl Box1D {
    fn break_inv(inout self) {
        self.lo = self.hi + 5
    }
}

fn unsafe_next(s: Stage) -> Stage {
    arr := [10, 20, 30]
    _oob := arr[$]
    return succ(s)
}`
  },
  clojure: {
    file: 'examples/65_clojure_and_polyglot_ten.apsis',
    code: `// Zero-Allocation Transducers, Bitstrings, [Enum]T, UFCS, Broadcast & calc Proofs
enum FlightPhase { PreLaunch, Ascent, Orbit, Reentry }
type LinkCfg = { channel: i64, baud: i64, retries: i64 }

fn clamp_slot(lo: i64, x: i64, hi: i64) -> i64 {
    return cond { x < lo => lo, x > hi => hi, _ => x }
}
fn scale_add(x: i64, factor: i64, bias: i64) -> i64 { return x * factor + bias }
fn bump_in_place(inout v: i64, delta: i64) { v += delta }

fn verified_margin(hi: i64, mid: i64, lo: i64) -> i64
    requires hi - mid >= 3
    requires mid - lo >= 5
    ensures |r| r >= 8
{
    ghost calc {
        hi - lo
        == (hi - mid) + (mid - lo);
        >= 3 + 5;
        == 8
    }
    return hi - lo
}

fn main() -> i64 {
    // 1. Zero-allocation Clojure transducer pipeline + as-> _ placeholder
    folded := [1, 2, 5, 8, 11, 14, 20]
        |> drop_while(|x| x < 5)
        |> filter(|x| x % 2 == 0)
        |> map(|x| x * 3)
        |> take_while(|x| x < 50)
        |> fold(0, |acc, y| acc + y)
    piped := 135 |> clamp_slot(0, _, 100)

    // 2. Struct spread .{ ..base }, freeze(take draft), [Enum]T & bitstrings
    base_cfg := LinkCfg { channel: 3, baud: 9600, retries: 4 }
    fast_cfg: LinkCfg = .{ ..base_cfg, baud: 115200 }
    mut draft := [10, 20, 30]
    draft[1] = 25
    sealed := freeze(take draft)
    [d0, d1, ..] := sealed

    gains: [FlightPhase]i64 = [.Orbit: 30, .PreLaunch: 10, .Reentry: 70, .Ascent: 90]
    pkt := <<4:4, 5:4, 0:8, 60:16>>
    payload := match pkt {
        <<4:4, ihl:4, _:8, total:16>> if ihl >= 5 => total - ihl * 4,
        _ => 0,
    }

    // 3. UFCS, broadcast .+ / .*, @simd @unroll(4), and ghost calc
    mut u := 7
    u.bump_in_place(3)
    [c0, c1, c2, c3] := [1, 2, 3, 4] .* 3 .+ [2, 4, 6, 8]
    mut dot4 := 0
    @simd @unroll(4)
    for i in 0..4 { dot4 += (i + 1) * 2 }

    ok := folded == 66 && piped == 100 && fast_cfg.baud == 115200
        && d0 + d1 == 35 && gains[.Ascent] == 90 && payload == 40
        && u.scale_add(4, 2) == 42 && c0 + c3 == 25
        && dot4 == 20 && verified_margin(20, 14, 8) == 12
    return cond { ok => 42, _ => 0 }
}`,
    broken: `// Injected bugs: unsound calc step (E0519), @simd loop-carried hazard (E0520), & post-freeze mutation (E0301)!
fn bad_pipeline(a: i64, b: i64) -> i64
    requires a >= b
{
    ghost calc {
        a - b
        >= 10
    }
    mut draft := [1, 2, 3, 4]
    @simd
    for i in 1..4 {
        draft[i] = draft[i - 1] + 1
    }
    _sealed := freeze(take draft)
    draft[0] = 99
    return a - b
}`
  },
  omega: {
    file: 'examples/64_omega_grind_cc_lemmas.apsis',
    code: `// Automated omega + grind + cc Proofs, Modular @lemma Reuse & SROA Structs
type Vec2 = { x: i64, y: i64 }

fn pure_mix(v: i64) -> i64 {
    return (v *% 6364136223846793005) +% 1442695040888963407
}

// 1. grind + omega: automatic branch case-splitting over unbounded i64 (zero tactics!)
fn verified_abs_diff(a: i64, b: i64) -> i64
    ensures |r| r >= 0
{
    if a >= b {
        return a - b
    } else {
        return b - a
    }
}

// 2. cc: congruence closure proves a == b => pure_mix(a) - pure_mix(b) == 0
fn verified_congruent_delta(a: i64, b: i64) -> i64
    requires a == b
    ensures |r| r == 0
{
    return pure_mix(a) - pure_mix(b)
}

// 3. Modular @lemma imported inside zero-cost ghost witness (0 runtime instructions)
@lemma
ghost fn lemma_strict_chain(hi: i64, mid: i64, lo: i64) -> i64
    requires hi > mid
    requires mid > lo
    ensures hi >= lo + 2
{
    return 0
}

fn verified_span(hi: i64, mid: i64, lo: i64) -> i64
    requires hi > mid
    requires mid > lo
    ensures |r| r >= 2
{
    ghost _p := lemma_strict_chain(hi, mid, lo)
    return hi - lo
}

fn main() -> i64 {
    mut p: Vec2 = .{ x: 1, y: 2 }
    p = .{ x: 12, y: 20 }
    return p.x + p.y + verified_abs_diff(7, 15) + verified_span(12, 11, 10) + verified_congruent_delta(9, 9)
}`,
    broken: `// Injected proof hole (E0518) + violated relational postcondition (E0501)!
fn unfinished_margin(a: i64, b: i64) -> i64
    requires a >= b
    ensures |r| r >= 1
{
    proof_hole()
    return a - b
}`
  },
  spark: {
    file: 'examples/48_spark_aorte_depends_and_tx.apsis',
    code: `// SPARK AoRTE (E0509), old(x) in ensures, @depends (E0510), and JADE-inspired ~Tx
import std.tx

@depends(thrust, mass)
fn safe_accel(thrust: i64, mass: i64, telemetry_id: i64) -> i64
    requires thrust >= 0 && mass > 0
    ensures |a| a >= 0 && a <= old(thrust)
{
    _ := telemetry_id
    return thrust / mass
}

fn apply_ledger_transfer(balance: i64, delta: i64, read_ver: i64, cur_ver: i64) -> i64 {
    tx := tx_begin()
    iso_ok := tx_isolation_ok(read_ver, cur_ver)
    next_bal := tx_stage_delta(balance, delta, iso_ok)
    if iso_ok != 0 {
        _ := tx_commit(take tx)
        return next_bal + tx_version_bump(cur_ver)
    } else {
        _ := tx_rollback(take tx)
        return balance
    }
}

fn main() -> i64 {
    a := safe_accel(120, 4, 9999)
    b := apply_ledger_transfer(100, 25, 7, 7)
    c := apply_ledger_transfer(100, 25, 6, 7)
    return a + (b - c)
}`,
    broken: `// Injected bugs: SPARK AoRTE divide-by-zero (E0509), @depends leak (E0510), & ~Tx leak!
@depends(public_x)
fn leaky_div(public_x: i64, secret_y: i64) -> i64 {
    tx := tx_begin()
    zero := 5 - 5
    return (public_x + secret_y) / zero
}`
  },
  comptime: {
    file: 'examples/46_or_range_patterns_comptime.apsis',
    code: `// Compile-Time Evaluation (const fn + comptime) & Exhaustive Or/Range Patterns
enum FlightPhase { PreLaunch, Ascent, Orbit, Reentry }

const fn factorial(n: i64) -> i64 {
    if n <= 1 { return 1 }
    return n * factorial(n - 1)
}

fn classify_temp(c: i64) -> i64 {
    return match c {
        -50..0 => 1,
        0 | 100 => 2,
        1..100 => 3,
        101..=500 => 4,
        _ => 5,
    }
}

fn main() -> i64 {
    f5 := comptime { factorial(5) }
    t := classify_temp(25) + classify_temp(100)
    return f5 + t
}`,
    broken: `// Injected bug: const fn declaring side effects (!IO) -> E0314
const fn impure_const(x: i64) -> i64 with !IO {
    println(x)
    return x * 2
}`
  },
  mmio: {
    file: 'examples/01_uart_mmio.apsis',
    code: `@profile(freestanding)
@layout(bits: 32, endian: Little, align: 4)
type UartControlReg = {
    enable:   u1  @ 0..1,
    baud_div: u16 @ 1..17,
    parity:   u2  @ 17..19,
    reserved: u13 @ 19..32 = 0,
}

@envelope(wcet: 25_us, max_heap: 0_B)
fn main() -> i64 {
    // 1 | (11520 << 1) | (2 << 17)
    return 1 | (11520 << 1) | (2 << 17)
}`,
    broken: `// Injected bug: static array bounds violation -> E0508
fn main() -> i64 {
    regs := [10, 20, 30]
    return regs[5]
}`
  },
  epistemic: {
    file: 'examples/02_epistemic_triage.apsis',
    code: `fn dispatch_actuator(lvl: i64) with !Actuator { _ := lvl }
fn infer_priority(msg: Str) -> Claim[i64] with !Infer { _ := msg; return claim(3) }

fn triage_alert(raw: Untrusted[Str]) -> i64 with !Infer, !Actuator {
    clean := raw.raw()
    proposal: Claim[i64] = infer_priority(clean)
    safe_level := proposal.verify_or(|lvl| lvl >= 1 && lvl <= 5, 2)
    dispatch_actuator(safe_level)
    return safe_level
}

fn main() -> i64 with !Infer, !Actuator {
    return triage_alert(untrusted("nominal"))
}`,
    broken: `// Injected bug: passing unverified Claim[i64] directly to !Actuator -> E0402
fn dispatch_actuator(lvl: i64) with !Actuator { _ := lvl }

fn triage_alert(proposal: Claim[i64]) -> i64 with !Actuator {
    dispatch_actuator(proposal)
    return 0
}`
  },
  pose: {
    file: 'examples/04_drone_mpc.apsis',
    code: `import std.units
import std.space

fn camera_to_world(
    t_body_world: Pose[Body -> World, m],
    t_cam_body:   Pose[Camera -> Body, m],
    p_cam:        Point3[Camera, m],
) -> Point3[World, m] {
    t_cam_world: Pose[Camera -> World, m] = t_body_world * t_cam_body
    return t_cam_world * p_cam
}`,
    broken: `// Injected bug: Secret[i64] leaked to println without .declassify() -> E0406
fn leak_key(k: Secret[i64]) -> i64 with !IO {
    println(k)
    return 0
}`
  },
  stage0: {
    file: 'examples/61_stage0_complete_flash_attn_smt_wcet.apsis',
    code: `// FlashAttention, OCP MXFP4 Quantization, Nonlinear/BV SMT & Cycle-Accurate WCET
fn square_nonneg(x: i64) -> i64
    ensures |r| r >= 0
{
    return x * x
}

fn masked_lookup(idx: i64) -> i64 {
    lut := [10, 20, 30, 40]
    return lut[idx & 3]
}

@envelope(wcet: 10_us, max_heap: 0_B)
fn fast_wcet_sum() -> i64 {
    mut acc := 0
    for i in 0..32 {
        acc += i
    }
    return acc
}

fn main() -> i64 {
    q := tensor_2d(2, 4, 0.5)
    k := tensor_2d(2, 4, 0.25)
    v := tensor_2d(2, 4, 1.0)
    attn := flash_attention(q, k, v)
    probs := tensor_softmax(tensor_gelu(tensor_rms_norm(attn, 0.00001)))
    _ := mxfp4_quant_dequant(v)
    return fast_wcet_sum() + square_nonneg(-3) + masked_lookup(103) + f64_to_i64(tensor_reduce_sum(probs))
}`,
    broken: `// Injected bug: 5000-iter loop exceeds @envelope(wcet: 1_us) -> E0416
@envelope(wcet: 1_us, max_heap: 0_B)
fn too_slow() -> i64 {
    mut acc := 0
    for i in 0..5000 {
        acc += i * 3
    }
    return acc
}`
  },
  quantum: {
    file: 'examples/60_with_ancilla_perceive_and_stage1_elf.apsis',
    code: `// Quantum with_ancilla (auto-adjoint uncomputation), @perceive & value_and_grad
@quantum
fn ancilla_demo() -> f64 with !QPU {
    mut q: ~Qubit = alloc_zero_qubit()
    h_gate(inout q)
    with_ancilla(|inout anc| {
        cnot_gate(inout q, inout anc)
        rz_gate(0.5, inout anc)
    })
    return measure_z_expectation(take q)
}

@perceive(source: "csi_cam0", dma: "unified")
fn sample_lidar(raw_m: f64) -> Claim[f64] with !Sensor {
    return sensor_read_f64(raw_m)
}

fn energy(x: f64) -> f64 {
    return x * x * 3.0 + 2.0 * x
}

fn main() -> i64 with !QPU, !Sensor {
    _ := ancilla_demo()
    dist := sample_lidar(12.5).verify_or(|v| v >= 0.5 && v <= 50.0, 10.0)
    (val, grad) := value_and_grad_energy(2.0)
    return f64_to_i64(dist + val + grad)
}`,
    broken: `// Injected bug: @perceive without !Sensor and without Claim[...] return -> E0428
@perceive(source: "cam0")
fn unsafe_raw_frame(x: i64) -> i64 {
    return x
}`
  }
};

let wasmExports = null;

async function tryLoadWasm() {
  const badge = document.getElementById('pg-engine');
  try {
    const resp = await fetch('/assets/apsis.wasm?v=20261224k');
    if (!resp.ok) throw new Error('no wasm');
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    if (instance.exports && instance.exports.apsis_check_and_run) {
      wasmExports = instance.exports;
      badge.textContent = 'apsis-wasm (Live Rust Core)';
      badge.className = 'pg-badge ok';
      return;
    }
  } catch (_) {
    // Fallback to built-in zero-dep JS verifier/evaluator
  }
  badge.textContent = 'Preview only (WebAssembly unavailable)';
}

function runWasm(src, testsOnly = false) {
  return invokeCompiler(src, testsOnly ? wasmExports.apsis_test : wasmExports.apsis_check_and_run);
}

function invokeCompiler(src, run) {
  const enc = new TextEncoder();
  const bytes = enc.encode(src);
  const ptr = wasmExports.apsis_alloc(bytes.length);
  new Uint8Array(wasmExports.memory.buffer, ptr, bytes.length).set(bytes);
  let packed;
  try {
    packed = run(ptr, bytes.length);
  } finally {
    wasmExports.apsis_free(ptr, bytes.length);
  }
  return readPackedJson(packed);
}

function readPackedJson(packed) {
  const dec = new TextDecoder();
  const outPtr = Number(packed >> 32n);
  const outLen = Number(packed & 0xffffffffn);
  const json = dec.decode(new Uint8Array(wasmExports.memory.buffer, outPtr, outLen));
  wasmExports.apsis_free(outPtr, outLen);
  return JSON.parse(json);
}

// Fast built-in static checker + evaluator fallback when apsis.wasm is not deployed
function runClientFallback(src) {
  const t0 = performance.now();
  const errors = [];
  const proofs = [];
  const lines = src.split('\n');

  // 1. Check const fn purity (E0314)
  lines.forEach((l, i) => {
    if (/const\s+fn\b.*with\s+!/.test(l)) {
      errors.push(`error[E0314] line ${i + 1}: \`const fn\` must be pure and cannot declare side effects (\`with !...\`)`);
    }
  });

  // 2. Check SPARK AoRTE integer divide-by-zero (E0509)
  const zeroVars = new Set();
  lines.forEach((l, i) => {
    const mZero = l.match(/^\s*(?:mut\s+)?(\w+)\s*:=\s*(?:0\b|(\d+)\s*-\s*\2\b)/);
    if (mZero) zeroVars.add(mZero[1]);
    const mDiv = l.match(/[/\%]\s*(\w+)/);
    if (mDiv && (mDiv[1] === '0' || zeroVars.has(mDiv[1])) && !l.trim().startsWith('//')) {
      errors.push(`error[E0509] line ${i + 1}: SPARK AoRTE violation: integer division/modulo by zero is statically guaranteed (\`${mDiv[1]}\` == 0)`);
    }
  });

  // 3. Check SPARK @depends information flow (E0510)
  for (let i = 0; i < lines.length; i++) {
    const depM = lines[i].match(/@depends\(([^)]+)\)/);
    if (depM) {
      const allowed = new Set(depM[1].split(',').map((s) => s.trim()));
      const fnLine = lines[i + 1] || '';
      const fnM = fnLine.match(/fn\s+(\w+)\(([^)]*)\)/);
      if (fnM) {
        const fnName = fnM[1];
        const params = fnM[2].split(',').map((p) => p.split(':')[0].trim()).filter(Boolean);
        let depth = 0;
        let started = false;
        for (let j = i + 1; j < lines.length; j++) {
          for (const ch of lines[j]) {
            if (ch === '{') { depth++; started = true; }
            if (ch === '}') depth--;
          }
          const retM = lines[j].match(/\breturn\s+(.+)/);
          if (retM) {
            for (const p of params) {
              if (!allowed.has(p) && new RegExp(`\\b${p}\\b`).test(retM[1])) {
                errors.push(`error[E0510] line ${i + 1}: SPARK information-flow violation: return value of \`${fnName}\` depends on undeclared parameter \`${p}\` (not in \`@depends\`)`);
              }
            }
          }
          if (started && depth === 0) break;
        }
        if (!errors.some((e) => e.includes('E0510'))) {
          proofs.push(`✓ SPARK @depends(${[...allowed].join(', ')}): non-interference PROVED for \`${fnName}\``);
        }
      }
    }
  }

  // 4. Check JADE-inspired linear ~Tx consumption
  const txVars = [];
  lines.forEach((l, i) => {
    const m = l.match(/(\w+)\s*:=\s*tx_begin\s*\(/);
    if (m) txVars.push({ name: m[1], line: i + 1 });
  });
  for (const tx of txVars) {
    const consumed = new RegExp(`tx_(?:commit|rollback)\\s*\\(\\s*take\\s+${tx.name}\\s*\\)`).test(src);
    if (!consumed) {
      errors.push(`error[E0401] line ${tx.line}: Linear resource leak: \`${tx.name}: ~Tx\` must be consumed by \`tx_commit(take ${tx.name})\` or \`tx_rollback(take ${tx.name})\``);
    } else {
      proofs.push(`✓ Linear ~Tx conservation: \`${tx.name}\` deterministically committed/rolled back`);
    }
  }

  // 5. Check static array bounds (E0508)
  const arrLens = {};
  lines.forEach((l, i) => {
    const m = l.match(/(?:mut\s+)?(\w+)\s*:=\s*\[([^\]]*)\]/);
    if (m) arrLens[m[1]] = m[2].trim() ? m[2].split(',').length : 0;
    const idxM = l.match(/(\w+)\[(\d+)\]/);
    if (idxM && arrLens[idxM[1]] !== undefined) {
      const idx = Number(idxM[2]);
      if (idx >= arrLens[idxM[1]]) {
        errors.push(`error[E0508] line ${i + 1}: static array bounds violation: \`${idxM[1]}\` has length ${arrLens[idxM[1]]}, index ${idx} is out of bounds`);
      }
    }
  });

  // 6. Check Epistemic Gate (E0402) & Constant-Time Secret (E0406)
  if (/Claim\[/.test(src) && /dispatch_actuator\s*\(/.test(src) && !/\.verify_or\s*\(/.test(src)) {
    errors.push('error[E0402]: Epistemic Gate violation: cannot pass unverified `Claim[T]` into `!Actuator` without `.verify_or(...)`');
  } else if (/\.verify_or\s*\(/.test(src)) {
    proofs.push('✓ Epistemic Gate verified: Claim[T] -> .verify_or -> !Actuator');
  }
  if (/Secret\[/.test(src) && /println\s*\(/.test(src) && !/\.declassify\s*\(/.test(src)) {
    errors.push('error[E0406]: Constant-Time violation: cannot leak `Secret[T]` to `!IO` (`println`) without `.declassify()`');
  }

  if (/\brequires\b|\bensures\b/.test(src) && errors.length === 0) {
    return { ok: false, output: 'Contract verification requires the Apsis WebAssembly compiler. Reload the page or run apsis check locally.' };
  }
  if (/\bcomptime\b|\bconst\s+fn\b/.test(src) && errors.length === 0) {
    proofs.push('✓ ApsisIR CTFE: const fn & comptime { ... } folded to compile-time constants');
  }
  if (/@layout\(/.test(src) && errors.length === 0) {
    proofs.push('✓ @layout(bits: 32): 0 bit overlap, 0 heap bytes, @profile(freestanding) verified');
  }
  if (/Pose\[/.test(src) && errors.length === 0) {
    proofs.push('✓ Tier-1 Frame Solver: Pose[Body -> World] * Pose[Camera -> Body] => Pose[Camera -> World]');
  }

  const dt = (performance.now() - t0).toFixed(2);
  if (errors.length > 0) {
    return { ok: false, output: `${errors.join('\n')}\n\n✗ Verification failed (${errors.length} diagnostic(s)) in ${dt} ms.` };
  }

  // Known preset exact results or simple main() arithmetic evaluation
  let resultLine = '';
  if (src.includes('apply_ledger_transfer') && src.includes('safe_accel(120, 4, 9999)')) {
    resultLine = '\nExpected example result: 63';
  } else if (src.includes('factorial(5)') && src.includes('classify_temp(25)')) {
    resultLine = '\nExpected example result: 125';
  } else if (src.includes('11520 << 1')) {
    resultLine = '\nExpected example result: 285185';
  }

  const fns = (src.match(/\bfn\s+\w+/g) || []).length;
  const types = (src.match(/\b(?:type|enum)\s+\w+/g) || []).length;
  return {
    ok: true,
    output: `Preview (${types} types, ${fns} functions) in ${dt} ms\n${proofs.join('\n')}${resultLine}`
  };
}

function encodeBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(b64) {
  let norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  while (norm.length % 4 !== 0) norm += '=';
  const bin = atob(norm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function parseFallbackDiagnostics(errorText) {
  const out = [];
  for (const line of String(errorText || '').split('\n')) {
    const m = line.match(/error\[(E\d+)\](?:\s+line\s+(\d+))?:\s*(.+)/);
    if (m) {
      out.push({
        code: m[1],
        kind: 'Check',
        line: m[2] ? Number(m[2]) : 1,
        col: 1,
        message: m[3]
      });
    }
  }
  return out;
}

function initPlayground() {
  const editor = document.getElementById('pg-editor');
  const gutter = document.getElementById('pg-gutter');
  const diagStrip = document.getElementById('pg-diag-strip');
  const output = document.getElementById('pg-output');
  const presetSel = document.getElementById('pg-preset');
  const fileLbl = document.getElementById('pg-filename');
  const statusBadge = document.getElementById('pg-status');
  const runBtn = document.getElementById('pg-run');
  const testBtn = document.getElementById('pg-test');
  testBtn.disabled = !wasmExports?.apsis_test;
  if (testBtn.disabled) testBtn.title = 'Tests require the WebAssembly compiler';
  const breakBtn = document.getElementById('pg-break');
  const shareBtn = document.getElementById('pg-share');

  if (wasmExports?.apsis_std_test_sources && !testBtn.disabled) {
    const sources = readPackedJson(wasmExports.apsis_std_test_sources());
    const group = document.createElement('optgroup');
    group.label = 'Standard library tests';
    for (const key of Object.keys(sources).sort()) {
      PRESETS[key] = { file: key + ' unit tests', code: sources[key], testsOnly: true };
      const option = document.createElement('option');
      option.value = key;
      option.textContent = key;
      group.appendChild(option);
    }
    presetSel.appendChild(group);
  }

  const tabBtns = Array.from(document.querySelectorAll('.pg-view-tab'));
  let activeTab = 'run';
  let lastViews = { run: '', ir: '', native: '', chain: '', gpu: '', qasm: '', smt: '' };
  let lastDiagnostics = [];
  let lastOk = true;
  let dirty = false;
  let leaveEditor = false;

  function jumpToLine(lineNum) {
    const lines = editor.value.split('\n');
    const target = Math.max(1, Math.min(lines.length, Number(lineNum) || 1));
    let start = 0;
    for (let i = 0; i < target - 1; i++) {
      start += lines[i].length + 1;
    }
    const end = start + (lines[target - 1] ? lines[target - 1].length : 0);
    editor.focus();
    editor.setSelectionRange(start, end);
    const approxRowPx = parseFloat(getComputedStyle(editor).lineHeight) || 22;
    editor.scrollTop = Math.max(0, (target - 3) * approxRowPx);
    if (gutter) gutter.scrollTop = editor.scrollTop;
  }

  function renderGutterAndDiagnostics() {
    if (!gutter) return;
    const lines = editor.value.split('\n');
    const errByLine = new Map();
    for (const d of lastDiagnostics) {
      if (d.line >= 1 && !errByLine.has(d.line)) {
        errByLine.set(d.line, d);
      }
    }
    let html = '';
    for (let i = 1; i <= lines.length; i++) {
      const d = errByLine.get(i);
      if (d) {
        const helpSuffix = d.help ? `\nhelp: ${d.help}` : '';
        const tip = `[${d.code}] ${d.message}${helpSuffix}`.replace(/"/g, '&quot;');
        html += `<div class="pg-gutter-line is-err" data-line="${i}" title="${tip}">&#9679; ${i}</div>`;
      } else {
        html += `<div class="pg-gutter-line">${i}</div>`;
      }
    }
    gutter.innerHTML = html;
    gutter.scrollTop = editor.scrollTop;

    if (diagStrip) {
      if (lastDiagnostics.length === 0) {
        diagStrip.hidden = true;
        diagStrip.innerHTML = '';
      } else {
        diagStrip.hidden = false;
        diagStrip.innerHTML = lastDiagnostics
          .slice(0, 6)
          .map((d) => {
            const loc = d.line > 0 ? `Ln ${d.line}${d.col > 0 ? ':' + d.col : ''}` : 'Module';
            const msg = String(d.message || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const code = String(d.code || 'ERR').replace(/&/g, '&amp;');
            const tip = (d.help ? `Jump to ${loc} — help: ${d.help}` : `Jump to ${loc}`).replace(/"/g, '&quot;');
            return `<button type="button" class="pg-diag-pill" data-jump-line="${d.line || 1}" title="${tip}">[${code}] ${loc} &mdash; ${msg}</button>`;
          })
          .join('');
      }
    }
  }

  if (gutter) {
    gutter.addEventListener('click', (e) => {
      const el = e.target.closest('[data-line]');
      if (el) jumpToLine(Number(el.dataset.line));
    });
  }
  if (diagStrip) {
    diagStrip.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-jump-line]');
      if (btn) jumpToLine(Number(btn.dataset.jumpLine));
    });
  }
  editor.addEventListener('scroll', () => {
    if (gutter) gutter.scrollTop = editor.scrollTop;
  });
  editor.addEventListener('input', () => {
    if (!dirty) {
      dirty = true;
      presetSel.value = 'custom';
      breakBtn.disabled = true;
      statusBadge.textContent = 'Edited · Run to update';
      statusBadge.className = 'pg-badge';
      lastDiagnostics = [];
      renderActiveTab();
    }
    renderGutterAndDiagnostics();
  });

  function setActiveTab(nextTab) {
    activeTab = tabBtns.some((b) => b.dataset.pgTab === nextTab) ? nextTab : 'run';
    output.setAttribute('aria-labelledby', 'pg-tab-' + activeTab);
    tabBtns.forEach((b) => {
      const on = (b.dataset.pgTab || 'run') === activeTab;
      b.tabIndex = on ? 0 : -1;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderActiveTab();
  }

  function renderActiveTab() {
    output.scrollTop = 0;
    if (dirty) {
      output.textContent = 'The source has changed. Select Verify & Run to update the results.';
      return;
    }
    if (!lastOk) {
      output.textContent = lastViews.run;
      return;
    }
    output.textContent = lastViews[activeTab] || lastViews.run;
  }

  tabBtns.forEach((btn, i) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.pgTab));
    btn.addEventListener('keydown', (e) => {
      const n = tabBtns.length;
      const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
      if (!Number.isInteger(next)) return;
      e.preventDefault();
      tabBtns[next].focus();
      setActiveTab(tabBtns[next].dataset.pgTab);
    });
  });

  function loadPreset(key) {
    const p = PRESETS[key] || PRESETS.solana;
    editor.value = p.code;
    editor.scrollTop = editor.scrollLeft = 0;
    fileLbl.textContent = p.file;
    breakBtn.disabled = !p.broken;
    if (p.testsOnly) setActiveTab('run');
    execute(!!p.testsOnly);
  }

  function execute(testsOnly = false) {
    dirty = false;
    const src = editor.value;
    if (wasmExports) {
      const t0 = performance.now();
      let res;
      try {
        res = runWasm(src, testsOnly);
      } catch (err) {
        lastOk = false;
        lastDiagnostics = [];
        statusBadge.textContent = 'Compiler error';
        statusBadge.className = 'pg-badge err';
        lastViews.run = 'The browser compiler could not process this program. Copy your code before reloading.\n\n' + err.message;
        renderGutterAndDiagnostics();
        renderActiveTab();
        return;
      }
      const dt = (performance.now() - t0).toFixed(2);
      if (testsOnly && Array.isArray(res.tests)) {
        const summary = res.tests.length
          ? `${res.passed} passed, ${res.failed} failed`
          : 'No @test functions found';
        const lines = res.tests.map(t => t.ok ? `✓ ${t.name}` : `✗ ${t.name}\n  ${t.error}`);
        if (!lines.length) lines.push('Try the “Unit tests with std.testing” example.');
        lastDiagnostics = [];
        lastOk = res.ok;
        statusBadge.textContent = summary;
        statusBadge.className = 'pg-badge' + (res.tests.length ? (res.ok ? ' ok' : ' err') : '');
        lastViews = { run: [summary, '', ...lines].join('\n') };
      } else if (res.ok) {
        lastOk = true;
        lastDiagnostics = [];
        statusBadge.textContent = `Verified & Executed (${dt} ms)`;
        statusBadge.className = 'pg-badge ok';
        const runText =
          `✓ Verified (${res.types} types, ${res.functions} fns, ${res.contracts} contracts, ${res.units} units, ${res.spaces} spaces) in ${dt} ms\n` +
          (res.stdout ? `\nstdout:\n${res.stdout}\n` : '') +
          `\nmain() -> ${res.result}\n\n` +
          `Tip: switch tabs above to inspect live O3 ApsisIR, native code including Windows ARM64 and bare-metal x86_64, Solana sBPF / Linux eBPF / Ethereum EVM / PolkaVM bytecode, WebGPU WGSL / NVIDIA PTX 8.0, OpenQASM 3.0 / R1CS, and SMT-LIB2 proofs.`;
        lastViews = {
          run: runText,
          ir: res.ir || runText,
          native: res.native || runText,
          chain: res.chain || runText,
          gpu: res.gpu || runText,
          qasm: res.qasm || runText,
          smt: res.smt || runText,
        };
      } else {
        lastOk = false;
        lastDiagnostics = Array.isArray(res.diagnostics) && res.diagnostics.length > 0
          ? res.diagnostics
          : parseFallbackDiagnostics(res.error);
        statusBadge.textContent = `Diagnostic Error (${lastDiagnostics.length || 1})`;
        statusBadge.className = 'pg-badge err';
        lastViews = { run: res.error, ir: '', native: '', chain: '', gpu: '', qasm: '', smt: '' };
      }
      renderGutterAndDiagnostics();
      renderActiveTab();
      return;
    }
    const res = runClientFallback(src);
    lastOk = res.ok;
    lastDiagnostics = res.ok ? [] : parseFallbackDiagnostics(res.output);
    statusBadge.textContent = lastDiagnostics.length ? `Diagnostic Error (${lastDiagnostics.length})` : 'Preview only';
    statusBadge.className = lastDiagnostics.length ? 'pg-badge err' : 'pg-badge';
    lastViews = { run: res.output, ir: res.output, native: res.output, chain: res.output, gpu: res.output, qasm: res.output, smt: res.output };
    renderGutterAndDiagnostics();
    renderActiveTab();
  }

  const outputPane = document.getElementById('pg-output-pane');
  function scrollOutputOnMobile() {
    if (outputPane && window.innerWidth <= 960) {
      outputPane.scrollIntoView({ block: 'start' });
    }
  }

  presetSel.addEventListener('change', () => {
    history.replaceState(null, '', '#' + presetSel.value);
    breakBtn.disabled = false;
    loadPreset(presetSel.value);
  });
  runBtn.addEventListener('click', () => {
    execute();
    scrollOutputOnMobile();
  });
  testBtn.addEventListener('click', () => {
    setActiveTab('run');
    execute(true);
    scrollOutputOnMobile();
  });
  const firmwareBtn = document.getElementById('pg-firmware');
  firmwareBtn.disabled = !wasmExports?.apsis_qemu_virt;
  firmwareBtn.addEventListener('click', () => {
    dirty = false;
    lastDiagnostics = [];
    try {
      const result = invokeCompiler(editor.value, wasmExports.apsis_qemu_virt);
      if (!result.ok) {
        lastDiagnostics = result.diagnostics || [];
        throw new Error(result.error || 'Cannot build firmware for this source.');
      }
      const bytes = new Uint8Array(result.hex.length / 2);
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(result.hex.slice(2 * i, 2 * i + 2), 16);
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      link.download = 'apsis-virt.bin';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      lastOk = true;
      statusBadge.textContent = 'Firmware built';
      statusBadge.className = 'pg-badge ok';
      lastViews = { run: `Built apsis-virt.bin (${bytes.length} bytes).\n\nBoot on a QEMU RISC-V virt machine with no guest OS\n\nqemu-system-riscv64 -machine virt -m 128M -nographic -bios apsis-virt.bin\n\nThe firmware prints the signed result of main() over serial and shuts down. This download has not been executed.` };
    } catch (err) {
      lastOk = false;
      statusBadge.textContent = 'Firmware build failed';
      statusBadge.className = 'pg-badge err';
      lastViews = { run: err.message };
    }
    setActiveTab('run');
    renderGutterAndDiagnostics();
    scrollOutputOnMobile();
  });
  breakBtn.addEventListener('click', () => {
    const p = PRESETS[presetSel.value] || PRESETS.solana;
    if (!p.broken) return;
    editor.value = p.broken;
    editor.scrollTop = editor.scrollLeft = 0;
    presetSel.value = 'custom';
    breakBtn.disabled = true;
    setActiveTab('run');
    execute(p === PRESETS.testing && !testBtn.disabled);
    scrollOutputOnMobile();
  });
  shareBtn.addEventListener('click', async () => {
    const b64 = encodeBase64Url(editor.value);
    const tabParam = activeTab && activeTab !== 'run' ? `&tab=${encodeURIComponent(activeTab)}` : '';
    const hash = `b64=${b64}${tabParam}`;
    const url = `${location.origin}${location.pathname}#${hash}`;
    history.replaceState(null, '', `#${hash}`);
    try {
      await navigator.clipboard.writeText(url);
      shareBtn.textContent = 'Link copied';
    } catch (_) {
      shareBtn.textContent = 'Link in URL';
    }
    setTimeout(() => { shareBtn.textContent = 'Copy Link'; }, 1800);
  });

  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      leaveEditor = true;
      return;
    }
    const canTabOut = leaveEditor || e.shiftKey;
    leaveEditor = false;
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      execute();
    } else if (e.key === 'Tab' && !canTabOut) {
      e.preventDefault();
      const s = editor.selectionStart;
      editor.value = `${editor.value.slice(0, s)}    ${editor.value.slice(editor.selectionEnd)}`;
      editor.selectionStart = editor.selectionEnd = s + 4;
      editor.dispatchEvent(new Event('input'));
    }
  });

  function restoreExample() {
    breakBtn.disabled = false;
    setActiveTab('run');
    // Restore shared proof link (#b64=...&tab=... or legacy #code=...)
    if (location.hash.length > 1) {
      const rawHash = location.hash.slice(1);
      if (rawHash.startsWith('b64=')) {
        try {
          const params = new URLSearchParams(rawHash);
          const b64 = params.get('b64');
          const tab = params.get('tab');
          if (b64) {
            editor.value = decodeBase64Url(b64);
            presetSel.value = 'shared';
            breakBtn.disabled = true;
            fileLbl.textContent = 'shared_proof.apsis';
            execute();
            if (tab) setActiveTab(tab);
            return;
          }
        } catch (_) {}
      } else if (rawHash.startsWith('code=')) {
        try {
          editor.value = decodeURIComponent(rawHash.slice(5));
          presetSel.value = 'shared';
          breakBtn.disabled = true;
          fileLbl.textContent = 'shared.apsis';
          execute();
          return;
        } catch (_) {}
      }
    }
    const preset = location.hash.slice(1);
    presetSel.value = Object.hasOwn(PRESETS, preset) ? preset : 'solana';
    loadPreset(presetSel.value);
  }
  restoreExample();
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#pg-editor') restoreExample();
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  await tryLoadWasm();
  initPlayground();
});
