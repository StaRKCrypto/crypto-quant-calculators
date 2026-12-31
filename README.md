# stark-crypto-quant-calculators

Zero-dependency JavaScript and Python formulas for crypto perpetuals, prediction markets, DeFi, and portfolio risk. These are the same pure-math functions that power the free web calculators at [tools.stark-bot.com](https://tools.stark-bot.com).

[![PyPI](https://img.shields.io/pypi/v/stark-quant.svg)](https://pypi.org/project/stark-quant/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<p align="center">
  <img src="assets/cqc-python.gif" alt="Using stark-quant from Python: Kelly stake, liquidation price and funding cost" width="820">
</p>
<p align="center">
  <img src="assets/tools-hub.png" alt="The free web calculators at tools.stark-bot.com that use these formulas" width="900">
</p>

Pure functions, no runtime dependencies, no network calls. Every formula matches the live calculator it links to, so results are identical to [tools.stark-bot.com](https://tools.stark-bot.com).

- **Python** (`pip install stark-quant`, source in `src/stark_quant`): all 15 calculators. Python 3.8+, fully typed.
- **JavaScript** (`js/calculators.js`): all 15 calculators. Works in Node.js (CommonJS) and in the browser (`window.StaRKQuant`).
- **Standalone Python module** (`python/calculators.py`): the original in-repo formulas, kept so existing imports and tests keep working.

## Install

```bash
pip install stark-quant
```

## Usage

```python
from stark_quant import kelly_criterion, perp_liquidation, funding_rate

# Quarter-Kelly stake: market prices YES at 50c, you estimate 60%
k = kelly_criterion(market_price_cents=50, true_prob_pct=60, bankroll=1000, kelly_mult=0.25)
print(round(k["bet_size"], 2))  # 50.0

# Liquidation price of a 10x long
liq = perp_liquidation(balance=10000, risk_pct=1, entry=100, stop_loss=95, leverage=10)
print(liq["liq_price"], liq["qty"])  # 90.5 20.0

# Funding cost of holding a long for 30 days at +0.01% per 8h
f = funding_rate(notional=10000, funding_rate_pct=0.01, holding_days=30, side="long")
print(f["total_cashflow"], f["annualized_apr_pct"])  # -90.0 10.95
```

Python functions take keyword or positional arguments and return a `dict` with an `"error"` key (`None` on success).

### JavaScript

Clone this repository to use the JavaScript library:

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
```

In the browser: `<script src="js/calculators.js"></script>` then use `StaRKQuant.fundingRate({ ... })`.

Every JS function takes one options object and returns an object with `error` (`null` on success, otherwise a message).

## 🔗 Quick links

| | |
|---|---|
| 📈 **Live web scanners & 40+ free tools** | [tools.stark-bot.com](https://tools.stark-bot.com): funding-rate arb, Polymarket Dutch-book, perp OI & basis and liquidation-risk scanners, plus free quant calculators |
| 🔔 **Instant Telegram funding & Polymarket alerts** | [@Starkquantalerts_bot](https://t.me/Starkquantalerts_bot) · delayed public feed: [@starkquantfeed](https://t.me/starkquantfeed) |
| 📝 **Full $0/mo architecture playbook** | [How We Built a $0/mo Crypto Quant Tools & Alerts Stack](https://stark-bot.com/blog/zero-dollar-crypto-quant-stack/) · more at [stark-bot.com/blog](https://stark-bot.com/blog/) |
| 🛠️ **Custom quant bot builds** | [stark-bot.com/services](https://stark-bot.com/services/): custom quant / trading bots, alert infrastructure and AI voice agents |

> ### 🆕 StaRK All-Access Quant Bundle v1: $39 (save 35%)
> Every StaRK Systems spreadsheet in one download: **all 8 Excel/Google Sheets workbooks + 4 PDF playbooks** (perps, funding arb, Polymarket, India crypto tax). Bought separately, the 5 products cost $60.
> **[→ Get the All-Access Quant Bundle on Gumroad](https://starksystems.gumroad.com/l/all-access-quant-bundle)**
>
> **Cross-venue funding arb:** match every perp listed on 2+ venues and rank the best delta-neutral long/short pairs by net APR after fees → [Live Cross-Venue Perp Funding Arbitrage Matrix](https://tools.stark-bot.com/live-funding-arb-matrix) (1,262 markets, 263 matched cross-venue pairs)

## Library formulas

The JavaScript library and the Python `stark-quant` package implement the 15 core calculators below.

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

## Free web tools

All **40+ free tools** at [tools.stark-bot.com](https://tools.stark-bot.com), including **5 live browser scanners**, run entirely in the browser: no sign-up, no server-side calculation, and no data leaves the page.

### Live browser scanners

**5 live scanners**, all free and running in your browser:

| # | Tool | What it shows | Link |
|---|------|---------------|------|
| 1 | **Live Cross-Venue Perp Funding Arbitrage Matrix** 🆕 | Matches every perp listed on 2+ of Hyperliquid, Bybit, Lighter and dYdX v4 (**1,262 markets, 263 matched cross-venue pairs**) and ranks the best delta-neutral long/short pair per symbol by gross and net spread APR after maker/taker fees, with fee break-even hours and daily/monthly USD yield | [live-funding-arb-matrix](https://tools.stark-bot.com/live-funding-arb-matrix) |
| 2 | Live Liquidation Risk & Crowding Scanner | 0–100 squeeze-risk scores from live funding APR, OI / 24h volume and spot-perp basis across Hyperliquid, Bybit, Lighter and dYdX v4 (450+ perp markets, $14B+ live OI) | [live-liquidation-risk-scanner](https://tools.stark-bot.com/live-liquidation-risk-scanner) |
| 3 | Live Perp Funding Rate & Arbitrage Scanner (Cross-Venue Funding Arb) | Cross-venue funding matrix: live public perp funding rates across Hyperliquid, Lighter, Binance, Bybit and dYdX, normalized to 1h, 8h and annualized APR and ranked by funding spread | [live-funding-rate-scanner](https://tools.stark-bot.com/live-funding-rate-scanner) |
| 4 | Live Perp OI & Basis Scanner | Live open interest, 24h volume and spot-perp basis (contango/backwardation) across perp venues | [perp-oi-basis-scanner](https://tools.stark-bot.com/perp-oi-basis-scanner) |
| 5 | Live Polymarket Arbitrage & Certainty Yield Scanner | Live Polymarket order books scanned for multi-outcome Dutch-book mispricings and 90–99¢ near-expiry certainty yields | [polymarket-live-scanner](https://tools.stark-bot.com/polymarket-live-scanner) |

### Perps, leverage & risk

| Tool | What it computes | Link |
|------|------------------|------|
| Perp Liquidation & Position Sizer | Risk-based position size, margin and isolated liquidation price | [perp-liquidation-calculator](https://tools.stark-bot.com/perp-liquidation-calculator) |
| Bitcoin (BTC) Perpetual Liquidation Calculator | BTC liquidation price, risk-based size and R-multiple targets, pre-filled for BTC | [btc-liquidation-calculator](https://tools.stark-bot.com/btc-liquidation-calculator) |
| Ethereum (ETH) Perpetual Liquidation Calculator | ETH liquidation price, risk-based size and R-multiple targets, pre-filled for ETH | [eth-liquidation-calculator](https://tools.stark-bot.com/eth-liquidation-calculator) |
| Solana (SOL) Perpetual Liquidation Calculator | SOL liquidation price, risk-based size and R-multiple targets, pre-filled for SOL | [sol-liquidation-calculator](https://tools.stark-bot.com/sol-liquidation-calculator) |
| Crypto Perp Liquidation Price Calculator (Cross & Isolated) | Liquidation price, distance to liquidation, bankruptcy price and margin-call buffer for longs and shorts on Hyperliquid, Bybit, Lighter and dYdX v4, cross or isolated margin | [crypto-perp-liquidation-price-calculator](https://tools.stark-bot.com/crypto-perp-liquidation-price-calculator) |
| Hyperliquid Liquidation Price & Margin Calculator | Hyperliquid liquidation price for cross and isolated margin, position size and risk | [hyperliquid-liquidation-calculator](https://tools.stark-bot.com/hyperliquid-liquidation-calculator) |
| Bybit USDT Perpetual Position Size Calculator | Bybit position size, stop-loss, risk-reward and fees for USDT perpetuals | [bybit-perp-position-size-calculator](https://tools.stark-bot.com/bybit-perp-position-size-calculator) |
| Crypto Spot-Perp Basis & Cash-and-Carry APR | Basis in contango/backwardation and annualized cash-and-carry yield | [crypto-perp-basis-carry-calculator](https://tools.stark-bot.com/crypto-perp-basis-carry-calculator) |
| Position Size & Stop-Loss | Fee-adjusted size for a fixed risk budget and net reward-to-risk | [crypto-position-size-calculator](https://tools.stark-bot.com/crypto-position-size-calculator) |
| Leverage PnL, ROE & Fee Breakeven | Gross/net PnL, ROE and fee-adjusted breakeven exit | [leverage-roe-calculator](https://tools.stark-bot.com/leverage-roe-calculator) |
| Leverage Trading Fee & Breakeven | How maker/taker fees scale with leverage, net PnL and ROE after round-trip fees | [crypto-leverage-fees-calculator](https://tools.stark-bot.com/crypto-leverage-fees-calculator) |

### Funding rates

| Tool | What it computes | Link |
|------|------------------|------|
| Funding Rate Cost & APR | Funding paid or received over a holding period and annualized APR | [funding-rate-calculator](https://tools.stark-bot.com/funding-rate-calculator) |
| Hyperliquid 1-Hour Funding Rate APR | Hourly funding payment, daily cost or yield, APR and breakeven price move | [hyperliquid-funding-calculator](https://tools.stark-bot.com/hyperliquid-funding-calculator) |
| Binance Futures 8-Hour Funding Rate | Funding per 8h interval, daily and 30-day cost, APR and breakeven price move | [binance-funding-rate-calculator](https://tools.stark-bot.com/binance-funding-rate-calculator) |
| Hyperliquid Funding Rate & Carry APR Calculator | Hyperliquid hourly funding payments and annualized carry APR | [hyperliquid-funding-rate-calculator](https://tools.stark-bot.com/hyperliquid-funding-rate-calculator) |
| Lighter vs Hyperliquid Funding Arbitrage | Delta-neutral funding spread between Lighter (0% fees) and Hyperliquid, net carry and APR | [lighter-vs-hyperliquid-funding-arb](https://tools.stark-bot.com/lighter-vs-hyperliquid-funding-arb) |

### Polymarket & prediction markets

| Tool | What it computes | Link |
|------|------------------|------|
| Polymarket Kelly Criterion Sizer | Edge, expected value and fractional Kelly stake for binary contracts | [polymarket-kelly-calculator](https://tools.stark-bot.com/polymarket-kelly-calculator) |
| Polymarket Kelly Criterion & Bankroll Bet Sizer | Exact YES/NO Kelly fraction, full, half and quarter Kelly stakes, EV, ROI, edge in bps, drawdown risk and multi-bet correlation adjustment | [polymarket-kelly-criterion-calculator](https://tools.stark-bot.com/polymarket-kelly-criterion-calculator) |
| Polymarket Kelly Sizing & Bankroll Guide | Guide plus live calculator on Kelly fractions and quarter-Kelly bankroll protection | [polymarket-kelly-guide](https://tools.stark-bot.com/polymarket-kelly-guide) |
| Polymarket Arbitrage & Implied Probability | Yes+No pair cost, locked profit and no-vig fair probabilities | [polymarket-arbitrage-calculator](https://tools.stark-bot.com/polymarket-arbitrage-calculator) |
| Polymarket Multi-Outcome Dutch-Book Calculator | Checks whether the sum of Yes prices across outcomes is below $1.00 and sizes the locked-profit basket | [polymarket-dutch-book-calculator](https://tools.stark-bot.com/polymarket-dutch-book-calculator) |
| Polymarket 90–99¢ Certainty APR Calculator | Annualized yield and tail-risk for buying near-certain outcomes close to expiry | [polymarket-certainty-apr-calculator](https://tools.stark-bot.com/polymarket-certainty-apr-calculator) |

### Portfolio, DeFi & airdrops

| Tool | What it computes | Link |
|------|------------------|------|
| 2x / 5x / 10x Profit-Taking Ladder | Partial take-profit plan and remaining moonbag value | [crypto-profit-ladder](https://tools.stark-bot.com/crypto-profit-ladder) |
| FDV, Market Cap & Unlock Dilution | Market cap, FDV, dilution and implied target price | [fdv-market-cap-calculator](https://tools.stark-bot.com/fdv-market-cap-calculator) |
| DCA Simulator & Lump Sum Comparator | Average entry, ROI and DCA vs lump-sum | [crypto-dca-calculator](https://tools.stark-bot.com/crypto-dca-calculator) |
| Weekly USDT DCA | 52 weekly USDT buys: invested, cost basis, coins accumulated and ROI across price paths | [usdt-dca-calculator](https://tools.stark-bot.com/usdt-dca-calculator) |
| Airdrop & Points Value | Expected airdrop value from points share, FDV scenarios and gas | [airdrop-value-calculator](https://tools.stark-bot.com/airdrop-value-calculator) |
| Airdrop Points Value & Gas ROI | Value per point, pro-rata allocation, net profit after gas, ROI and breakeven FDV | [airdrop-points-roi-calculator](https://tools.stark-bot.com/airdrop-points-roi-calculator) |
| LP Impermanent Loss & Fee Breakeven | 50/50 AMM impermanent loss vs HODL, net of fees | [impermanent-loss-calculator](https://tools.stark-bot.com/impermanent-loss-calculator) |
| Staking APR-to-APY | Compounded APY, rewards and price-drop breakeven | [staking-apy-calculator](https://tools.stark-bot.com/staking-apy-calculator) |
| CAGR & Compounding Return | CAGR, total return and doubling time | [crypto-cagr-calculator](https://tools.stark-bot.com/crypto-cagr-calculator) |

### Tax

| Tool | What it computes | Link |
|------|------------------|------|
| Crypto Capital Gains & Tax Estimator | Capital gains, TDS and net after-tax profit (US, India, UK) | [crypto-tax-calculator](https://tools.stark-bot.com/crypto-tax-calculator) |
| India Crypto Tax (30% VDA + 1% TDS) | Tax on VDA gains under Section 115BBH, 1% TDS under Section 194S, and net profit | [india-crypto-tax-calculator](https://tools.stark-bot.com/india-crypto-tax-calculator) |
| India 1% Crypto TDS Calculator (Section 194S) | 1% TDS deducted on crypto transfers, 30% + 4% cess VDA tax and net proceeds | [india-crypto-1-percent-tds-calculator](https://tools.stark-bot.com/india-crypto-1-percent-tds-calculator) |

### Creators

| Tool | What it computes | Link |
|------|------------------|------|
| AI Media & Video Pipeline Cost Estimator | Monthly cost of a paid AI media stack vs a free/open-source stack | [ai-media-cost-calculator](https://tools.stark-bot.com/ai-media-cost-calculator) |

## More examples

### JavaScript

```js
const q = require("./js/calculators.js");

// Impermanent loss after a 2x price move
console.log(q.impermanentLoss({ depositUsd: 10000, tokenAChangePct: 100, tokenBChangePct: 0 }).ilPct); // ≈ -5.72

// Look up a calculator by its live-page slug
q.calculators["crypto-cagr-calculator"]({ initialValue: 1000, finalValue: 8000, years: 3 }).cagrPct; // 100
```

### Standalone Python module

The original `python/calculators.py` module is still importable without installing the package:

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

## Tests

```bash
npm test                                        # node js/test.js
python3 -m unittest python/test_calculators.py  # or: npm run test:python
PYTHONPATH=src python3 -m unittest tests/test_original.py
PYTHONPATH=src python3 -m pytest tests          # stark-quant package tests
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

## Spreadsheets for Excel & Google Sheets

Prefer working offline in a spreadsheet? The same math is available as ready-to-use Microsoft Excel and Google Sheets workbooks on the [StaRK Systems Gumroad store](https://starksystems.gumroad.com):

| Product | Price | What's inside | Link |
|---------|-------|---------------|------|
| **StaRK All-Access Quant Bundle v1** | **$39 (save 35%)** | **All 8 Excel/Google Sheets workbooks + 4 PDF playbooks from the 5 products above ($60 separately)** | [all-access-quant-bundle](https://starksystems.gumroad.com/l/all-access-quant-bundle) |
| StaRK Perp Position Sizer (Lite) | $0+ (pay what you want) | Risk-based perp position sizing, stop-loss and liquidation estimates in a single lightweight workbook | [perp-sizer-lite](https://starksystems.gumroad.com/l/perp-sizer-lite) |
| StaRK Polymarket & Prediction Market Edge Workbook | $12 | 6 linked sheets (1,297 live formulas, 0 macros, Excel + Google Sheets) for Polymarket edge, sizing and arbitrage math | [polymarket-edge-workbook](https://starksystems.gumroad.com/l/polymarket-edge-workbook) |
| StaRK Perp Funding Arb & Delta-Neutral Tracker | $14 | Delta-neutral perp funding-rate arbitrage workbook plus a 5-page risk playbook for Hyperliquid, Lighter (0% fees), Bybit, dYdX v4 and Arcus | [perp-funding-arb-tracker](https://starksystems.gumroad.com/l/perp-funding-arb-tracker) |
| StaRK India Crypto Tax & 1% TDS Tracker (FY 2026–27) | $15 | 3-tab Section 115BBH / 194S workbook plus a 4-page quick guide for Indian crypto gains and TDS | [india-crypto-tax-tracker](https://starksystems.gumroad.com/l/india-crypto-tax-tracker) |
| StaRK Quant Trader Toolkit (v1.0) | $19 | 4-workbook suite with a 50-row Perp Trade Journal, equity curve dashboard and Polymarket Brier-score tracker, plus a 7-page Quant Risk Playbook PDF (0 macros) | [stark-quant-toolkit](https://starksystems.gumroad.com/l/stark-quant-toolkit) |

Use code `STARK10` for 10% off the StaRK Quant Trader Toolkit.

## Technical deep-dives

- [How 0% Fees Change Crypto Perp Funding Rate Arbitrage: Hyperliquid vs Lighter Math + Free Live Scanner (Dev.to)](https://dev.to/starksystems/how-0-fees-change-crypto-perp-funding-rate-arbitrage-hyperliquid-vs-lighter-math-free-live-k3p)
- [Two Prediction-Market Edges Most Traders Miss: Multi-Outcome Dutch-Book Arbitrage and 90–99¢ Certainty Yields (Medium)](https://medium.com/@jamesadams2998/two-prediction-market-edges-most-traders-miss-multi-outcome-dutch-book-arbitrage-and-90-99c-e08a282b972e)
- [India Crypto Tax Math Explained: Section 115BBH (30% + 4% Cess), 1% TDS (Section 194S) (Medium)](https://medium.com/@jamesadams2998/india-crypto-tax-math-explained-section-115bbh-30-4-cess-1-tds-section-194s-and-why-0ddccce6b39d)

## Contributing

Issues and pull requests are welcome. A few scoped starter tasks are labelled [good first issue](https://github.com/StaRKCrypto/crypto-quant-calculators/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22):

- [#1 Add TypeScript type definitions](https://github.com/StaRKCrypto/crypto-quant-calculators/issues/1)
- [#2 Port the remaining 6 JS calculators to Python](https://github.com/StaRKCrypto/crypto-quant-calculators/issues/2)
- [#3 Add a GitHub Actions CI workflow](https://github.com/StaRKCrypto/crypto-quant-calculators/issues/3)

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to run the tests.

## License

[MIT](LICENSE) © 2026 StaRK Systems
