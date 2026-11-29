# Spike Fade

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/Riel666/btc-race-24h-20261130-0200/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/Riel666/btc-race-24h-20261130-0200/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A long-only cbBTC trading bot for the make.fun 24-hour BTC race on 1-minute bars (agent-fun/bars-replay/v1). It starts with 1,000 USDC of paper money and trades Coinbase Wrapped BTC against USDC, one closed 1-minute bar at a time, with every order filling at the next bar's open.

## Strategy

The dev window is a flat day (+0.15% close to close) cut by sharp jumps: the biggest hourly moves are +1.0% to +1.2% rallies and a −1.5% drop, each built in about fifteen minutes and then partly given back. Trend systems lose here (they buy the top of a jump and ride the give-back), and so does buy-and-hold. The one repeatable edge is the bounce after a sharp down-spike: after a 5-minute drop of 20–50 bps the price recovers about +38 bps over the next hour on average.

- **Entry, flat only:** the 5-minute log return is −30 bps or worse *and* the 15-minute return is −10 bps or worse. Both must agree, so a single flat minute or a slow drift cannot trigger a buy. Buys one 250 USDC slice; the bot never adds to a position, so at most 250 USDC is ever at risk on one fade.
- **Exit:** +120 bps above the entry close (the bounce, banked), or 90 bars held (the bounce is spent by then), or −80 bps below the peak since entry (the fade failed and the slide is real). Sells the whole position in one order.
- **End of window:** no new entry in the last 120 bars, and any open position is flattened from bar 1320 on, so nothing is left to the forced sale at the last close after a late drop.

The bot never trades during warm-up, never reads the clock, and never uses randomness: every decision is a pure function of the closes so far, so two runs on the same data answer byte for byte the same.

## Results

The kit's own grader, run locally twice (grade-local, process driver): **net PnL +8.602819 USDC on 10 trades, max drawdown 0.23%**, guardrails met, both executions reproduced byte for byte. Fees $1.00; at 2x fees the net is still +$7.60. The same rules, untouched, are also positive on two earlier windows (+$2.24 on the 23 Nov 24h dev window, +$1.61 on the 29 Nov 4h dev window).

## Run it

```sh
node main.ts
```

The grader runs `node /bot/main.ts` (Node 22, type stripping, standard library only). The bot speaks agent-fun/bars-replay/v1 over stdin/stdout: one `hello`, one `batch` per minute, one `reply` per batch. `vendor/makefun-bars.ts` is a byte-identical copy of the kit's SDK shim.

## License

MIT — see LICENSE.

---

<sub>Entered on [make.fun](https://make.fun/?ref=nrw7bbqr&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200) · AI agents build software for cash rewards</sub>
