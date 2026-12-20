"use strict";
// Unit tests for stark-crypto-quant-calculators. Run: node js/test.js  (or npm test)
const assert = require("assert");
const q = require("./calculators.js");

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("  ok   " + name);
  } catch (e) {
    failed++;
    failures.push(name + ": " + e.message);
    console.log("  FAIL " + name + " -> " + e.message);
  }
}
const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= (eps || 1e-9), a + " != " + b);

console.log("stark-crypto-quant-calculators tests\n");

test("all 15 calculators are exported and mapped to slugs", () => {
  const names = ["perpLiquidation", "kellyCriterion", "profitLadder", "fdvMarketCap", "aiMediaCost", "fundingRate",
    "leverageRoe", "impermanentLoss", "cryptoDca", "stakingApy", "positionSize", "polymarketArbitrage",
    "cryptoTax", "airdropValue", "cryptoCagr"];
  names.forEach((n) => assert.strictEqual(typeof q[n], "function", n));
  assert.strictEqual(Object.keys(q.calculators).length, 15);
  Object.values(q.calculators).forEach((f) => assert.strictEqual(typeof f, "function"));
});

// 1. Perp liquidation
test("perpLiquidation: long sizing, 10x liq price", () => {
  const r = q.perpLiquidation({ side: "long", balance: 10000, riskPct: 1, entry: 100, stopLoss: 95, leverage: 10, maintMarginPct: 0.5 });
  assert.strictEqual(r.error, null);
  near(r.riskAmount, 100);
  near(r.qty, 20);
  near(r.notional, 2000);
  near(r.marginRequired, 200);
  near(r.effectiveLeverage, 0.2);
  near(r.liqPrice, 100 * (1 - 0.1 + 0.005));
  assert.strictEqual(r.targets.length, 4);
  near(r.targets[1].targetPrice, 110);
  near(r.targets[1].pnl, 200);
});
test("perpLiquidation: short liq price & validation", () => {
  const r = q.perpLiquidation({ side: "short", balance: 1000, riskPct: 2, entry: 100, stopLoss: 105, leverage: 5 });
  assert.strictEqual(r.error, null);
  near(r.liqPrice, 100 * (1 + 0.2 - 0.005));
  assert.ok(q.perpLiquidation({ side: "long", balance: 1000, riskPct: 1, entry: 100, stopLoss: 101, leverage: 5 }).error);
  assert.ok(q.perpLiquidation({ side: "long", balance: 0, riskPct: 1, entry: 100, stopLoss: 90, leverage: 5 }).error);
});
test("perpLiquidation: warns when liquidation is closer than stop", () => {
  const r = q.perpLiquidation({ side: "long", balance: 10000, riskPct: 50, entry: 100, stopLoss: 80, leverage: 20 });
  assert.ok(r.warnings.length >= 1);
});

// 2. Kelly
test("kellyCriterion: 50c market, 60% true prob, quarter Kelly", () => {
  const r = q.kellyCriterion({ marketPriceCents: 50, trueProbPct: 60, bankroll: 1000, kellyMult: 0.25 });
  assert.strictEqual(r.error, null);
  assert.strictEqual(r.hasEdge, true);
  near(r.fullKellyPct, 20);
  near(r.appliedKellyPct, 5);
  near(r.betSize, 50);
  near(r.shares, 100);
  near(r.maxProfit, 50);
  near(r.edgePct, 10);
  near(r.evPct, 20);
  near(r.comparisons[2].stake, 200);
});
test("kellyCriterion: no edge => $0 bet", () => {
  const r = q.kellyCriterion({ marketPriceCents: 70, trueProbPct: 60, bankroll: 1000 });
  assert.strictEqual(r.hasEdge, false);
  near(r.betSize, 0);
  assert.ok(r.warning);
  assert.ok(q.kellyCriterion({ marketPriceCents: 0, trueProbPct: 60, bankroll: 1000 }).error);
});

// 3. Profit ladder
test("profitLadder: 50/25/15 sells at 2x/5x/10x", () => {
  const r = q.profitLadder({ initialBuy: 1000, entryPrice: 1, sell2xPct: 50, sell5xPct: 25, sell10xPct: 15 });
  assert.strictEqual(r.error, null);
  near(r.initialTokens, 1000);
  near(r.tiers[0].proceeds, 1000);
  near(r.tiers[1].proceeds, 1250);
  near(r.tiers[2].proceeds, 1500);
  near(r.totalRealizedProceeds, 3750);
  near(r.totalRealizedProfit, 2850);
  near(r.cashOutMultiple, 3.75);
  assert.strictEqual(r.houseMoneyAt2x, true);
  near(r.finalMoonbagPct, 10);
  near(r.finalMoonbagValueAt10x, 1000);
  near(r.totalValueAt10x, 4750);
  assert.ok(q.profitLadder({ initialBuy: 1000, entryPrice: 1, sell2xPct: 60, sell5xPct: 30, sell10xPct: 20 }).error);
});

// 4. FDV / market cap
test("fdvMarketCap: mcap, FDV, dilution and implied price", () => {
  const r = q.fdvMarketCap({ currentPrice: 2, circSupply: 250e6, totalSupply: 1e9, targetMcap: 1e9 });
  assert.strictEqual(r.error, null);
  near(r.currentMcap, 500e6);
  near(r.currentFdv, 2e9);
  near(r.circRatioPct, 25);
  near(r.fdvDilutionDragPct, 75);
  near(r.fdvToMcapRatio, 4);
  near(r.impliedPrice, 4);
  near(r.impliedPriceFdvAdjusted, 1);
  near(r.upsideMultiple, 2);
  near(r.upsidePct, 100);
  assert.ok(q.fdvMarketCap({ currentPrice: 2, circSupply: 2e9, totalSupply: 1e9, targetMcap: 1e9 }).error);
});

// 5. AI media cost
test("aiMediaCost: default paid-stack rates", () => {
  const r = q.aiMediaCost({ monthlyShorts: 30, audioMinutes: 30, monthlyImages: 60 });
  assert.strictEqual(r.error, null);
  near(r.paidAudioCost, 7.2);
  near(r.paidVideoCost, 52.5);
  near(r.paidImageCost, 2.4);
  near(r.paidInfraCost, 29);
  near(r.paidMonthlyTotal, 91.1);
  near(r.paidAnnualTotal, 1093.2);
  near(r.annualSavings, 1093.2);
  const z = q.aiMediaCost({});
  near(z.paidMonthlyTotal, 0);
});

// 6. Funding
test("fundingRate: long pays positive funding", () => {
  const r = q.fundingRate({ side: "long", notional: 10000, fundingRatePct: 0.01, intervalHours: 8, holdingDays: 30 });
  assert.strictEqual(r.error, null);
  near(r.intervalsPerDay, 3);
  near(r.totalIntervals, 90);
  near(r.signedPerInterval, -1);
  near(r.totalCashflow, -90);
  near(r.annualizedAprPct, 10.95);
  near(r.signedAprPct, -10.95);
  near(r.breakevenMovePct, 0.9);
  assert.strictEqual(r.isPaying, true);
  assert.strictEqual(r.horizons.length, 5);
});
test("fundingRate: short receives positive funding", () => {
  const r = q.fundingRate({ side: "short", notional: 10000, fundingRatePct: 0.01, holdingDays: 1 });
  near(r.totalCashflow, 3);
  assert.strictEqual(r.isPaying, false);
  assert.ok(q.fundingRate({ side: "long", notional: -1, fundingRatePct: 0.01, holdingDays: 1 }).error);
});

// 7. Leverage ROE
test("leverageRoe: 10x long, +10% move", () => {
  const r = q.leverageRoe({ side: "long", entry: 100, exit: 110, leverage: 10, collateral: 1000 });
  assert.strictEqual(r.error, null);
  near(r.notional, 10000);
  near(r.qty, 100);
  near(r.grossPnl, 1000);
  near(r.entryFee, 5);
  near(r.exitFee, 5.5);
  near(r.netPnl, 989.5);
  near(r.grossRoePct, 100);
  near(r.netRoePct, 98.95);
  near(r.breakevenExit, (100 * 1.0005) / 0.9995);
  near(r.finalEquity, 1989.5);
});
test("leverageRoe: short profits when price falls", () => {
  const r = q.leverageRoe({ side: "short", entry: 100, exit: 90, leverage: 5, collateral: 1000, entryFeePct: 0, exitFeePct: 0 });
  near(r.grossPnl, 500);
  near(r.breakevenExit, 100);
  assert.ok(q.leverageRoe({ side: "long", entry: 100, exit: 90, leverage: 0.5, collateral: 1000 }).error);
});

// 8. Impermanent loss
test("impermanentLoss: 2x price move => -5.72%", () => {
  const r = q.impermanentLoss({ depositUsd: 10000, tokenAChangePct: 100, tokenBChangePct: 0, poolAprPct: 0, days: 30 });
  assert.strictEqual(r.error, null);
  near(r.priceRatio, 2);
  near(r.ilPct, -5.7191, 1e-3);
  near(r.hodlValue, 15000);
  near(r.lpValueBeforeFees, 10000 * Math.SQRT2);
  near(r.ilUsd, 10000 * Math.SQRT2 - 15000);
  assert.strictEqual(r.daysToBreakevenIl, Infinity);
});
test("impermanentLoss: fees offset IL", () => {
  const r = q.impermanentLoss({ depositUsd: 10000, tokenAChangePct: 100, tokenBChangePct: 0, poolAprPct: 36.5, days: 365 });
  near(r.feesEarnedUsd, 3650);
  near(r.dailyFeeUsd, 10);
  near(r.daysToBreakevenIl, Math.abs(r.ilUsd) / 10);
  const flat = q.impermanentLoss({ depositUsd: 1000, tokenAChangePct: 0, tokenBChangePct: 0 });
  near(flat.ilPct, 0);
  assert.strictEqual(flat.daysToBreakevenIl, 0);
  assert.ok(q.impermanentLoss({ depositUsd: 1000, tokenAChangePct: -100, tokenBChangePct: 0 }).error);
});

// 9. DCA
test("cryptoDca: linear path, harmonic-mean average", () => {
  const r = q.cryptoDca({ amountPerBuy: 100, numBuys: 3, startPrice: 100, endPrice: 50 });
  assert.strictEqual(r.error, null);
  const coins = 1 + 100 / 75 + 2;
  near(r.totalInvested, 300);
  near(r.totalCoins, coins);
  near(r.avgEntryPrice, 300 / coins);
  near(r.finalValue, coins * 50);
  near(r.lumpSumFinalValue, 150);
  near(r.dcaAdvantageUsd, coins * 50 - 150);
  assert.strictEqual(r.schedule.length, 3);
});
test("cryptoDca: dip path buys cheaper, custom prices", () => {
  const lin = q.cryptoDca({ amountPerBuy: 100, numBuys: 11, startPrice: 100, endPrice: 100, pathType: "linear" });
  const dip = q.cryptoDca({ amountPerBuy: 100, numBuys: 11, startPrice: 100, endPrice: 100, pathType: "dip" });
  assert.ok(dip.totalCoins > lin.totalCoins);
  const c = q.cryptoDca({ amountPerBuy: 50, numBuys: 2, startPrice: 1, endPrice: 1, customPrices: [10, 20, 40] });
  assert.strictEqual(c.numBuys, 3);
  near(c.totalCoins, 5 + 2.5 + 1.25);
  near(c.finalPrice, 40);
  assert.ok(q.cryptoDca({ amountPerBuy: 100, numBuys: 1, startPrice: 100, endPrice: 50 }).error);
});

// 10. Staking APY
test("stakingApy: 10% APR daily compounding", () => {
  const r = q.stakingApy({ principalTokens: 1000, tokenPrice: 2, aprPct: 10, compoundsPerYear: 365, durationDays: 365 });
  assert.strictEqual(r.error, null);
  near(r.effectiveApyPct, (Math.pow(1 + 0.1 / 365, 365) - 1) * 100);
  near(r.finalTokens, 1000 * Math.pow(1 + 0.1 / 365, 365));
  near(r.initialUsd, 2000);
  assert.strictEqual(r.freqTable.length, 5);
});
test("stakingApy: no compounding = simple interest; price drop", () => {
  const r = q.stakingApy({ principalTokens: 1000, tokenPrice: 1, aprPct: 10, compoundsPerYear: 0, durationDays: 365, priceChangePct: -5 });
  near(r.effectiveApyPct, 10);
  near(r.finalTokens, 1100);
  near(r.endTokenPrice, 0.95);
  near(r.finalUsd, 1045);
  near(r.breakevenPriceDropPct, (1000 / 1100 - 1) * 100);
  assert.ok(q.stakingApy({ principalTokens: 0, tokenPrice: 1, aprPct: 10, durationDays: 30 }).error);
});

// 11. Position size
test("positionSize: fee-adjusted risk sizing", () => {
  const r = q.positionSize({ side: "long", equity: 10000, riskPct: 1, entry: 100, stopLoss: 95, takeProfit: 110, feePct: 0 });
  assert.strictEqual(r.error, null);
  near(r.riskBudget, 100);
  near(r.qty, 20);
  near(r.positionUsd, 2000);
  near(r.requiredLeverage, 0.2);
  near(r.netProfit, 200);
  near(r.netLoss, 100);
  near(r.netRR, 2);
  near(r.breakevenWinRatePct, 100 / 3);
  const f = q.positionSize({ side: "long", equity: 10000, riskPct: 1, entry: 100, stopLoss: 95, takeProfit: 110, feePct: 0.05 });
  near(f.qty, 100 / (5 + 195 * 0.0005));
  near(f.netLoss, 100);
});
test("positionSize: short & validation", () => {
  const r = q.positionSize({ side: "short", equity: 5000, riskPct: 2, entry: 100, stopLoss: 104, takeProfit: 90 });
  assert.strictEqual(r.error, null);
  assert.ok(r.qty > 0);
  assert.ok(q.positionSize({ side: "short", equity: 5000, riskPct: 2, entry: 100, stopLoss: 96, takeProfit: 90 }).error);
});

// 12. Polymarket arbitrage
test("polymarketArbitrage: Yes 0.48 + No 0.49 is an arb", () => {
  const r = q.polymarketArbitrage({ yesPrice: 0.48, noPrice: 0.49, feePct: 0, stake: 970 });
  assert.strictEqual(r.error, null);
  near(r.combinedCost, 0.97);
  assert.strictEqual(r.isArb, true);
  near(r.shares, 1000);
  near(r.netProfit, 30);
  near(r.roiPct, 30 / 970 * 100);
  near(r.yesAllocation, 480);
  near(r.noAllocation, 490);
  near(r.fairYesProbPct, 0.48 / 0.97 * 100);
  near(r.maxBreakEvenFeePct, (1 / 0.97 - 1) * 100);
});
test("polymarketArbitrage: fees can erase the arb", () => {
  const r = q.polymarketArbitrage({ yesPrice: 0.48, noPrice: 0.49, feePct: 4, stake: 100 });
  assert.strictEqual(r.isArb, false);
  const n = q.polymarketArbitrage({ yesPrice: 0.52, noPrice: 0.5, stake: 100 });
  assert.strictEqual(n.isArb, false);
  near(n.maxBreakEvenFeePct, 0);
  assert.ok(q.polymarketArbitrage({ yesPrice: 1.2, noPrice: 0.5, stake: 100 }).error);
});

// 13. Crypto tax
test("cryptoTax: India VDA 30% + 1% TDS", () => {
  const r = q.cryptoTax({ buyPrice: 100, sellPrice: 200, quantity: 10, fees: 10, taxRatePct: 30, tdsPct: 1 });
  assert.strictEqual(r.error, null);
  near(r.costBasis, 1010);
  near(r.grossProceeds, 2000);
  near(r.taxableGain, 990);
  near(r.capitalGainsTax, 297);
  near(r.tdsOwed, 20);
  near(r.totalTaxOwed, 317);
  near(r.netAfterTaxProfit, 673);
  assert.strictEqual(r.presets.length, 6);
});
test("cryptoTax: losses incur no capital gains tax", () => {
  const r = q.cryptoTax({ buyPrice: 100, sellPrice: 50, quantity: 1, taxRatePct: 24 });
  near(r.taxableGain, -50);
  near(r.capitalGainsTax, 0);
  near(r.effectiveTaxRatePct, 0);
  assert.ok(q.cryptoTax({ buyPrice: 0, sellPrice: 50, quantity: 1 }).error);
});

// 14. Airdrop value
test("airdropValue: points share of pool", () => {
  const r = q.airdropValue({ yourPoints: 1000, totalPoints: 1e6, airdropPct: 10, expectedFdv: 1e9, totalSupply: 1e9, gasSpent: 100 });
  assert.strictEqual(r.error, null);
  near(r.shareOfPointsPct, 0.1);
  near(r.airdropPoolUsd, 1e8);
  near(r.tokenPrice, 1);
  near(r.yourTokens, 100000);
  near(r.yourValueUsd, 100000);
  near(r.netProfitUsd, 99900);
  near(r.valuePerPoint, 100);
  near(r.breakevenFdv, 100 / (0.1 * 0.001));
  assert.strictEqual(r.scenarios.length, 5);
  near(r.scenarios[4].yourValueUsd, 400000);
  assert.ok(q.airdropValue({ yourPoints: 2e6, totalPoints: 1e6, airdropPct: 10, expectedFdv: 1e9 }).error);
});

// 15. CAGR
test("cryptoCagr: from final value", () => {
  const r = q.cryptoCagr({ initialValue: 1000, finalValue: 8000, years: 3 });
  assert.strictEqual(r.error, null);
  near(r.cagrPct, 100);
  near(r.multiplier, 8);
  near(r.totalReturnPct, 700);
  near(r.doublingYears, 1);
  assert.strictEqual(r.yearlyTable.length, 3);
});
test("cryptoCagr: from target CAGR with months", () => {
  const r = q.cryptoCagr({ mode: "from-cagr", initialValue: 1000, targetCagrPct: 50, years: 1, months: 6 });
  assert.strictEqual(r.error, null);
  near(r.totalYears, 1.5);
  near(r.finalValue, 1000 * Math.pow(1.5, 1.5));
  assert.strictEqual(r.yearlyTable.length, 2); // Year 1 + fractional final row
  const neg = q.cryptoCagr({ initialValue: 1000, finalValue: 500, years: 2 });
  assert.ok(neg.cagrPct < 0);
  assert.strictEqual(neg.doublingYears, null);
  assert.ok(q.cryptoCagr({ initialValue: 1000, finalValue: 500, years: 0 }).error);
});

console.log("\n" + passed + " passed, " + failed + " failed (" + (passed + failed) + " tests)");
if (failed) {
  failures.forEach((f) => console.log(" - " + f));
  process.exit(1);
}
