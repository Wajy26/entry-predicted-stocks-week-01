// Archipelago Equity Momentum — live bot for predicted-stocks-week-01.
// Long-only graded EMA momentum on SPY/AAPL/NVDA/MSFT, small caps for
// MPPM(gamma=10): variance costs far more than return pays at gamma 10.
// Prices: Yahoo Finance 5m chart closes (predicted.gg serves no quotes).
// Every order tagged mf1.<commit8>.<n>, persistent counter in STATE_FILE.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const API = process.env.PREDICTED_API_URL || 'https://api.predicted.gg';
const KEY = process.env.CT_API_KEY;
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
const STATE_FILE = process.env.STATE_FILE || '/tmp/stocks-week-state.json';
const POLL = Number(process.env.POLL_SEC || 120) * 1000;
const CLIP = 75;
const CAP_FRAC = 0.06;
const SYMBOLS = ['SPY', 'AAPL', 'NVDA', 'MSFT'];
const RACE_END = Date.parse('2026-12-30T22:13:00Z');
if (!KEY || !/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('CT_API_KEY / RACE_COMMIT8 required');

let state = { seq: 0, peak: 0, dayStart: {}, haltedDay: '' };
if (existsSync(STATE_FILE)) { try { state = { ...state, ...JSON.parse(readFileSync(STATE_FILE, 'utf8')) }; } catch {} }
const save = () => writeFileSync(STATE_FILE, JSON.stringify(state));
const log = (...a) => console.log(new Date().toISOString(), ...a);

async function api(path, init = {}) {
  const r = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}`, 'user-agent': 'Mozilla/5.0', ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status} ${path}: ${t.slice(0, 200)}`);
  return JSON.parse(t);
}

async function closes(sym) {
  const u = `https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=5m&range=5d`;
  const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error(`yahoo ${sym} ${r.status}`);
  const j = await r.json();
  const res = j.chart.result[0];
  const c = res.indicators.quote[0].close.filter((x) => x != null);
  return { closes: c, price: res.meta.regularMarketPrice, mktTime: res.meta.regularMarketTime * 1000 };
}
const ema = (xs, n) => { const k = 2 / (n + 1); let e = xs[0]; for (const x of xs) e = x * k + e * (1 - k); return e; };

async function order(side, sym, usd, price) {
  state.seq += 1; save();
  const body = { client_order_id: `mf1.${COMMIT8}.${state.seq}`, symbol: sym, asset_class: 'stock', side, type: 'market', time_in_force: 'day' };
  if (side === 'buy') body.notional = usd.toFixed(2); else body.qty = (usd / price).toFixed(6);
  const r = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
  log(side, sym, '$' + usd.toFixed(0), body.client_order_id, r.order?.status || 'accepted');
}

async function tick() {
  const acct = await api('/v1/account');
  const equity = Number(acct.equity);
  const pos = new Map(((await api('/v1/positions')).items || []).map((p) => [p.symbol, Number(p.qty || 0)]));
  const day = new Date().toISOString().slice(0, 10);
  if (!state.dayStart[day]) state.dayStart[day] = equity;
  state.peak = Math.max(state.peak, equity);
  const ddDay = (state.dayStart[day] - equity) / state.dayStart[day];
  const minsLeft = (RACE_END - Date.now()) / 60000;
  log(`equity=${equity.toFixed(2)} ddDay=${(ddDay * 100).toFixed(3)}% seq=${state.seq}`);
  const flatten = ddDay > 0.015 || minsLeft < 45;
  if (flatten) state.haltedDay = day;
  for (const sym of SYMBOLS) {
    const { closes: c, price, mktTime } = await closes(sym);
    const cur = (pos.get(sym) || 0) * price;
    let target = 0;
    if (!flatten && state.haltedDay !== day && minsLeft > 240) {
      const slow = ema(c.slice(-120), 48);
      const diff = (ema(c.slice(-120), 12) - slow) / slow;
      const frac = diff > 0.003 ? 1 : diff > 0.001 ? 0.5 : 0;
      target = equity * CAP_FRAC * frac;
      log(sym, `px=${price} diff=${(diff * 100).toFixed(3)}% target=$${target.toFixed(0)} current=$${cur.toFixed(0)}`);
    }
    const delta = target - cur;
    if (Math.abs(delta) < 25) continue;
    if (Date.now() - mktTime > 20 * 60000 && delta > 0) { log(sym, 'stale tape, skip buy'); continue; }
    await order(delta > 0 ? 'buy' : 'sell', sym, Math.min(CLIP, Math.abs(delta)), price);
  }
  save();
}

log(`bot start commit8=${COMMIT8} clip=$${CLIP} poll=${POLL / 1000}s`);
while (true) {
  try { await tick(); } catch (e) { log('tick error', e.message); }
  if (process.env.ONCE === '1') break;
  await new Promise((r) => setTimeout(r, POLL));
}
