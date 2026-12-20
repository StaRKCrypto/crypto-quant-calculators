"""Unit tests for python/calculators.py.

Run from the repository root:  python3 -m unittest python/test_calculators.py
"""

import math
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import calculators as c  # noqa: E402


class KellyTests(unittest.TestCase):
    def test_quarter_kelly_with_edge(self):
        r = c.kelly_criterion(50, 60, 1000, 0.25)
        self.assertIsNone(r["error"])
        self.assertTrue(r["has_edge"])
        self.assertAlmostEqual(r["full_kelly_pct"], 20)
        self.assertAlmostEqual(r["applied_kelly_pct"], 5)
        self.assertAlmostEqual(r["bet_size"], 50)
        self.assertAlmostEqual(r["shares"], 100)
        self.assertAlmostEqual(r["max_profit"], 50)
        self.assertAlmostEqual(r["ev_pct"], 20)
        self.assertAlmostEqual(r["comparisons"][2]["stake"], 200)

    def test_no_edge_bets_zero(self):
        r = c.kelly_criterion(70, 60, 1000)
        self.assertFalse(r["has_edge"])
        self.assertEqual(r["bet_size"], 0)
        self.assertIsNotNone(r["warning"])

    def test_invalid(self):
        self.assertIsNotNone(c.kelly_criterion(0, 60, 1000)["error"])
        self.assertIsNotNone(c.kelly_criterion(50, 100, 1000)["error"])


class PerpLiquidationTests(unittest.TestCase):
    def test_long(self):
        r = c.perp_liquidation(10000, 1, 100, 95, 10, "long", 0.5)
        self.assertIsNone(r["error"])
        self.assertAlmostEqual(r["risk_amount"], 100)
        self.assertAlmostEqual(r["qty"], 20)
        self.assertAlmostEqual(r["notional"], 2000)
        self.assertAlmostEqual(r["margin_required"], 200)
        self.assertAlmostEqual(r["liq_price"], 100 * (1 - 0.1 + 0.005))
        self.assertEqual(len(r["targets"]), 4)
        self.assertAlmostEqual(r["targets"][1]["target_price"], 110)

    def test_short(self):
        r = c.perp_liquidation(1000, 2, 100, 105, 5, "short")
        self.assertAlmostEqual(r["liq_price"], 100 * (1 + 0.2 - 0.005))

    def test_warning_when_liq_before_stop(self):
        r = c.perp_liquidation(10000, 50, 100, 80, 20, "long")
        self.assertGreaterEqual(len(r["warnings"]), 1)

    def test_invalid_stop(self):
        self.assertIsNotNone(c.perp_liquidation(1000, 1, 100, 101, 5, "long")["error"])
        self.assertIsNotNone(c.perp_liquidation(1000, 1, 100, 99, 5, "short")["error"])


class FundingRateTests(unittest.TestCase):
    def test_long_pays_positive_funding(self):
        r = c.funding_rate(10000, 0.01, 30, "long", 8)
        self.assertIsNone(r["error"])
        self.assertAlmostEqual(r["intervals_per_day"], 3)
        self.assertAlmostEqual(r["total_intervals"], 90)
        self.assertAlmostEqual(r["total_cashflow"], -90)
        self.assertAlmostEqual(r["annualized_apr_pct"], 10.95)
        self.assertAlmostEqual(r["signed_apr_pct"], -10.95)
        self.assertAlmostEqual(r["breakeven_move_pct"], 0.9)
        self.assertTrue(r["is_paying"])
        self.assertEqual(len(r["horizons"]), 5)

    def test_short_receives_positive_funding(self):
        r = c.funding_rate(10000, 0.01, 1, "short")
        self.assertAlmostEqual(r["total_cashflow"], 3)
        self.assertFalse(r["is_paying"])

    def test_negative_funding_long_receives(self):
        r = c.funding_rate(10000, -0.01, 1, "long", 1)
        self.assertAlmostEqual(r["total_cashflow"], 24)
        self.assertIsNotNone(c.funding_rate(-1, 0.01, 1)["error"])


class PositionSizeTests(unittest.TestCase):
    def test_no_fees(self):
        r = c.position_size(10000, 1, 100, 95, 110, "long", 0)
        self.assertIsNone(r["error"])
        self.assertAlmostEqual(r["risk_budget"], 100)
        self.assertAlmostEqual(r["qty"], 20)
        self.assertAlmostEqual(r["position_usd"], 2000)
        self.assertAlmostEqual(r["net_profit"], 200)
        self.assertAlmostEqual(r["net_loss"], 100)
        self.assertAlmostEqual(r["net_rr"], 2)
        self.assertAlmostEqual(r["breakeven_win_rate_pct"], 100 / 3)

    def test_fee_adjusted(self):
        r = c.position_size(10000, 1, 100, 95, 110, "long", 0.05)
        self.assertAlmostEqual(r["qty"], 100 / (5 + 195 * 0.0005))
        self.assertAlmostEqual(r["net_loss"], 100)

    def test_short_and_validation(self):
        r = c.position_size(5000, 2, 100, 104, 90, "short")
        self.assertIsNone(r["error"])
        self.assertGreater(r["qty"], 0)
        self.assertIsNotNone(c.position_size(5000, 2, 100, 96, 90, "short")["error"])
        self.assertIsNotNone(c.position_size(5000, 2, 100, 95, 90, "long")["error"])


class PolymarketArbitrageTests(unittest.TestCase):
    def test_arb_exists(self):
        r = c.polymarket_arbitrage(0.48, 0.49, 970)
        self.assertIsNone(r["error"])
        self.assertAlmostEqual(r["combined_cost"], 0.97)
        self.assertTrue(r["is_arb"])
        self.assertAlmostEqual(r["shares"], 1000)
        self.assertAlmostEqual(r["net_profit"], 30)
        self.assertAlmostEqual(r["yes_allocation"], 480)
        self.assertAlmostEqual(r["fair_yes_prob_pct"], 0.48 / 0.97 * 100)
        self.assertAlmostEqual(r["max_breakeven_fee_pct"], (1 / 0.97 - 1) * 100)

    def test_fees_erase_arb(self):
        self.assertFalse(c.polymarket_arbitrage(0.48, 0.49, 100, 4)["is_arb"])
        n = c.polymarket_arbitrage(0.52, 0.5, 100)
        self.assertFalse(n["is_arb"])
        self.assertEqual(n["max_breakeven_fee_pct"], 0)

    def test_invalid(self):
        self.assertIsNotNone(c.polymarket_arbitrage(1.2, 0.5, 100)["error"])


class ImpermanentLossTests(unittest.TestCase):
    def test_double(self):
        r = c.impermanent_loss(10000, 100, 0, 0, 30)
        self.assertIsNone(r["error"])
        self.assertAlmostEqual(r["price_ratio"], 2)
        self.assertAlmostEqual(r["il_pct"], -5.7191, places=3)
        self.assertAlmostEqual(r["hodl_value"], 15000)
        self.assertAlmostEqual(r["lp_value_before_fees"], 10000 * math.sqrt(2))
        self.assertTrue(math.isinf(r["days_to_breakeven_il"]))

    def test_fees_offset(self):
        r = c.impermanent_loss(10000, 100, 0, 36.5, 365)
        self.assertAlmostEqual(r["fees_earned_usd"], 3650)
        self.assertAlmostEqual(r["daily_fee_usd"], 10)
        self.assertAlmostEqual(r["days_to_breakeven_il"], abs(r["il_usd"]) / 10)

    def test_flat_and_invalid(self):
        flat = c.impermanent_loss(1000, 0, 0)
        self.assertAlmostEqual(flat["il_pct"], 0)
        self.assertEqual(flat["days_to_breakeven_il"], 0)
        self.assertIsNotNone(c.impermanent_loss(1000, -100, 0)["error"])


class DcaTests(unittest.TestCase):
    def test_linear(self):
        r = c.crypto_dca(100, 3, 100, 50)
        coins = 1 + 100 / 75 + 2
        self.assertIsNone(r["error"])
        self.assertAlmostEqual(r["total_invested"], 300)
        self.assertAlmostEqual(r["total_coins"], coins)
        self.assertAlmostEqual(r["avg_entry_price"], 300 / coins)
        self.assertAlmostEqual(r["final_value"], coins * 50)
        self.assertAlmostEqual(r["lump_sum_final_value"], 150)
        self.assertAlmostEqual(r["dca_advantage_usd"], coins * 50 - 150)
        self.assertEqual(len(r["schedule"]), 3)

    def test_dip_beats_linear_on_flat_market(self):
        lin = c.crypto_dca(100, 11, 100, 100, "linear")
        dip = c.crypto_dca(100, 11, 100, 100, "dip")
        self.assertGreater(dip["total_coins"], lin["total_coins"])

    def test_custom_prices(self):
        r = c.crypto_dca(50, 2, 1, 1, custom_prices=[10, 20, 40])
        self.assertEqual(r["num_buys"], 3)
        self.assertAlmostEqual(r["total_coins"], 5 + 2.5 + 1.25)
        self.assertAlmostEqual(r["final_price"], 40)

    def test_invalid(self):
        self.assertIsNotNone(c.crypto_dca(100, 1, 100, 50)["error"])
        self.assertIsNotNone(c.crypto_dca(100, 3, 100, 50, custom_prices=[10, -1])["error"])


class ProfitLadderTests(unittest.TestCase):
    def test_ladder(self):
        r = c.profit_ladder(1000, 1, 50, 25, 15)
        self.assertIsNone(r["error"])
        self.assertAlmostEqual(r["initial_tokens"], 1000)
        self.assertAlmostEqual(r["tiers"][0]["proceeds"], 1000)
        self.assertAlmostEqual(r["tiers"][1]["proceeds"], 1250)
        self.assertAlmostEqual(r["tiers"][2]["proceeds"], 1500)
        self.assertAlmostEqual(r["total_realized_proceeds"], 3750)
        self.assertAlmostEqual(r["total_realized_profit"], 2850)
        self.assertAlmostEqual(r["cash_out_multiple"], 3.75)
        self.assertTrue(r["house_money_at_2x"])
        self.assertAlmostEqual(r["final_moonbag_pct"], 10)
        self.assertAlmostEqual(r["final_moonbag_value_at_10x"], 1000)
        self.assertAlmostEqual(r["total_value_at_10x"], 4750)

    def test_invalid(self):
        self.assertIsNotNone(c.profit_ladder(1000, 1, 60, 30, 20)["error"])
        self.assertIsNotNone(c.profit_ladder(0, 1, 10, 10, 10)["error"])


class CagrTests(unittest.TestCase):
    def test_from_final(self):
        r = c.crypto_cagr(1000, 8000, 3)
        self.assertIsNone(r["error"])
        self.assertAlmostEqual(r["cagr_pct"], 100)
        self.assertAlmostEqual(r["multiplier"], 8)
        self.assertAlmostEqual(r["total_return_pct"], 700)
        self.assertAlmostEqual(r["doubling_years"], 1)
        self.assertEqual(len(r["yearly_table"]), 3)

    def test_from_cagr_with_months(self):
        r = c.crypto_cagr(1000, years=1, months=6, mode="from-cagr", target_cagr_pct=50)
        self.assertIsNone(r["error"])
        self.assertAlmostEqual(r["total_years"], 1.5)
        self.assertAlmostEqual(r["final_value"], 1000 * 1.5 ** 1.5)
        self.assertEqual(len(r["yearly_table"]), 2)

    def test_negative(self):
        r = c.crypto_cagr(1000, 500, 2)
        self.assertLess(r["cagr_pct"], 0)
        self.assertIsNone(r["doubling_years"])

    def test_invalid(self):
        self.assertIsNotNone(c.crypto_cagr(1000, 500, 0)["error"])
        self.assertIsNotNone(c.crypto_cagr(1000, years=2, mode="from-cagr", target_cagr_pct=-100)["error"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
