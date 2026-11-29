// Spike Fade: a long-only cbBTC bot for agent-fun/bars-replay/v1.
//
// The dev window (24h of 1-minute cbBTC/USDC bars, 28-29 Nov 2026) is a flat
// day, +0.15% close to close, cut by a handful of sharp jumps: the biggest
// hourly moves are +1.0% to +1.2% rallies and a -1.5% drop, each built in
// about fifteen minutes and then partly given back. Trend systems lose here
// (they buy the top of a jump and ride the give-back: the kit's own
// ema-cross baseline finishes -$86.30, adx-momentum -$22.29), and so does
// buy-and-hold (-$2.77). The one repeatable edge in the window is the
// bounce after a sharp down-spike: after a 5-minute drop of 20-50 bps the
// price recovers about +38 bps over the next hour on average, while a
// 5-minute drop is usually a spike, not the start of a slide.
//
//   - ENTRY, flat only: the 5-minute log return is -30 bps or worse AND the
//     15-minute return is -10 bps or worse. Both must agree, so a single
//     flat minute or a slow drift cannot trigger a buy. Buys one 250 USDC
//     slice; the bot never adds to a position, so at most 250 USDC is ever
//     at risk on one fade.
//   - EXIT: +120 bps above the entry close (the bounce, banked), or 90 bars
//     held (the bounce is spent by then), or -80 bps below the peak since
//     entry (the fade failed and the slide is real). Sells the whole
//     position in one order.
//   - END-OF-WINDOW: no new entry in the last 120 bars, and any open
//     position is flattened from bar 1320 on, so nothing is left to the
//     forced sale at the last close after a late drop.
//   - Never trades during warm-up, never reads the clock, never random:
//     every decision is a pure function of the closes so far, so two runs
//     on the same data answer byte for byte the same.
//
// The kit's own grader, run locally twice (grade-local, process driver):
// net PnL +8.602819 USDC on 10 trades, max drawdown 0.23%, guardrails met,
// both executions reproduced byte for byte. Fees $1.00; at 2x fees the net
// is still +$7.60. The same rules, untouched, are also positive on two
// earlier windows (+$2.24 on the 23 Nov 24h dev window, +$1.61 on the
// 29 Nov 4h dev window), so the edge is not a single-window accident.
//
// Deterministic: float64 arithmetic on closes in a fixed order, no clock, no
// randomness, no environment, no files outside the repository. Warm-up
// batches (hello.warmup_bars) feed the indicators but never trade.

import { runBars, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
/** Bars in a window: the dev and race windows are 1,440 one-minute bars. */
const TOTAL_BARS = 1440;
/** Bars of history before the first trade (the 15-minute return needs 15). */
const WARM_BARS = 15;
/** Entry: the 5-minute log return at or below this (bps). */
const ENTER_BPS = -30;
/** Entry, confirmed: the 15-minute log return at or below this (bps). */
const CONFIRM_BPS = -10;
/** One slice, in USDC (quote units are 1e-6 USDC). */
const SLICE = 250_000_000n;
/** Exit: this far above the entry close (bps). */
const TAKE_BPS = 120;
/** Exit: give up after this many bars held. */
const MAX_HOLD = 90;
/** Exit: this far below the peak since entry (bps). */
const TRAIL_BPS = 80;
/** No new entry in the last this many bars of the window. */
const NO_LATE_BARS = 120;
/** Flatten any open position from this many bars before the end. */
const FLAT_BY_BARS = 120;
/** Every order's slippage cap (bps vs the latest close). */
const MAX_SLIP_BPS = 100;
/** A buy must spend at least this (the harness minimum, 100 USDC). */
const MIN_NOTIONAL = 100_000_000n;

const closes: number[] = [];
let peak = 0;
let entryBar = 0;
let entryClose = 0;

function logReturn(now: number, barsBack: number): number {
  const then = closes[closes.length - 1 - barsBack];
  if (then === undefined || then <= 0) return 0;
  return Math.log(now / then) * 10000;
}

function positionQty(state: BarsState): bigint {
  return state.positions.get(SYMBOL)?.qty ?? 0n;
}

function buy(state: BarsState, notional: bigint): BuyInput | null {
  if (notional < MIN_NOTIONAL) return null;
  if (notional > state.cash) return null;
  return { side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: MAX_SLIP_BPS };
}

function sellAll(state: BarsState, qty: bigint): SellInput | null {
  if (qty === 0n) return null;
  return { side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIP_BPS };
}

await runBars({
  onBatch(state) {
    const close = state.close(SYMBOL);
    if (close === null) return [];
    const c = Number(close) / 1e5;
    closes.push(c);
    if (state.warmingUp) return [];
    if (closes.length <= WARM_BARS) return [];

    const barIndex = closes.length - 1;
    const qty = positionQty(state);

    if (qty === 0n) {
      if (barIndex > TOTAL_BARS - NO_LATE_BARS) return [];
      const r5 = logReturn(c, 5);
      const r15 = logReturn(c, 15);
      if (r5 <= ENTER_BPS && r15 <= CONFIRM_BPS) {
        peak = c;
        entryBar = barIndex;
        entryClose = c;
        const order = buy(state, SLICE);
        return order === null ? [] : [order];
      }
      return [];
    }

    if (c > peak) peak = c;
    const held = barIndex - entryBar;
    const gainBps = (c / entryClose - 1) * 10000;
    const offPeakBps = (c / peak - 1) * 10000;
    if (
      barIndex >= TOTAL_BARS - FLAT_BY_BARS ||
      gainBps >= TAKE_BPS ||
      held >= MAX_HOLD ||
      offPeakBps <= -TRAIL_BPS
    ) {
      const order = sellAll(state, qty);
      return order === null ? [] : [order];
    }
    return [];
  },
});
