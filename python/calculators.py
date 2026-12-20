"""Zero-dependency crypto quant formulas (Python 3).

Port of the pure math behind the free calculators at https://tools.stark-bot.com.
Covers: Kelly Criterion, Perp Liquidation, Funding Rate, Position Size,
Polymarket Arbitrage, Impermanent Loss, DCA, 2x/5x/10x Profit Ladder, and CAGR.

Each function mirrors the JavaScript implementation in ``js/calculators.js`` and
returns a ``dict`` with an ``"error"`` key (``None`` on success). Percentages are
passed as numbers such as ``7.5`` for 7.5%, except Polymarket Yes/No prices,
which are dollars in ``(0, 1)``.

Licensed under the MIT License. Copyright (c) 2026 StaRK Systems.
"""

from __future__ import annotations

import math
from typing import Any, Dict, Iterable, List, Optional

__all__ = [
    "kelly_criterion",
    "perp_liquidation",
    "funding_rate",
    "position_size",
    "polymarket_arbitrage",
    "impermanent_loss",
    "crypto_dca",
    "profit_ladder",
    "crypto_cagr",
]

Result = Dict[str, Any]


def _finite(x: float) -> bool:
    return math.isfinite(x)


def _js_round(x: float) -> int:
    """Round half up, matching JavaScript's Math.round for non-negative numbers."""
    return int(math.floor(x + 0.5))


def kelly_criterion(
    market_price_cents: float,
    true_prob_pct: float,
    bankroll: float,
    kelly_mult: float = 0.25,
) -> Result:
    """Kelly bet size for a binary prediction-market contract (e.g. Polymarket).

    ``market_price_cents`` is the share price in cents (1-99), which equals the
    market-implied probability. ``true_prob_pct`` is your own probability estimate.

    Net odds ``b = (1 - c) / c`` where ``c = price / 100``.
    Full Kelly fraction ``f* = (p - c) / (1 - c)``.
    The applied fraction is ``min(1, f* * kelly_mult)`` and is 0 when there is no edge.

    Live tool: https://tools.stark-bot.com/polymarket-kelly-calculator
    """
    c_in = float(market_price_cents)
    p_in = float(true_prob_pct)
    bankroll = float(bankroll)
    kelly_mult = float(kelly_mult)
    if not (c_in > 0 and c_in < 100 and p_in > 0 and p_in < 100 and bankroll > 0 and kelly_mult > 0):
        return {"error": "Market price & probability must be between 1 and 99, bankroll > 0."}

    c = c_in / 100
    p = p_in / 100
    b = (1 - c) / c
    full_kelly = (p - c) / (1 - c)
    has_edge = full_kelly > 0
    applied = min(1.0, full_kelly * kelly_mult) if has_edge else 0.0
    bet = bankroll * applied
    ev_pct = (p / c - 1) * 100

    comparisons = []
    for label, mult in (("0.25x Quarter-Kelly", 0.25), ("0.50x Half-Kelly", 0.5), ("1.00x Full Kelly", 1.0)):
        frac = min(1.0, full_kelly * mult) if has_edge else 0.0
        stake = bankroll * frac
        comparisons.append({"label": label, "pct": frac * 100, "stake": stake, "max_profit": stake * b})

    return {
        "error": None,
        "has_edge": has_edge,
        "edge_pct": (p - c) * 100,
        "ev_pct": ev_pct,
        "full_kelly_pct": max(0.0, full_kelly * 100),
        "applied_kelly_pct": applied * 100,
        "bet_size": bet,
        "shares": bet / c,
        "max_profit": bet * b,
        "roi_pct": b * 100,
        "expected_profit": bet * (ev_pct / 100),
        "comparisons": comparisons,
        "warning": None if has_edge else "No positive edge (your probability <= market price). Recommended bet is $0.",
    }


def perp_liquidation(
    balance: float,
    risk_pct: float,
    entry: float,
    stop_loss: float,
    leverage: float,
    side: str = "long",
    maint_margin_pct: float = 0.5,
) -> Result:
    """Risk-based perp position size plus an approximate isolated liquidation price.

    Position size: ``qty = (balance * risk%) / |entry - stop|``.
    Liquidation (approx.): long ``entry * (1 - 1/L + mm)``, short ``entry * (1 + 1/L - mm)``.

    Live tool: https://tools.stark-bot.com/perp-liquidation-calculator
    """
    side = "short" if side == "short" else "long"
    balance, risk_pct, entry = float(balance), float(risk_pct), float(entry)
    stop_loss, leverage, maint_margin_pct = float(stop_loss), float(leverage), float(maint_margin_pct)

    if not (balance > 0 and risk_pct > 0 and entry > 0 and stop_loss > 0 and leverage >= 1 and maint_margin_pct >= 0):
        return {"error": "All numeric inputs must be positive (leverage >= 1)."}
    if side == "long" and stop_loss >= entry:
        return {"error": "For a LONG trade, Stop-Loss must be below Entry Price."}
    if side == "short" and stop_loss <= entry:
        return {"error": "For a SHORT trade, Stop-Loss must be above Entry Price."}

    risk_amount = balance * (risk_pct / 100)
    stop_dist = abs(entry - stop_loss)
    qty = risk_amount / stop_dist
    notional = qty * entry
    margin_required = notional / leverage
    mm = maint_margin_pct / 100
    raw_liq = entry * (1 - 1 / leverage + mm) if side == "long" else entry * (1 + 1 / leverage - mm)
    liq_price = max(0.0, raw_liq)

    warnings: List[str] = []
    if margin_required > balance:
        warnings.append("Margin required exceeds account balance. Lower risk %, widen leverage, or reduce size.")
    if (side == "long" and stop_loss <= liq_price) or (side == "short" and stop_loss >= liq_price):
        warnings.append("Warning: Liquidation price is closer than your Stop-Loss. Lower leverage immediately.")

    targets = []
    for r in (1, 2, 3, 5):
        tp = entry + r * stop_dist if side == "long" else max(0.0, entry - r * stop_dist)
        pnl = r * risk_amount
        targets.append({
            "r": r,
            "target_price": tp,
            "pnl": pnl,
            "roe_pct": (pnl / margin_required) * 100 if margin_required > 0 else 0.0,
            "acct_gain_pct": (pnl / balance) * 100,
        })

    return {
        "error": None,
        "side": side,
        "risk_amount": risk_amount,
        "risk_pct": risk_pct,
        "stop_dist": stop_dist,
        "stop_dist_pct": (stop_dist / entry) * 100,
        "qty": qty,
        "notional": notional,
        "margin_required": margin_required,
        "effective_leverage": notional / balance,
        "liq_price": liq_price,
        "warnings": warnings,
        "targets": targets,
    }


def funding_rate(
    notional: float,
    funding_rate_pct: float,
    holding_days: float,
    side: str = "long",
    interval_hours: float = 8,
) -> Result:
    """Funding cashflow and annualised APR for a perpetual futures position.

    Positive funding means longs pay shorts. Cashflow per interval is
    ``notional * rate``; total intervals = ``(24 / interval_hours) * holding_days``.
    APR = ``|rate| * intervals_per_day * 365``.

    Live tool: https://tools.stark-bot.com/funding-rate-calculator
    """
    side = "short" if side == "short" else "long"
    notional, funding_rate_pct = float(notional), float(funding_rate_pct)
    interval_hours, holding_days = float(interval_hours), float(holding_days)
    if not (notional > 0 and _finite(funding_rate_pct) and interval_hours > 0 and holding_days > 0):
        return {"error": "Notional, interval hours, and holding days must be > 0, and funding rate must be a valid number."}

    intervals_per_day = 24 / interval_hours
    total_intervals = intervals_per_day * holding_days
    raw = notional * (funding_rate_pct / 100)
    signed = -raw if side == "long" else raw
    daily = signed * intervals_per_day
    total = signed * total_intervals
    sign = -1 if side == "long" else 1

    return {
        "error": None,
        "side": side,
        "notional": notional,
        "funding_rate_pct": funding_rate_pct,
        "interval_hours": interval_hours,
        "intervals_per_day": intervals_per_day,
        "holding_days": holding_days,
        "total_intervals": total_intervals,
        "signed_per_interval": signed,
        "daily_cashflow": daily,
        "total_cashflow": total,
        "annualized_apr_pct": abs(funding_rate_pct) * intervals_per_day * 365,
        "signed_apr_pct": sign * funding_rate_pct * intervals_per_day * 365,
        "breakeven_move_pct": (-total / notional) * 100,
        "is_paying": total < 0,
        "horizons": [
            {"days": d, "cashflow": daily * d, "pct_of_notional": (daily * d / notional) * 100}
            for d in (1, 7, 30, 90, 365)
        ],
    }


def position_size(
    equity: float,
    risk_pct: float,
    entry: float,
    stop_loss: float,
    take_profit: float,
    side: str = "long",
    fee_pct: float = 0.05,
) -> Result:
    """Fee-adjusted position size so a stop-out loses exactly the risk budget.

    ``qty = risk_budget / (|entry - stop| + (entry + stop) * fee)``.
    Also returns net R:R and the break-even win rate ``1 / (1 + net_RR)``.

    Live tool: https://tools.stark-bot.com/crypto-position-size-calculator
    """
    side = "short" if side == "short" else "long"
    equity, risk_pct, entry = float(equity), float(risk_pct), float(entry)
    stop_loss, take_profit, fee_pct = float(stop_loss), float(take_profit), float(fee_pct)

    if not (equity > 0 and risk_pct > 0 and risk_pct <= 100 and entry > 0 and stop_loss > 0
            and take_profit > 0 and fee_pct >= 0 and fee_pct < 10):
        return {"error": "Equity, entry, stop-loss, take-profit must be > 0; risk % in (0, 100]; fee % in [0, 10)."}
    if side == "long" and stop_loss >= entry:
        return {"error": "For a LONG trade, Stop-Loss must be below Entry Price."}
    if side == "long" and take_profit <= entry:
        return {"error": "For a LONG trade, Take-Profit must be above Entry Price."}
    if side == "short" and stop_loss <= entry:
        return {"error": "For a SHORT trade, Stop-Loss must be above Entry Price."}
    if side == "short" and take_profit >= entry:
        return {"error": "For a SHORT trade, Take-Profit must be below Entry Price."}

    risk_budget = equity * (risk_pct / 100)
    stop_dist = abs(entry - stop_loss)
    tp_dist = abs(take_profit - entry)
    f = fee_pct / 100
    loss_per_unit = stop_dist + (entry + stop_loss) * f
    qty = risk_budget / loss_per_unit
    position_usd = qty * entry
    required_leverage = position_usd / equity

    entry_fee = qty * entry * f
    total_stop_fees = entry_fee + qty * stop_loss * f
    total_tp_fees = entry_fee + qty * take_profit * f
    gross_profit = qty * tp_dist
    net_profit = gross_profit - total_tp_fees
    gross_loss = qty * stop_dist
    net_loss = gross_loss + total_stop_fees
    net_rr = net_profit / net_loss if net_loss > 0 else 0.0

    warnings: List[str] = []
    if required_leverage > 20:
        warnings.append(
            "Required leverage exceeds 20x (%.1fx). Tight stops with high risk %% amplify liquidation and slippage risk."
            % required_leverage
        )
    if net_profit <= 0:
        warnings.append("Warning: Round-trip fees exceed your take-profit distance. Widen take-profit or lower fee rate.")

    scenarios = []
    for rp in (0.5, 1, 1.5, 2, 3):
        rb = equity * (rp / 100)
        q = rb / loss_per_unit
        n = q * entry
        scenarios.append({
            "risk_pct": rp, "risk_usd": rb, "position_usd": n, "qty": q,
            "leverage": n / equity, "net_profit": q * tp_dist - q * (entry + take_profit) * f,
        })

    return {
        "error": None,
        "side": side,
        "equity": equity,
        "risk_pct": risk_pct,
        "risk_budget": risk_budget,
        "stop_dist": stop_dist,
        "stop_dist_pct": (stop_dist / entry) * 100,
        "tp_dist": tp_dist,
        "tp_dist_pct": (tp_dist / entry) * 100,
        "qty": qty,
        "position_usd": position_usd,
        "required_leverage": required_leverage,
        "entry_fee": entry_fee,
        "total_stop_fees": total_stop_fees,
        "total_tp_fees": total_tp_fees,
        "gross_profit": gross_profit,
        "net_profit": net_profit,
        "gross_loss": gross_loss,
        "net_loss": net_loss,
        "gross_rr": tp_dist / stop_dist,
        "net_rr": net_rr,
        "net_acct_gain_pct": (net_profit / equity) * 100,
        "breakeven_win_rate_pct": (1 / (1 + net_rr)) * 100 if net_rr > 0 else 100.0,
        "warnings": warnings,
        "risk_scenarios": scenarios,
    }


def polymarket_arbitrage(yes_price: float, no_price: float, stake: float, fee_pct: float = 0) -> Result:
    """Check whether buying both Yes and No on a binary market locks in a profit.

    A matched Yes+No pair settles at exactly $1.00. If
    ``(yes + no) * (1 + fee) < 1`` the position is a risk-free arbitrage.
    Fair probability of Yes = ``yes / (yes + no)`` (overround removed).

    Live tool: https://tools.stark-bot.com/polymarket-arbitrage-calculator
    """
    yes_price, no_price, stake, fee_pct = float(yes_price), float(no_price), float(stake), float(fee_pct)
    if not (yes_price > 0 and yes_price < 1 and no_price > 0 and no_price < 1
            and fee_pct >= 0 and fee_pct < 50 and stake > 0):
        return {"error": "Yes & No prices must be between $0.01 and $0.99, fee % >= 0, and stake > 0."}

    combined = yes_price + no_price
    effective = combined * (1 + fee_pct / 100)
    shares = stake / effective
    net_profit = shares - stake

    fee_scenarios = []
    for fp in (0, 0.5, 1.0, 2.0, 3.0):
        eff = combined * (1 + fp / 100)
        payout = stake / eff
        fee_scenarios.append({
            "fee_pct": fp, "effective_pair_cost": eff, "guaranteed_payout": payout,
            "net_profit": payout - stake, "roi_pct": ((payout - stake) / stake) * 100,
        })

    return {
        "error": None,
        "yes_price": yes_price,
        "no_price": no_price,
        "fee_pct": fee_pct,
        "stake": stake,
        "combined_cost": combined,
        "effective_combined_cost": effective,
        "raw_overround_pct": (combined - 1) * 100,
        "effective_overround_pct": (effective - 1) * 100,
        "is_arb": effective < 1,
        "shares": shares,
        "yes_allocation": stake * (yes_price / combined),
        "no_allocation": stake * (no_price / combined),
        "guaranteed_payout": shares,
        "net_profit": net_profit,
        "roi_pct": (net_profit / stake) * 100,
        "raw_yes_prob_pct": yes_price * 100,
        "raw_no_prob_pct": no_price * 100,
        "fair_yes_prob_pct": (yes_price / combined) * 100,
        "fair_no_prob_pct": (no_price / combined) * 100,
        "max_breakeven_fee_pct": (1 / combined - 1) * 100 if combined < 1 else 0.0,
        "fee_scenarios": fee_scenarios,
    }


def impermanent_loss(
    deposit_usd: float,
    token_a_change_pct: float,
    token_b_change_pct: float = 0,
    pool_apr_pct: float = 0,
    days: float = 30,
) -> Result:
    """Impermanent loss for a 50/50 constant-product AMM pool, net of fees.

    With relative price ratio ``k``, ``IL = 2*sqrt(k) / (1 + k) - 1`` (<= 0).
    LP value before fees = ``deposit * sqrt(rA * rB)``; HODL value =
    ``deposit * 0.5 * (rA + rB)``.

    Live tool: https://tools.stark-bot.com/impermanent-loss-calculator
    """
    deposit_usd = float(deposit_usd)
    a, b = float(token_a_change_pct), float(token_b_change_pct)
    pool_apr_pct, days = float(pool_apr_pct), float(days)
    if not (deposit_usd > 0 and _finite(a) and _finite(b) and pool_apr_pct >= 0 and days >= 0):
        return {"error": "Deposit must be > 0, APR >= 0, days >= 0, and price changes valid."}
    if a <= -100 or b <= -100:
        return {"error": "Token price change must be greater than -100%."}

    r_a, r_b = 1 + a / 100, 1 + b / 100
    k = r_a / r_b
    hodl = deposit_usd * 0.5 * (r_a + r_b)
    lp = deposit_usd * math.sqrt(r_a * r_b)
    il_pct = ((2 * math.sqrt(k)) / (1 + k) - 1) * 100
    il_usd = lp - hodl
    fees = deposit_usd * (pool_apr_pct / 100) * (days / 365)
    daily_fee = (deposit_usd * (pool_apr_pct / 100)) / 365
    if abs(il_usd) < 1e-9:
        days_to_be = 0.0
    elif daily_fee > 0:
        days_to_be = abs(il_usd) / daily_fee
    else:
        days_to_be = math.inf

    scenarios = []
    for m in (1.25, 1.5, 2, 3, 4, 5):
        h = deposit_usd * 0.5 * (m + 1)
        l = deposit_usd * math.sqrt(m)
        scenarios.append({"multiple": m, "il_pct": ((2 * math.sqrt(m)) / (1 + m) - 1) * 100, "il_usd": l - h})

    return {
        "error": None,
        "deposit_usd": deposit_usd,
        "price_ratio": k,
        "hodl_value": hodl,
        "lp_value_before_fees": lp,
        "il_pct": il_pct,
        "il_usd": il_usd,
        "fees_earned_usd": fees,
        "lp_value_with_fees": lp + fees,
        "net_vs_hodl_usd": lp + fees - hodl,
        "net_pnl_vs_initial_usd": lp + fees - deposit_usd,
        "daily_fee_usd": daily_fee,
        "days_to_breakeven_il": days_to_be,
        "scenarios": scenarios,
    }


def crypto_dca(
    amount_per_buy: float,
    num_buys: int,
    start_price: float,
    end_price: float,
    path_type: str = "linear",
    custom_prices: Optional[Iterable[float]] = None,
) -> Result:
    """Simulate dollar-cost averaging and compare it with a lump-sum buy.

    Prices follow a linear path from ``start_price`` to ``end_price``, optionally
    bent into a "dip" or "rally" by ``+/-35% * sin(pi * t)``, or you can pass
    ``custom_prices``. Average entry is the spend-weighted harmonic mean.

    Live tool: https://tools.stark-bot.com/crypto-dca-calculator
    """
    amount_per_buy = float(amount_per_buy)
    num_buys = math.floor(float(num_buys))
    start_price, end_price = float(start_price), float(end_price)
    path_type = path_type if path_type in ("dip", "rally") else "linear"
    custom = list(custom_prices) if custom_prices is not None else None

    if not (amount_per_buy > 0 and num_buys >= 2 and start_price > 0 and end_price > 0):
        return {"error": "Amount per buy, start price, end price must be > 0, and number of buys >= 2."}

    prices: List[float] = []
    use_custom = custom is not None and len(custom) >= 2
    if use_custom:
        for p in custom:
            v = float(p)
            if not v > 0:
                return {"error": "All custom prices must be > 0."}
            prices.append(v)
    else:
        for i in range(num_buys):
            t = i / (num_buys - 1)
            base = start_price + (end_price - start_price) * t
            price = base
            if path_type == "dip":
                price = max(1e-6, base * (1 - 0.35 * math.sin(math.pi * t)))
            elif path_type == "rally":
                price = base * (1 + 0.35 * math.sin(math.pi * t))
            prices.append(price)

    actual = len(prices)
    final_price = prices[-1] if use_custom else end_price
    initial_price = prices[0] if use_custom else start_price

    total_coins = 0.0
    schedule = []
    for i, price in enumerate(prices):
        bought = amount_per_buy / price
        total_coins += bought
        schedule.append({
            "buy_index": i + 1, "price": price, "coins_bought": bought,
            "cum_invested": amount_per_buy * (i + 1), "cum_coins": total_coins,
            "running_avg": (amount_per_buy * (i + 1)) / total_coins,
        })

    invested = amount_per_buy * actual
    final_value = total_coins * final_price
    net_profit = final_value - invested
    lump_coins = invested / initial_price
    lump_final = lump_coins * final_price

    steps = min(6, actual)
    checkpoints = [schedule[_js_round((s * (actual - 1)) / (steps - 1))] for s in range(steps)]

    return {
        "error": None,
        "path_type": path_type,
        "num_buys": actual,
        "total_invested": invested,
        "total_coins": total_coins,
        "avg_entry_price": invested / total_coins,
        "final_price": final_price,
        "final_value": final_value,
        "net_profit": net_profit,
        "roi_pct": (net_profit / invested) * 100,
        "lump_sum_coins": lump_coins,
        "lump_sum_final_value": lump_final,
        "lump_sum_profit": lump_final - invested,
        "lump_sum_roi_pct": ((lump_final - invested) / invested) * 100,
        "dca_advantage_usd": final_value - lump_final,
        "schedule": schedule,
        "checkpoints": checkpoints,
    }


def profit_ladder(
    initial_buy: float,
    entry_price: float,
    sell_2x_pct: float,
    sell_5x_pct: float,
    sell_10x_pct: float,
) -> Result:
    """Plan partial profit-taking at 2x, 5x and 10x the entry price.

    Sell percentages are shares of the *initial* token amount and must sum to
    at most 100%. ``house_money_at_2x`` is true when the 2x sale alone recovers
    the initial buy.

    Live tool: https://tools.stark-bot.com/crypto-profit-ladder
    """
    initial_buy, entry_price = float(initial_buy), float(entry_price)
    s2, s5, s10 = float(sell_2x_pct), float(sell_5x_pct), float(sell_10x_pct)
    if not (initial_buy > 0 and entry_price > 0 and s2 >= 0 and s5 >= 0 and s10 >= 0):
        return {"error": "Initial buy & entry price must be > 0, sell percentages >= 0."}
    if s2 + s5 + s10 > 100:
        return {"error": "Total sell percentage across 2x, 5x, and 10x cannot exceed 100%."}

    tokens = initial_buy / entry_price
    remaining_pct = 100.0
    cum_proceeds = 0.0
    cum_profit = 0.0
    tiers = []
    for mult, pct in ((2, s2), (5, s5), (10, s10)):
        target = entry_price * mult
        sold = tokens * (pct / 100)
        proceeds = sold * target
        profit = proceeds - initial_buy * (pct / 100)
        remaining_pct -= pct
        cum_proceeds += proceeds
        cum_profit += profit
        rem_tokens = tokens * (remaining_pct / 100)
        tiers.append({
            "mult": mult, "sell_pct": pct, "target_price": target, "tokens_sold": sold,
            "proceeds": proceeds, "realized_profit": profit, "cum_proceeds": cum_proceeds,
            "principal_recovered_pct": (cum_proceeds / initial_buy) * 100,
            "remaining_tokens": rem_tokens, "moonbag_value": rem_tokens * target,
        })

    moon_tokens = tokens * (remaining_pct / 100)
    moon_value = moon_tokens * (entry_price * 10)
    return {
        "error": None,
        "initial_buy": initial_buy,
        "entry_price": entry_price,
        "initial_tokens": tokens,
        "total_realized_proceeds": cum_proceeds,
        "total_realized_profit": cum_profit,
        "cash_out_multiple": cum_proceeds / initial_buy,
        "house_money_at_2x": tiers[0]["cum_proceeds"] >= initial_buy,
        "final_moonbag_pct": remaining_pct,
        "final_moonbag_tokens": moon_tokens,
        "final_moonbag_value_at_10x": moon_value,
        "total_value_at_10x": cum_proceeds + moon_value,
        "tiers": tiers,
    }


def crypto_cagr(
    initial_value: float,
    final_value: Optional[float] = None,
    years: float = 0,
    months: float = 0,
    mode: str = "from-final",
    target_cagr_pct: Optional[float] = None,
) -> Result:
    """Compound annual growth rate, or project a final value from a target CAGR.

    ``mode="from-final"``: ``CAGR = (final / initial) ** (1 / years) - 1``.
    ``mode="from-cagr"``: ``final = initial * (1 + cagr) ** years``.
    Also returns the doubling time ``ln(2) / ln(1 + CAGR)`` when CAGR > 0.

    Live tool: https://tools.stark-bot.com/crypto-cagr-calculator
    """
    mode = "from-cagr" if mode == "from-cagr" else "from-final"
    initial_value = float(initial_value)
    years, months = float(years), float(months)
    total_years = years + months / 12

    if not (initial_value > 0 and years >= 0 and months >= 0 and total_years > 0):
        return {"error": "Initial investment must be > 0 and total time horizon must be > 0."}
    fv = float(final_value) if final_value is not None else float("nan")
    tc = float(target_cagr_pct) if target_cagr_pct is not None else float("nan")
    if mode == "from-final" and not fv > 0:
        return {"error": "Final portfolio value must be > 0."}
    if mode == "from-cagr" and not tc > -100:
        return {"error": "Target annual CAGR % must be greater than -100%."}

    if mode == "from-final":
        computed_final = fv
        cagr_pct = ((fv / initial_value) ** (1 / total_years) - 1) * 100
    else:
        cagr_pct = tc
        computed_final = initial_value * (1 + cagr_pct / 100) ** total_years

    multiplier = computed_final / initial_value
    rate = cagr_pct / 100
    max_years = min(math.floor(total_years), 30)
    table = []
    prev = initial_value
    for y in range(1, max_years + 1):
        val = initial_value * (1 + rate) ** y
        table.append({
            "label": "Year %d" % y, "year": y, "value": val, "annual_gain": val - prev,
            "cumulative_gain": val - initial_value, "multiple": val / initial_value,
        })
        prev = val
    if total_years > max_years and total_years <= 30:
        table.append({
            "label": "Final (%.2fy)" % total_years, "year": total_years, "value": computed_final,
            "annual_gain": computed_final - prev, "cumulative_gain": computed_final - initial_value,
            "multiple": multiplier,
        })

    return {
        "error": None,
        "mode": mode,
        "initial_value": initial_value,
        "final_value": computed_final,
        "total_years": total_years,
        "cagr_pct": cagr_pct,
        "multiplier": multiplier,
        "total_return_usd": computed_final - initial_value,
        "total_return_pct": (multiplier - 1) * 100,
        "doubling_years": math.log(2) / math.log(1 + cagr_pct / 100) if cagr_pct > 0 else None,
        "yearly_table": table,
    }
