# stark-crypto-quant-calculators

Zero-dependency JavaScript & Python formulas for crypto perpetuals, prediction markets, DeFi, and portfolio risk — powering the free web calculators at tools.stark-bot.com.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Pure functions, no runtime dependencies, no network calls. Every formula matches the live calculator it links to, so results are identical to [tools.stark-bot.com](https://tools.stark-bot.com).

- **JavaScript** (`js/calculators.js`): all 15 calculators. Works in Node.js (CommonJS) and in the browser (`window.StaRKQuant`).
- **Python** (`python/calculators.py`): the 9 core quant formulas, with docstrings.

## Calculators

| # | Calculator | What it computes | Formula summary | Live tool |
|---|------------|------------------|-----------------|-----------|
| 1 | Perp Liquidation & Position Sizer | Risk-based size and liquidation price for leveraged perps | `qty = (balance × risk%) / \|entry − stop\| · liq_long ≈ entry × (1 − 1/L + mm) · liq_short ≈ entry × (1 + 1/L − mm)` | [perp-liquidation-calculator](https://tools.stark-bot.com/perp-liquidation-calculator) |
| 2 | Funding Rate Cost & APR | Funding paid/received and annualized APR | `cashflow = ∓ notional × rate × (24 / interval_h) × days · APR = \|rate\| × intervals/day × 365` | [funding-rate-calculator](https://tools.stark-bot.com/funding-rate-calculator) |
| 3 | Leverage ROE & Fee Breakeven | Gross/net PnL, ROE and fee-adjusted breakeven exit | `PnL = qty × Δprice · ROE = net PnL / collateral · BE_long = entry × (1 + f_in) / (1 − f_out)` | [leverage-roe-calculator](https://tools.stark-bot.com/leverage-roe-calculator) |
| 4 | Position Size & Stop-Loss | Fee-adjusted size for a fixed risk budget, net R:R | `qty = risk$ / (\|entry − stop\| + (entry + stop) × fee) · BE win rate = 1 / (1 + net R:R)` | [crypto-position-size-calculator](https://tools.stark-bot.com/crypto-position-size-calculator) |
| 5 | Polymarket Kelly Bet Sizer | Edge, EV and fractional Kelly stake for binary contracts | `b = (1 − c) / c · f* = (p − c) / (1 − c) · stake = bankroll × min(1, f* × multiplier)` | [polymarket-kelly-calculator](https://tools.stark-bot.com/polymarket-kelly-calculator) |
| 6 | Polymarket Arbitrage | Yes+No pair cost, locked profit and fair probabilities | `arb if (yes + no) × (1 + fee) < 1 · profit = stake / cost − stake · fair P(yes) = yes / (yes + no)` | [polymarket-arbitrage-calculator](https://tools.stark-bot.com/polymarket-arbitrage-calculator) |
| 7 | 2× / 5× / 10× Profit Ladder | Partial take-profit plan and moonbag value | `proceeds_k = tokens × sell%_k × entry × k · moonbag = remaining tokens × 10 × entry` | [crypto-profit-ladder](https://tools.stark-bot.com/crypto-profit-ladder) |
| 8 | FDV & Market Cap | Market cap, FDV, dilution and implied target price | `mcap = price × circulating · FDV = price × total · implied = target mcap / circulating` | [fdv-market-cap-calculator](https://tools.stark-bot.com/fdv-market-cap-calculator) |
| 9 | Crypto DCA Simulator | Average entry, ROI and DCA vs lump-sum | `avg = invested / Σ(amount / price_i) · value = coins × final price` | [crypto-dca-calculator](https://tools.stark-bot.com/crypto-dca-calculator) |
| 10 | Airdrop & Points Value | Expected airdrop value from points share | `value = FDV × airdrop% × (your points / total points) − gas` | [airdrop-value-calculator](https://tools.stark-bot.com/airdrop-value-calculator) |
| 11 | Impermanent Loss | 50/50 AMM IL vs HODL, net of fees | `IL = 2√k / (1 + k) − 1 · LP = deposit × √(rA × rB) · HODL = deposit × ½(rA + rB)` | [impermanent-loss-calculator](https://tools.stark-bot.com/impermanent-loss-calculator) |
| 12 | Staking APR → APY | Compounded APY, rewards and price-drop breakeven | `APY = (1 + APR/n)^n − 1 · final = principal × (1 + APR/n)^(n × t)` | [staking-apy-calculator](https://tools.stark-bot.com/staking-apy-calculator) |
| 13 | Crypto Tax Estimator | Capital gains, TDS and net after-tax profit | `taxable = proceeds − (cost + fees) · tax = max(0, taxable) × rate + proceeds × TDS%` | [crypto-tax-calculator](https://tools.stark-bot.com/crypto-tax-calculator) |
| 14 | Crypto CAGR | CAGR, total return, doubling time | `CAGR = (final / initial)^(1 / years) − 1 · doubling = ln 2 / ln(1 + CAGR)` | [crypto-cagr-calculator](https://tools.stark-bot.com/crypto-cagr-calculator) |
| 15 | AI Media Cost | Paid AI media stack cost vs free/open-source stack | `monthly = minutes × 0.24 + shorts × 1.75 + images × 0.04 + 29` | [ai-media-cost-calculator](https://tools.stark-bot.com/ai-media-cost-calculator) |

## Quick start

### JavaScript

```bash
git clone https://github.com/StaRKCrypto/crypto-quant-calculators.git
cd crypto-quant-calculators
npm test
```

```js
const q = require("./js/calculators.js");

// Quarter-Kelly stake: market prices YES at 50c, you estimate 60%
const k = q.kellyCriterion({ marketPriceCents: 50, trueProbPct: 60, bankroll: 1000, kellyMult: 0.25 });
console.log(k.betSize); // 50

// Liquidation price of a 10x long
const liq = q.perpLiquidation({ side: "long", balance: 10000, riskPct: 1, entry: 100, stopLoss: 95, leverage: 10 });
console.log(liq.liqPrice, liq.qty); // 90.5, 20

// Impermanent loss after a 2x price move
console.log(q.impermanentLoss({ depositUsd: 10000, tokenAChangePct: 100, tokenBChangePct: 0 }).ilPct); // ≈ -5.72

// Look up a calculator by its live-page slug
q.calculators["crypto-cagr-calculator"]({ initialValue: 1000, finalValue: 8000, years: 3 }).cagrPct; // 100
```

In the browser: `<script src="js/calculators.js"></script>` then use `StaRKQuant.fundingRate({ ... })`.

Every JS function takes one options object and returns an object with `error` (`null` on success, otherwise a message).

### Python

```bash
python3 -m unittest python/test_calculators.py
```

```python
import sys
sys.path.insert(0, "python")
import calculators as c

k = c.kelly_criterion(market_price_cents=50, true_prob_pct=60, bankroll=1000, kelly_mult=0.25)
print(k["bet_size"])  # 50.0

f = c.funding_rate(notional=10000, funding_rate_pct=0.01, holding_days=30, side="long")
print(f["total_cashflow"], f["annualized_apr_pct"])  # -90.0, 10.95

arb = c.polymarket_arbitrage(yes_price=0.48, no_price=0.49, stake=970)
print(arb["is_arb"], arb["net_profit"])  # True, 30.0
```

Python functions take keyword or positional arguments and return a `dict` with an `"error"` key.

## Tests

```bash
npm test                                        # node js/test.js
python3 -m unittest python/test_calculators.py  # or: npm run test:python
```

## Units

- Percentages are passed as plain numbers (`7.5` means 7.5%).
- Polymarket Yes/No prices are in dollars between 0 and 1; the Kelly calculator takes the market price in cents (1–99).
- Liquidation prices are approximations for isolated margin and ignore fees and funding; always check your exchange's own liquidation estimate.

## Disclaimer

These formulas are for education and research only and are not financial, tax, or investment advice.

## Links

- Free calculators: [tools.stark-bot.com](https://tools.stark-bot.com)
- StaRK Bots: [stark-bot.com](https://stark-bot.com)
- X: [@StaRKCryptoBots](https://x.com/StaRKCryptoBots)
- YouTube: [@starkscryptobots](https://www.youtube.com/@starkscryptobots)
- Instagram: [@starkcryptobots](https://www.instagram.com/starkcryptobots/)

## License

[MIT](LICENSE) © 2026 StaRK Systems

## Offline Excel & Google Sheets Toolkit ($19)

Want these formulas inside ready-to-use **Microsoft Excel & Google Sheets** workbooks with a 50-row Perp Trade Journal, Equity Curve dashboard, Polymarket Brier-Score tracker, and a 7-page Quant Risk Playbook PDF?

👉 **[StaRK Quant Trader Toolkit (v1.0) — $19 on Gumroad](https://starksystems.gumroad.com/l/stark-quant-toolkit)** (1,668 audited formulas, 0 macros, one-time purchase).
