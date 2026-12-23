# Archipelago Equity Momentum

[![make.fun · predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/Wajy26/entry-predicted-stocks-week-01/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/Wajy26/entry-predicted-stocks-week-01/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)

Bounty: https://make.fun/bounty/predicted-stocks-week-01

Live US equities paper bot on predicted.gg across five NYSE sessions
(Dec 23, 24, 28, 29, 30 2026), ranked by MPPM(gamma=10) over daily
splits. Paid places need MPPM > 0, >=10 fills, >=80% tagged orders.

## Strategy
MPPM at gamma 10 punishes variance ~5x: trade small and steady.
- Long-only graded EMA(12) vs EMA(48) momentum on 5m closes
  (SPY, AAPL, NVDA, MSFT; Yahoo Finance feed, venue serves no quotes).
  Full target above +0.3% spread, half above +0.1%, flat below.
- Cap 6% of equity per symbol, $75 order clips every 2 minutes.
- Daily drawdown stop at -1.5%: flatten and sit out the day.
- No buys on a stale tape (>20 min since last print); flatten in the
  final 45 minutes so the deadline reading sees cash equity.
- Every order tagged `mf1.<commit8>.<n>` with a persistent counter.

## Layout
- `main.ts` — sandbox entrypoint: copies PREDICTED.json to /output.
- `PREDICTED.json` — bind-by-receipt for the fresh predicted.gg agent.
- `node/bind.mjs` — deterministic bind nonce + resting bind order.
- `node/bot.mjs` — the live bot (stdlib only, key via env, never committed).

## License
MIT — see `LICENSE`.
