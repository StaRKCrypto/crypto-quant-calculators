"""stark-quant: zero-dependency crypto, perpetuals, Polymarket and DeFi quant formulas.

All 15 calculators behind the free tools at https://tools.stark-bot.com.

>>> from stark_quant import kelly_criterion
>>> round(kelly_criterion(50, 60, 1000)["bet_size"], 2)
50.0
"""

from __future__ import annotations

from .calculators import (
    AI_COST_DEFAULTS,
    CALCULATOR_SLUGS,
    airdrop_value,
    ai_media_cost,
    crypto_cagr,
    crypto_dca,
    crypto_tax,
    fdv_market_cap,
    funding_rate,
    impermanent_loss,
    kelly_criterion,
    leverage_roe,
    perp_liquidation,
    polymarket_arbitrage,
    position_size,
    profit_ladder,
    staking_apy,
)

__version__ = "1.0.0"

#: Live-page slug -> calculator function (same mapping as the JavaScript calculators export).
calculators = {slug: globals()[name] for slug, name in CALCULATOR_SLUGS.items()}

__all__ = [
    "kelly_criterion",
    "perp_liquidation",
    "profit_ladder",
    "fdv_market_cap",
    "ai_media_cost",
    "funding_rate",
    "leverage_roe",
    "impermanent_loss",
    "crypto_dca",
    "staking_apy",
    "position_size",
    "polymarket_arbitrage",
    "crypto_tax",
    "airdrop_value",
    "crypto_cagr",
    "calculators",
    "CALCULATOR_SLUGS",
    "AI_COST_DEFAULTS",
    "__version__",
]
