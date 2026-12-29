"""Tests for the six calculators ported for full JS parity, plus package-level checks.

Run:  pytest
"""

import math

import pytest

import stark_quant as sq


def near(a, b, eps=1e-9):
    assert a is not None and math.isclose(a, b, rel_tol=0, abs_tol=eps), f"{a} != {b}"


def test_package_exports_all_15_calculators():
    names = [
        "perp_liquidation", "kelly_criterion", "profit_ladder", "fdv_market_cap", "ai_media_cost",
        "funding_rate", "leverage_roe", "impermanent_loss", "crypto_dca", "staking_apy",
        "position_size", "polymarket_arbitrage", "crypto_tax", "airdrop_value", "crypto_cagr",
    ]
    for n in names:
        assert callable(getattr(sq, n)), n
    assert len(sq.calculators) == 15
    assert sq.calculators["crypto-cagr-calculator"] is sq.crypto_cagr
    assert sq.__version__ == "1.0.0"


def test_py_typed_marker_present():
    import os
    assert os.path.exists(os.path.join(os.path.dirname(sq.__file__), "py.typed"))


# 4. FDV / market cap
def test_fdv_market_cap():
    r = sq.fdv_market_cap(2, 250e6, 1e9, 1e9)
    assert r["error"] is None
    near(r["current_mcap"], 500e6)
    near(r["current_fdv"], 2e9)
    near(r["circ_ratio_pct"], 25)
    near(r["fdv_dilution_drag_pct"], 75)
    near(r["fdv_to_mcap_ratio"], 4)
    near(r["implied_price"], 4)
    near(r["implied_price_fdv_adjusted"], 1)
    near(r["upside_multiple"], 2)
    near(r["upside_pct"], 100)
    assert sq.fdv_market_cap(2, 2e9, 1e9, 1e9)["error"]
    assert sq.fdv_market_cap(0, 1, 1, 1)["error"]


# 5. AI media cost
def test_ai_media_cost_defaults():
    r = sq.ai_media_cost(30, 30, 60)
    assert r["error"] is None
    near(r["paid_audio_cost"], 7.2)
    near(r["paid_video_cost"], 52.5)
    near(r["paid_image_cost"], 2.4)
    near(r["paid_infra_cost"], 29)
    near(r["paid_monthly_total"], 91.1)
    near(r["paid_annual_total"], 1093.2)
    near(r["annual_savings"], 1093.2)
    assert len(r["breakdown"]) == 4
    near(sq.ai_media_cost()["paid_monthly_total"], 0)


def test_ai_media_cost_custom_rates_and_bad_usage():
    r = sq.ai_media_cost(10, 0, 0, rates={"video_per_short": 1, "infra_monthly": 0})
    near(r["paid_monthly_total"], 10)
    near(r["cost_per_short_paid"], 1)
    near(sq.ai_media_cost("abc", None, -5)["paid_monthly_total"], 0)


# 7. Leverage ROE
def test_leverage_roe_long():
    r = sq.leverage_roe(100, 110, 10, 1000)
    assert r["error"] is None
    near(r["notional"], 10000)
    near(r["qty"], 100)
    near(r["gross_pnl"], 1000)
    near(r["entry_fee"], 5)
    near(r["exit_fee"], 5.5)
    near(r["net_pnl"], 989.5)
    near(r["gross_roe_pct"], 100)
    near(r["net_roe_pct"], 98.95)
    near(r["breakeven_exit"], (100 * 1.0005) / 0.9995)
    near(r["final_equity"], 1989.5)
    assert len(r["comparisons"]) == 5


def test_leverage_roe_short_and_invalid():
    r = sq.leverage_roe(100, 90, 5, 1000, "short", 0, 0)
    near(r["gross_pnl"], 500)
    near(r["breakeven_exit"], 100)
    assert sq.leverage_roe(100, 90, 0.5, 1000)["error"]
    assert sq.leverage_roe(100, 90, 5, 1000, entry_fee_pct=50)["error"]


# 10. Staking APY
def test_staking_apy_daily():
    r = sq.staking_apy(1000, 2, 10, 365, 365)
    assert r["error"] is None
    near(r["effective_apy_pct"], ((1 + 0.1 / 365) ** 365 - 1) * 100)
    near(r["final_tokens"], 1000 * (1 + 0.1 / 365) ** 365)
    near(r["initial_usd"], 2000)
    assert len(r["freq_table"]) == 5


def test_staking_apy_simple_and_price_drop():
    r = sq.staking_apy(1000, 1, 10, 365, 0, -5)
    near(r["effective_apy_pct"], 10)
    near(r["final_tokens"], 1100)
    near(r["end_token_price"], 0.95)
    near(r["final_usd"], 1045)
    near(r["breakeven_price_drop_pct"], (1000 / 1100 - 1) * 100)
    assert sq.staking_apy(0, 1, 10, 30)["error"]
    assert sq.staking_apy(1, 1, 10, 30, price_change_pct=-100)["error"]


# 13. Crypto tax
def test_crypto_tax_india_vda():
    r = sq.crypto_tax(100, 200, 10, fees=10, tax_rate_pct=30, tds_pct=1)
    assert r["error"] is None
    near(r["cost_basis"], 1010)
    near(r["gross_proceeds"], 2000)
    near(r["taxable_gain"], 990)
    near(r["capital_gains_tax"], 297)
    near(r["tds_owed"], 20)
    near(r["total_tax_owed"], 317)
    near(r["net_after_tax_profit"], 673)
    assert len(r["presets"]) == 6
    india = [p for p in r["presets"] if p["label"].startswith("India")][0]
    near(india["total_tax"], 317)


def test_crypto_tax_loss_and_invalid():
    r = sq.crypto_tax(100, 50, 1, tax_rate_pct=24)
    near(r["taxable_gain"], -50)
    near(r["capital_gains_tax"], 0)
    near(r["effective_tax_rate_pct"], 0)
    assert sq.crypto_tax(0, 50, 1)["error"]


# 14. Airdrop value
def test_airdrop_value():
    r = sq.airdrop_value(1000, 1e6, 10, 1e9, 1e9, 100)
    assert r["error"] is None
    near(r["share_of_points_pct"], 0.1)
    near(r["airdrop_pool_usd"], 1e8)
    near(r["token_price"], 1)
    near(r["your_tokens"], 100000)
    near(r["your_value_usd"], 100000)
    near(r["net_profit_usd"], 99900)
    near(r["value_per_point"], 100)
    near(r["roi_pct"], 99900)
    near(r["breakeven_fdv"], 100 / (0.1 * 0.001))
    assert len(r["scenarios"]) == 5
    near(r["scenarios"][4]["your_value_usd"], 400000)
    assert sq.airdrop_value(1000, 1e6, 10, 1e9)["roi_pct"] is None
    assert sq.airdrop_value(2e6, 1e6, 10, 1e9)["error"]


@pytest.mark.parametrize("fn", ["fdv_market_cap", "leverage_roe", "staking_apy", "crypto_tax", "airdrop_value"])
def test_new_functions_are_documented(fn):
    assert (getattr(sq, fn).__doc__ or "").strip()
