(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.StaRKQuant = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /**
   * stark-crypto-quant-calculators
   * Zero-dependency pure math functions for the 15 free calculators at https://tools.stark-bot.com
   *
   * Every function takes a single options object and returns a result object
   * with an "error" field (null on success, or a human-readable message).
   * Inputs use the same units as the web calculators (percentages as 7.5 for 7.5%,
   * except Polymarket Yes/No prices which are dollars in (0, 1)).
   */

  var num = function (v, d) {
    return v === undefined || v === null || v === "" ? d : Number(v);
  };

  // =========================================================================
  // 1. Perp Liquidation & Position Sizer  ->  /perp-liquidation-calculator
  // =========================================================================
  function perpLiquidation(input) {
    input = input || {};
    var side = input.side === "short" ? "short" : "long";
    var balance = Number(input.balance);
    var riskPct = Number(input.riskPct);
    var entry = Number(input.entry);
    var stopLoss = Number(input.stopLoss);
    var leverage = Number(input.leverage);
    var maintMarginPct = num(input.maintMarginPct, 0.5);

    if (!(balance > 0 && riskPct > 0 && entry > 0 && stopLoss > 0 && leverage >= 1 && maintMarginPct >= 0)) {
      return { error: "All numeric inputs must be positive (leverage >= 1)." };
    }
    if (side === "long" && stopLoss >= entry) return { error: "For a LONG trade, Stop-Loss must be below Entry Price." };
    if (side === "short" && stopLoss <= entry) return { error: "For a SHORT trade, Stop-Loss must be above Entry Price." };

    var riskAmount = balance * (riskPct / 100);
    var stopDist = Math.abs(entry - stopLoss);
    var stopDistPct = (stopDist / entry) * 100;
    var qty = riskAmount / stopDist;
    var notional = qty * entry;
    var marginRequired = notional / leverage;
    var effectiveLeverage = notional / balance;

    // Isolated-margin liquidation (approx.): entry * (1 -/+ 1/L -/+ mm)
    var mm = maintMarginPct / 100;
    var rawLiq = side === "long" ? entry * (1 - 1 / leverage + mm) : entry * (1 + 1 / leverage - mm);
    var liqPrice = Math.max(0, rawLiq);

    var warnings = [];
    if (marginRequired > balance) {
      warnings.push("Margin required exceeds account balance. Lower risk %, widen leverage, or reduce size.");
    }
    if ((side === "long" && stopLoss <= liqPrice) || (side === "short" && stopLoss >= liqPrice)) {
      warnings.push("Warning: Liquidation price is closer than your Stop-Loss. Lower leverage immediately.");
    }

    var targets = [1, 2, 3, 5].map(function (r) {
      var targetPrice = side === "long" ? entry + r * stopDist : Math.max(0, entry - r * stopDist);
      var pnl = r * riskAmount;
      return {
        r: r,
        targetPrice: targetPrice,
        pnl: pnl,
        roePct: marginRequired > 0 ? (pnl / marginRequired) * 100 : 0,
        acctGainPct: (pnl / balance) * 100,
      };
    });

    return {
      error: null, side: side, riskAmount: riskAmount, riskPct: riskPct, stopDist: stopDist,
      stopDistPct: stopDistPct, qty: qty, notional: notional, marginRequired: marginRequired,
      effectiveLeverage: effectiveLeverage, liqPrice: liqPrice, warnings: warnings, targets: targets,
    };
  }

  // =========================================================================
  // 2. Polymarket Edge & Kelly Bet Sizer  ->  /polymarket-kelly-calculator
  // =========================================================================
  function kellyCriterion(input) {
    input = input || {};
    var marketPriceCents = Number(input.marketPriceCents);
    var trueProbPct = Number(input.trueProbPct);
    var bankroll = Number(input.bankroll);
    var kellyMult = num(input.kellyMult, 0.25);

    if (!(marketPriceCents > 0 && marketPriceCents < 100 && trueProbPct > 0 && trueProbPct < 100 && bankroll > 0 && kellyMult > 0)) {
      return { error: "Market price & probability must be between 1 and 99, bankroll > 0." };
    }

    var c = marketPriceCents / 100;
    var p = trueProbPct / 100;
    var b = (1 - c) / c; // net odds per $1 risked
    var edgePct = (p - c) * 100;
    var evPct = (p / c - 1) * 100;
    var fullKelly = (p - c) / (1 - c); // f* = (b*p - q) / b for binary contracts

    var hasEdge = fullKelly > 0;
    var appliedKelly = hasEdge ? Math.min(1, fullKelly * kellyMult) : 0;
    var betSize = bankroll * appliedKelly;
    var shares = c > 0 ? betSize / c : 0;
    var maxProfit = betSize * b;

    var comparisons = [
      { label: "0.25x Quarter-Kelly", mult: 0.25 },
      { label: "0.50x Half-Kelly", mult: 0.5 },
      { label: "1.00x Full Kelly", mult: 1.0 },
    ].map(function (row) {
      var frac = hasEdge ? Math.min(1, fullKelly * row.mult) : 0;
      var stake = bankroll * frac;
      return { label: row.label, pct: frac * 100, stake: stake, maxProfit: stake * b };
    });

    return {
      error: null, hasEdge: hasEdge, edgePct: edgePct, evPct: evPct,
      fullKellyPct: Math.max(0, fullKelly * 100), appliedKellyPct: appliedKelly * 100,
      betSize: betSize, shares: shares, maxProfit: maxProfit, roiPct: b * 100,
      expectedProfit: betSize * (evPct / 100), comparisons: comparisons,
      warning: hasEdge ? null : "No positive edge (your probability <= market price). Recommended bet is $0.",
    };
  }

  // =========================================================================
  // 3. 2x / 5x / 10x Profit-Taking Ladder  ->  /crypto-profit-ladder
  // =========================================================================
  function profitLadder(input) {
    input = input || {};
    var initialBuy = Number(input.initialBuy);
    var entryPrice = Number(input.entryPrice);
    var sell2xPct = Number(input.sell2xPct);
    var sell5xPct = Number(input.sell5xPct);
    var sell10xPct = Number(input.sell10xPct);

    if (!(initialBuy > 0 && entryPrice > 0 && sell2xPct >= 0 && sell5xPct >= 0 && sell10xPct >= 0)) {
      return { error: "Initial buy & entry price must be > 0, sell percentages >= 0." };
    }
    if (sell2xPct + sell5xPct + sell10xPct > 100) {
      return { error: "Total sell percentage across 2x, 5x, and 10x cannot exceed 100%." };
    }

    var initialTokens = initialBuy / entryPrice;
    var tierDefs = [
      { mult: 2, sellPct: sell2xPct },
      { mult: 5, sellPct: sell5xPct },
      { mult: 10, sellPct: sell10xPct },
    ];
    var remainingPct = 100, cumProceeds = 0, cumProfit = 0;

    var tiers = tierDefs.map(function (t) {
      var targetPrice = entryPrice * t.mult;
      var tokensSold = initialTokens * (t.sellPct / 100);
      var proceeds = tokensSold * targetPrice;
      var costBasis = initialBuy * (t.sellPct / 100);
      var realizedProfit = proceeds - costBasis;
      remainingPct -= t.sellPct;
      cumProceeds += proceeds;
      cumProfit += realizedProfit;
      var remainingTokens = initialTokens * (remainingPct / 100);
      return {
        mult: t.mult, sellPct: t.sellPct, targetPrice: targetPrice, tokensSold: tokensSold,
        proceeds: proceeds, realizedProfit: realizedProfit, cumProceeds: cumProceeds,
        principalRecoveredPct: (cumProceeds / initialBuy) * 100, remainingTokens: remainingTokens,
        moonbagValue: remainingTokens * targetPrice,
      };
    });

    var finalMoonbagTokens = initialTokens * (remainingPct / 100);
    var finalMoonbagValueAt10x = finalMoonbagTokens * (entryPrice * 10);

    return {
      error: null, initialBuy: initialBuy, entryPrice: entryPrice, initialTokens: initialTokens,
      totalRealizedProceeds: cumProceeds, totalRealizedProfit: cumProfit,
      cashOutMultiple: cumProceeds / initialBuy, houseMoneyAt2x: tiers[0].cumProceeds >= initialBuy,
      finalMoonbagPct: remainingPct, finalMoonbagTokens: finalMoonbagTokens,
      finalMoonbagValueAt10x: finalMoonbagValueAt10x,
      totalValueAt10x: cumProceeds + finalMoonbagValueAt10x, tiers: tiers,
    };
  }

  // =========================================================================
  // 4. Token Market-Cap & FDV Comparator  ->  /fdv-market-cap-calculator
  // =========================================================================
  function fdvMarketCap(input) {
    input = input || {};
    var currentPrice = Number(input.currentPrice);
    var circSupply = Number(input.circSupply);
    var totalSupply = Number(input.totalSupply);
    var targetMcap = Number(input.targetMcap);

    if (!(currentPrice > 0 && circSupply > 0 && totalSupply > 0 && targetMcap > 0)) {
      return { error: "All valuation inputs must be greater than 0." };
    }
    if (circSupply > totalSupply) return { error: "Circulating supply cannot exceed Total / FDV supply." };

    var impliedPrice = targetMcap / circSupply;
    var upsideMultiple = impliedPrice / currentPrice;
    return {
      error: null,
      currentMcap: currentPrice * circSupply,
      currentFdv: currentPrice * totalSupply,
      circRatioPct: (circSupply / totalSupply) * 100,
      fdvDilutionDragPct: (1 - circSupply / totalSupply) * 100,
      fdvToMcapRatio: totalSupply / circSupply,
      impliedPrice: impliedPrice,
      impliedPriceFdvAdjusted: targetMcap / totalSupply,
      upsideMultiple: upsideMultiple,
      upsidePct: (upsideMultiple - 1) * 100,
    };
  }

  // =========================================================================
  // 5. AI Media & API Cost Estimator  ->  /ai-media-cost-calculator
  // =========================================================================
  var AI_COST_DEFAULTS = { audioPerMinute: 0.24, videoPerShort: 1.75, imageEach: 0.04, infraMonthly: 29 };

  function aiMediaCost(input) {
    input = input || {};
    var monthlyShorts = Math.max(0, Number(input.monthlyShorts) || 0);
    var audioMinutes = Math.max(0, Number(input.audioMinutes) || 0);
    var monthlyImages = Math.max(0, Number(input.monthlyImages) || 0);
    var rates = input.rates || {};
    var rAudio = num(rates.audioPerMinute, AI_COST_DEFAULTS.audioPerMinute);
    var rVideo = num(rates.videoPerShort, AI_COST_DEFAULTS.videoPerShort);
    var rImage = num(rates.imageEach, AI_COST_DEFAULTS.imageEach);
    var rInfra = num(rates.infraMonthly, AI_COST_DEFAULTS.infraMonthly);

    var paidAudioCost = audioMinutes * rAudio;
    var paidVideoCost = monthlyShorts * rVideo;
    var paidImageCost = monthlyImages * rImage;
    var any = monthlyShorts > 0 || audioMinutes > 0 || monthlyImages > 0;
    var paidInfraCost = any ? rInfra : 0;
    var paidMonthlyTotal = paidAudioCost + paidVideoCost + paidImageCost + paidInfraCost;
    var paidAnnualTotal = paidMonthlyTotal * 12;

    return {
      error: null,
      paidAudioCost: paidAudioCost,
      paidVideoCost: paidVideoCost,
      paidImageCost: paidImageCost,
      paidInfraCost: paidInfraCost,
      paidMonthlyTotal: paidMonthlyTotal,
      paidAnnualTotal: paidAnnualTotal,
      freeMonthlyTotal: 0,
      annualSavings: paidAnnualTotal,
      costPerShortPaid: monthlyShorts > 0 ? paidMonthlyTotal / monthlyShorts : 0,
      costPerShortFree: 0,
      breakdown: [
        { layer: "Voiceover TTS", paid: paidAudioCost, open: "Edge-TTS ($0)" },
        { layer: "Vertical Video Render", paid: paidVideoCost, open: "FFmpeg + Pillow + PixVerse Daily ($0)" },
        { layer: "Thumbnails & Visuals", paid: paidImageCost, open: "Pillow Charts / Free Tiers ($0)" },
        { layer: "Hosting & Analytics", paid: paidInfraCost, open: "Cloudflare Pages + PostHog ($0)" },
      ],
    };
  }

  // =========================================================================
  // 6. Perp Funding Rate Cost & Annualized APR  ->  /funding-rate-calculator
  // =========================================================================
  function fundingRate(input) {
    input = input || {};
    var side = input.side === "short" ? "short" : "long";
    var notional = Number(input.notional);
    var fundingRatePct = Number(input.fundingRatePct);
    var intervalHours = num(input.intervalHours, 8);
    var holdingDays = Number(input.holdingDays);

    if (!(notional > 0 && Number.isFinite(fundingRatePct) && intervalHours > 0 && holdingDays > 0)) {
      return { error: "Notional, interval hours, and holding days must be > 0, and funding rate must be a valid number." };
    }

    var intervalsPerDay = 24 / intervalHours;
    var totalIntervals = intervalsPerDay * holdingDays;
    var perIntervalRaw = notional * (fundingRatePct / 100);
    // Positive funding => longs pay shorts; negative funding => shorts pay longs
    var signedPerInterval = side === "long" ? -perIntervalRaw : perIntervalRaw;
    var dailyCashflow = signedPerInterval * intervalsPerDay;
    var totalCashflow = signedPerInterval * totalIntervals;
    var sign = side === "long" ? -1 : 1;

    return {
      error: null, side: side, notional: notional, fundingRatePct: fundingRatePct,
      intervalHours: intervalHours, intervalsPerDay: intervalsPerDay, holdingDays: holdingDays,
      totalIntervals: totalIntervals, signedPerInterval: signedPerInterval,
      dailyCashflow: dailyCashflow, totalCashflow: totalCashflow,
      annualizedAprPct: Math.abs(fundingRatePct) * intervalsPerDay * 365,
      signedAprPct: sign * fundingRatePct * intervalsPerDay * 365,
      breakevenMovePct: (-totalCashflow / notional) * 100,
      isPaying: totalCashflow < 0,
      horizons: [1, 7, 30, 90, 365].map(function (days) {
        var cashflow = dailyCashflow * days;
        return { days: days, cashflow: cashflow, pctOfNotional: (cashflow / notional) * 100 };
      }),
    };
  }

  // =========================================================================
  // 7. Leverage PnL, ROE & Fee Breakeven  ->  /leverage-roe-calculator
  // =========================================================================
  function leverageRoe(input) {
    input = input || {};
    var side = input.side === "short" ? "short" : "long";
    var entry = Number(input.entry);
    var exit = Number(input.exit);
    var leverage = Number(input.leverage);
    var collateral = Number(input.collateral);
    var entryFeePct = num(input.entryFeePct, 0.05);
    var exitFeePct = num(input.exitFeePct, 0.05);

    if (!(entry > 0 && exit > 0 && leverage >= 1 && collateral > 0 && entryFeePct >= 0 && exitFeePct >= 0)) {
      return { error: "Entry, exit, collateral must be > 0, leverage >= 1, and fees >= 0." };
    }
    if (entryFeePct >= 50 || exitFeePct >= 50) return { error: "Fee percentages must be realistic (< 50%)." };

    var notional = collateral * leverage;
    var qty = notional / entry;
    var grossPnl = side === "long" ? qty * (exit - entry) : qty * (entry - exit);
    var fe = entryFeePct / 100, fx = exitFeePct / 100;
    var entryFee = notional * fe;
    var exitFee = qty * exit * fx;
    var totalFees = entryFee + exitFee;
    var netPnl = grossPnl - totalFees;
    var breakevenExit = side === "long" ? (entry * (1 + fe)) / (1 - fx) : (entry * (1 - fe)) / (1 + fx);

    return {
      error: null, side: side, notional: notional, qty: qty,
      priceChangePct: ((exit - entry) / entry) * 100,
      grossPnl: grossPnl, entryFee: entryFee, exitFee: exitFee, totalFees: totalFees, netPnl: netPnl,
      grossRoePct: (grossPnl / collateral) * 100, netRoePct: (netPnl / collateral) * 100,
      finalEquity: collateral + netPnl, feeDragOnMarginPct: (totalFees / collateral) * 100,
      breakevenExit: breakevenExit,
      breakevenMovePct: Math.abs((breakevenExit - entry) / entry) * 100,
      comparisons: [1, 3, 5, 10, 20].map(function (lev) {
        var n = collateral * lev;
        var q = n / entry;
        var g = side === "long" ? q * (exit - entry) : q * (entry - exit);
        var fees = n * fe + q * exit * fx;
        return { leverage: lev, notional: n, totalFees: fees, netPnl: g - fees, netRoePct: ((g - fees) / collateral) * 100 };
      }),
    };
  }

  // =========================================================================
  // 8. DeFi LP Impermanent Loss (50/50 AMM)  ->  /impermanent-loss-calculator
  // =========================================================================
  function impermanentLoss(input) {
    input = input || {};
    var depositUsd = Number(input.depositUsd);
    var tokenAChangePct = Number(input.tokenAChangePct);
    var tokenBChangePct = Number(input.tokenBChangePct);
    var poolAprPct = num(input.poolAprPct, 0);
    var days = num(input.days, 30);

    if (!(depositUsd > 0 && Number.isFinite(tokenAChangePct) && Number.isFinite(tokenBChangePct) && poolAprPct >= 0 && days >= 0)) {
      return { error: "Deposit must be > 0, APR >= 0, days >= 0, and price changes valid." };
    }
    if (tokenAChangePct <= -100 || tokenBChangePct <= -100) {
      return { error: "Token price change must be greater than -100%." };
    }

    var rA = 1 + tokenAChangePct / 100;
    var rB = 1 + tokenBChangePct / 100;
    var priceRatio = rA / rB;
    var hodlValue = depositUsd * 0.5 * (rA + rB);
    var lpValueBeforeFees = depositUsd * Math.sqrt(rA * rB);
    var ilPct = ((2 * Math.sqrt(priceRatio)) / (1 + priceRatio) - 1) * 100; // <= 0
    var ilUsd = lpValueBeforeFees - hodlValue; // <= 0
    var feesEarnedUsd = depositUsd * (poolAprPct / 100) * (days / 365);
    var lpValueWithFees = lpValueBeforeFees + feesEarnedUsd;
    var dailyFeeUsd = (depositUsd * (poolAprPct / 100)) / 365;
    var daysToBreakevenIl = Math.abs(ilUsd) < 1e-9 ? 0 : dailyFeeUsd > 0 ? Math.abs(ilUsd) / dailyFeeUsd : Infinity;

    return {
      error: null, depositUsd: depositUsd, priceRatio: priceRatio, hodlValue: hodlValue,
      lpValueBeforeFees: lpValueBeforeFees, ilPct: ilPct, ilUsd: ilUsd,
      feesEarnedUsd: feesEarnedUsd, lpValueWithFees: lpValueWithFees,
      netVsHodlUsd: lpValueWithFees - hodlValue, netPnlVsInitialUsd: lpValueWithFees - depositUsd,
      dailyFeeUsd: dailyFeeUsd, daysToBreakevenIl: daysToBreakevenIl,
      scenarios: [1.25, 1.5, 2, 3, 4, 5].map(function (k) {
        var hodl = depositUsd * 0.5 * (k + 1);
        var lp = depositUsd * Math.sqrt(k);
        return { multiple: k, ilPct: ((2 * Math.sqrt(k)) / (1 + k) - 1) * 100, ilUsd: lp - hodl };
      }),
    };
  }

  // =========================================================================
  // 9. Crypto Dollar-Cost Averaging (DCA) Simulator  ->  /crypto-dca-calculator
  // =========================================================================
  function cryptoDca(input) {
    input = input || {};
    var amountPerBuy = Number(input.amountPerBuy);
    var numBuys = Math.floor(Number(input.numBuys));
    var startPrice = Number(input.startPrice);
    var endPrice = Number(input.endPrice);
    var pathType = input.pathType === "dip" || input.pathType === "rally" ? input.pathType : "linear";
    var customPrices = Array.isArray(input.customPrices) ? input.customPrices : null;

    if (!(amountPerBuy > 0 && numBuys >= 2 && startPrice > 0 && endPrice > 0)) {
      return { error: "Amount per buy, start price, end price must be > 0, and number of buys >= 2." };
    }

    var prices = [];
    var i, t, base, price;
    if (customPrices && customPrices.length >= 2) {
      for (i = 0; i < customPrices.length; i++) {
        var v = Number(customPrices[i]);
        if (!(v > 0)) return { error: "All custom prices must be > 0." };
        prices.push(v);
      }
    } else {
      for (i = 0; i < numBuys; i++) {
        t = i / (numBuys - 1);
        base = startPrice + (endPrice - startPrice) * t;
        price = base;
        if (pathType === "dip") price = Math.max(1e-6, base * (1 - 0.35 * Math.sin(Math.PI * t)));
        else if (pathType === "rally") price = base * (1 + 0.35 * Math.sin(Math.PI * t));
        prices.push(price);
      }
    }

    var actualBuys = prices.length;
    var finalPrice = customPrices ? prices[prices.length - 1] : endPrice;
    var initialPrice = customPrices ? prices[0] : startPrice;

    var totalCoins = 0;
    var schedule = [];
    for (i = 0; i < actualBuys; i++) {
      var bought = amountPerBuy / prices[i];
      totalCoins += bought;
      schedule.push({
        buyIndex: i + 1, price: prices[i], coinsBought: bought,
        cumInvested: amountPerBuy * (i + 1), cumCoins: totalCoins,
        runningAvg: (amountPerBuy * (i + 1)) / totalCoins,
      });
    }

    var totalInvested = amountPerBuy * actualBuys;
    var finalValue = totalCoins * finalPrice;
    var netProfit = finalValue - totalInvested;
    var lumpSumCoins = totalInvested / initialPrice;
    var lumpSumFinalValue = lumpSumCoins * finalPrice;
    var lumpSumProfit = lumpSumFinalValue - totalInvested;

    var checkpoints = [];
    var steps = Math.min(6, actualBuys);
    for (var s = 0; s < steps; s++) {
      checkpoints.push(schedule[Math.round((s * (actualBuys - 1)) / (steps - 1))]);
    }

    return {
      error: null, pathType: pathType, numBuys: actualBuys, totalInvested: totalInvested,
      totalCoins: totalCoins, avgEntryPrice: totalInvested / totalCoins, finalPrice: finalPrice,
      finalValue: finalValue, netProfit: netProfit, roiPct: (netProfit / totalInvested) * 100,
      lumpSumCoins: lumpSumCoins, lumpSumFinalValue: lumpSumFinalValue, lumpSumProfit: lumpSumProfit,
      lumpSumRoiPct: (lumpSumProfit / totalInvested) * 100, dcaAdvantageUsd: finalValue - lumpSumFinalValue,
      schedule: schedule, checkpoints: checkpoints,
    };
  }

  // =========================================================================
  // 10. Staking APR-to-APY & Compounding Yield  ->  /staking-apy-calculator
  // =========================================================================
  function stakingApy(input) {
    input = input || {};
    var principalTokens = Number(input.principalTokens);
    var tokenPrice = Number(input.tokenPrice);
    var aprPct = Number(input.aprPct);
    var compoundsPerYear = num(input.compoundsPerYear, 365);
    var durationDays = Number(input.durationDays);
    var priceChangePct = num(input.priceChangePct, 0);

    if (!(principalTokens > 0 && tokenPrice > 0 && aprPct >= 0 && compoundsPerYear >= 0 && durationDays > 0 && Number.isFinite(priceChangePct))) {
      return { error: "Principal, token price, and duration must be > 0; APR and compounding >= 0." };
    }
    if (priceChangePct <= -100) return { error: "Token price change must be greater than -100%." };

    var r = aprPct / 100;
    var years = durationDays / 365;
    var grow = function (P, n) {
      return n > 0 ? P * Math.pow(1 + r / n, n * years) : P * (1 + r * years);
    };
    var effectiveApyPct = compoundsPerYear > 0 ? (Math.pow(1 + r / compoundsPerYear, compoundsPerYear) - 1) * 100 : aprPct;
    var finalTokens = grow(principalTokens, compoundsPerYear);
    var rewardTokens = finalTokens - principalTokens;
    var initialUsd = principalTokens * tokenPrice;
    var endTokenPrice = tokenPrice * (1 + priceChangePct / 100);
    var finalUsd = finalTokens * endTokenPrice;
    var netProfitUsd = finalUsd - initialUsd;

    return {
      error: null, principalTokens: principalTokens, tokenPrice: tokenPrice, endTokenPrice: endTokenPrice,
      aprPct: aprPct, compoundsPerYear: compoundsPerYear, durationDays: durationDays,
      effectiveApyPct: effectiveApyPct, finalTokens: finalTokens, rewardTokens: rewardTokens,
      initialUsd: initialUsd, finalUsd: finalUsd, rewardValueAtEndPrice: rewardTokens * endTokenPrice,
      netProfitUsd: netProfitUsd, totalRoiUsdPct: (netProfitUsd / initialUsd) * 100,
      breakevenPriceDropPct: (principalTokens / finalTokens - 1) * 100,
      freqTable: [
        { label: "No Compounding (Simple APR)", n: 0 },
        { label: "Yearly (1x / yr)", n: 1 },
        { label: "Monthly (12x / yr)", n: 12 },
        { label: "Weekly (52x / yr)", n: 52 },
        { label: "Daily (365x / yr)", n: 365 },
      ].map(function (f) {
        var tokens = grow(principalTokens, f.n);
        return {
          label: f.label, n: f.n,
          apyPct: f.n > 0 ? (Math.pow(1 + r / f.n, f.n) - 1) * 100 : aprPct,
          finalTokens: tokens, rewardTokens: tokens - principalTokens, finalUsd: tokens * endTokenPrice,
        };
      }),
    };
  }

  // =========================================================================
  // 11. Position Size & Stop-Loss (fee-adjusted)  ->  /crypto-position-size-calculator
  // =========================================================================
  function positionSize(input) {
    input = input || {};
    var side = input.side === "short" ? "short" : "long";
    var equity = Number(input.equity);
    var riskPct = Number(input.riskPct);
    var entry = Number(input.entry);
    var stopLoss = Number(input.stopLoss);
    var takeProfit = Number(input.takeProfit);
    var feePct = num(input.feePct, 0.05);

    if (!(equity > 0 && riskPct > 0 && riskPct <= 100 && entry > 0 && stopLoss > 0 && takeProfit > 0 && feePct >= 0 && feePct < 10)) {
      return { error: "Equity, entry, stop-loss, take-profit must be > 0; risk % in (0, 100]; fee % in [0, 10)." };
    }
    if (side === "long" && stopLoss >= entry) return { error: "For a LONG trade, Stop-Loss must be below Entry Price." };
    if (side === "long" && takeProfit <= entry) return { error: "For a LONG trade, Take-Profit must be above Entry Price." };
    if (side === "short" && stopLoss <= entry) return { error: "For a SHORT trade, Stop-Loss must be above Entry Price." };
    if (side === "short" && takeProfit >= entry) return { error: "For a SHORT trade, Take-Profit must be below Entry Price." };

    var riskBudget = equity * (riskPct / 100);
    var stopDist = Math.abs(entry - stopLoss);
    var tpDist = Math.abs(takeProfit - entry);
    var f = feePct / 100;

    // Fee-adjusted sizing: total loss on stop-out (price move + entry fee + stop exit fee) == riskBudget
    var lossPerUnit = stopDist + (entry + stopLoss) * f;
    var qty = riskBudget / lossPerUnit;
    var positionUsd = qty * entry;
    var requiredLeverage = positionUsd / equity;
    var entryFee = qty * entry * f;
    var totalStopFees = entryFee + qty * stopLoss * f;
    var totalTpFees = entryFee + qty * takeProfit * f;
    var grossProfit = qty * tpDist;
    var netProfit = grossProfit - totalTpFees;
    var grossLoss = qty * stopDist;
    var netLoss = grossLoss + totalStopFees;
    var netRR = netLoss > 0 ? netProfit / netLoss : 0;

    var warnings = [];
    if (requiredLeverage > 20) {
      warnings.push("Required leverage exceeds 20x (" + requiredLeverage.toFixed(1) + "x). Tight stops with high risk % amplify liquidation and slippage risk.");
    }
    if (netProfit <= 0) {
      warnings.push("Warning: Round-trip fees exceed your take-profit distance. Widen take-profit or lower fee rate.");
    }

    return {
      error: null, side: side, equity: equity, riskPct: riskPct, riskBudget: riskBudget,
      stopDist: stopDist, stopDistPct: (stopDist / entry) * 100, tpDist: tpDist, tpDistPct: (tpDist / entry) * 100,
      qty: qty, positionUsd: positionUsd, requiredLeverage: requiredLeverage, entryFee: entryFee,
      totalStopFees: totalStopFees, totalTpFees: totalTpFees, grossProfit: grossProfit, netProfit: netProfit,
      grossLoss: grossLoss, netLoss: netLoss, grossRR: tpDist / stopDist, netRR: netRR,
      netAcctGainPct: (netProfit / equity) * 100,
      breakevenWinRatePct: netRR > 0 ? (1 / (1 + netRR)) * 100 : 100,
      warnings: warnings,
      riskScenarios: [0.5, 1, 1.5, 2, 3].map(function (rp) {
        var q = (equity * (rp / 100)) / lossPerUnit;
        var notional = q * entry;
        return {
          riskPct: rp, riskUsd: equity * (rp / 100), positionUsd: notional, qty: q,
          leverage: notional / equity, netProfit: q * tpDist - q * (entry + takeProfit) * f,
        };
      }),
    };
  }

  // =========================================================================
  // 12. Polymarket Arbitrage & Implied Probability  ->  /polymarket-arbitrage-calculator
  // =========================================================================
  function polymarketArbitrage(input) {
    input = input || {};
    var yesPrice = Number(input.yesPrice);
    var noPrice = Number(input.noPrice);
    var feePct = num(input.feePct, 0);
    var stake = Number(input.stake);

    if (!(yesPrice > 0 && yesPrice < 1 && noPrice > 0 && noPrice < 1 && feePct >= 0 && feePct < 50 && stake > 0)) {
      return { error: "Yes & No prices must be between $0.01 and $0.99, fee % >= 0, and stake > 0." };
    }

    var combinedCost = yesPrice + noPrice;
    var effectiveCombinedCost = combinedCost * (1 + feePct / 100);
    var shares = stake / effectiveCombinedCost; // each matched Yes+No pair settles at exactly $1.00
    var netProfit = shares - stake;

    return {
      error: null, yesPrice: yesPrice, noPrice: noPrice, feePct: feePct, stake: stake,
      combinedCost: combinedCost, effectiveCombinedCost: effectiveCombinedCost,
      rawOverroundPct: (combinedCost - 1) * 100,
      effectiveOverroundPct: (effectiveCombinedCost - 1) * 100,
      isArb: effectiveCombinedCost < 1,
      shares: shares,
      yesAllocation: stake * (yesPrice / combinedCost),
      noAllocation: stake * (noPrice / combinedCost),
      guaranteedPayout: shares, netProfit: netProfit, roiPct: (netProfit / stake) * 100,
      rawYesProbPct: yesPrice * 100, rawNoProbPct: noPrice * 100,
      fairYesProbPct: (yesPrice / combinedCost) * 100, fairNoProbPct: (noPrice / combinedCost) * 100,
      maxBreakEvenFeePct: combinedCost < 1 ? (1 / combinedCost - 1) * 100 : 0,
      feeScenarios: [0, 0.5, 1.0, 2.0, 3.0].map(function (fp) {
        var eff = combinedCost * (1 + fp / 100);
        var payout = stake / eff;
        return { feePct: fp, effectivePairCost: eff, guaranteedPayout: payout, netProfit: payout - stake, roiPct: ((payout - stake) / stake) * 100 };
      }),
    };
  }

  // =========================================================================
  // 13. Crypto Capital Gains & Tax Estimator  ->  /crypto-tax-calculator
  // =========================================================================
  function cryptoTax(input) {
    input = input || {};
    var buyPrice = Number(input.buyPrice);
    var sellPrice = Number(input.sellPrice);
    var quantity = Number(input.quantity);
    var fees = num(input.fees, 0);
    var holdingPeriod = input.holdingPeriod === "long" ? "long" : "short";
    var taxRatePct = num(input.taxRatePct, 24);
    var tdsPct = num(input.tdsPct, 0);

    if (!(buyPrice > 0 && sellPrice >= 0 && quantity > 0 && fees >= 0 && taxRatePct >= 0 && taxRatePct <= 100 && tdsPct >= 0 && tdsPct <= 100)) {
      return { error: "Buy price & quantity must be > 0; sell price, fees, and tax rates must be >= 0." };
    }

    var grossCost = buyPrice * quantity;
    var costBasis = grossCost + fees;
    var grossProceeds = sellPrice * quantity;
    var taxableGain = grossProceeds - costBasis;
    var capitalGainsTax = taxableGain > 0 ? taxableGain * (taxRatePct / 100) : 0;
    var tdsOwed = grossProceeds * (tdsPct / 100);
    var totalTaxOwed = capitalGainsTax + tdsOwed;
    var netAfterTaxProfit = taxableGain - totalTaxOwed;

    return {
      error: null, holdingPeriod: holdingPeriod, grossCost: grossCost, costBasis: costBasis,
      grossProceeds: grossProceeds, fees: fees, grossGain: (sellPrice - buyPrice) * quantity,
      taxableGain: taxableGain, taxRatePct: taxRatePct, tdsPct: tdsPct,
      capitalGainsTax: capitalGainsTax, tdsOwed: tdsOwed, totalTaxOwed: totalTaxOwed,
      netAfterTaxProfit: netAfterTaxProfit,
      effectiveTaxRatePct: taxableGain > 0 ? (totalTaxOwed / taxableGain) * 100 : 0,
      netRoiPct: costBasis > 0 ? (netAfterTaxProfit / costBasis) * 100 : 0,
      presets: [
        { label: "US Short-Term (24%)", rate: 24, tds: 0 },
        { label: "US Long-Term (15%)", rate: 15, tds: 0 },
        { label: "US Long-Term High (20%)", rate: 20, tds: 0 },
        { label: "India VDA (30% + 1% TDS)", rate: 30, tds: 1 },
        { label: "UK Capital Gains (20%)", rate: 20, tds: 0 },
        { label: "0% Crypto Tax Regime", rate: 0, tds: 0 },
      ].map(function (p) {
        var cgt = taxableGain > 0 ? taxableGain * (p.rate / 100) : 0;
        var tds = grossProceeds * (p.tds / 100);
        var tot = cgt + tds;
        return { label: p.label, ratePct: p.rate, tdsPct: p.tds, totalTax: tot, netProfit: taxableGain - tot, effectiveRatePct: taxableGain > 0 ? (tot / taxableGain) * 100 : 0 };
      }),
    };
  }

  // =========================================================================
  // 14. Crypto Airdrop & Points Value Estimator  ->  /airdrop-value-calculator
  // =========================================================================
  function airdropValue(input) {
    input = input || {};
    var yourPoints = Number(input.yourPoints);
    var totalPoints = Number(input.totalPoints);
    var airdropPct = Number(input.airdropPct);
    var expectedFdv = Number(input.expectedFdv);
    var totalSupply = num(input.totalSupply, 1000000000);
    var gasSpent = num(input.gasSpent, 0);

    if (!(yourPoints > 0 && totalPoints > 0 && airdropPct > 0 && airdropPct <= 100 && expectedFdv > 0 && totalSupply > 0 && gasSpent >= 0)) {
      return { error: "Points, FDV, total supply must be > 0; airdrop % in (0, 100]; gas spent >= 0." };
    }
    if (yourPoints > totalPoints) return { error: "Your points cannot exceed Total Protocol Points." };

    var shareOfPoints = yourPoints / totalPoints;
    var airdropPoolUsd = expectedFdv * (airdropPct / 100);
    var yourValueUsd = airdropPoolUsd * shareOfPoints;
    var netProfitUsd = yourValueUsd - gasSpent;

    return {
      error: null, yourPoints: yourPoints, totalPoints: totalPoints,
      shareOfPointsPct: shareOfPoints * 100, airdropPct: airdropPct, expectedFdv: expectedFdv,
      totalSupply: totalSupply, airdropPoolUsd: airdropPoolUsd,
      airdropPoolTokens: totalSupply * (airdropPct / 100), tokenPrice: expectedFdv / totalSupply,
      yourTokens: totalSupply * (airdropPct / 100) * shareOfPoints, yourValueUsd: yourValueUsd,
      valuePerPoint: airdropPoolUsd / totalPoints, gasSpent: gasSpent, netProfitUsd: netProfitUsd,
      roiPct: gasSpent > 0 ? (netProfitUsd / gasSpent) * 100 : null,
      breakevenFdv: gasSpent / ((airdropPct / 100) * shareOfPoints),
      scenarios: [
        { label: "Bear (0.25x FDV)", mult: 0.25 },
        { label: "Conservative (0.5x)", mult: 0.5 },
        { label: "Base Case (1.0x)", mult: 1.0 },
        { label: "Bull Case (2.0x)", mult: 2.0 },
        { label: "Moon Case (4.0x)", mult: 4.0 },
      ].map(function (s) {
        var fdv = expectedFdv * s.mult;
        var pool = fdv * (airdropPct / 100);
        var val = pool * shareOfPoints;
        return { label: s.label, fdv: fdv, tokenPrice: fdv / totalSupply, valuePerPoint: pool / totalPoints, yourValueUsd: val, netProfitUsd: val - gasSpent };
      }),
    };
  }

  // =========================================================================
  // 15. Crypto CAGR & Compounding Return  ->  /crypto-cagr-calculator
  // =========================================================================
  function cryptoCagr(input) {
    input = input || {};
    var mode = input.mode === "from-cagr" ? "from-cagr" : "from-final";
    var initialValue = Number(input.initialValue);
    var finalValue = Number(input.finalValue);
    var targetCagrPct = Number(input.targetCagrPct);
    var years = num(input.years, 0);
    var months = num(input.months, 0);
    var totalYears = years + months / 12;

    if (!(initialValue > 0 && years >= 0 && months >= 0 && totalYears > 0)) {
      return { error: "Initial investment must be > 0 and total time horizon must be > 0." };
    }
    if (mode === "from-final" && !(finalValue > 0)) return { error: "Final portfolio value must be > 0." };
    if (mode === "from-cagr" && !(targetCagrPct > -100)) return { error: "Target annual CAGR % must be greater than -100%." };

    var cagrPct, computedFinal;
    if (mode === "from-final") {
      computedFinal = finalValue;
      cagrPct = (Math.pow(computedFinal / initialValue, 1 / totalYears) - 1) * 100;
    } else {
      cagrPct = targetCagrPct;
      computedFinal = initialValue * Math.pow(1 + cagrPct / 100, totalYears);
    }

    var multiplier = computedFinal / initialValue;
    var rate = cagrPct / 100;
    var maxYears = Math.min(Math.floor(totalYears), 30);
    var yearlyTable = [];
    var prevVal = initialValue;
    for (var y = 1; y <= maxYears; y++) {
      var val = initialValue * Math.pow(1 + rate, y);
      yearlyTable.push({ label: "Year " + y, year: y, value: val, annualGain: val - prevVal, cumulativeGain: val - initialValue, multiple: val / initialValue });
      prevVal = val;
    }
    if (totalYears > maxYears && totalYears <= 30) {
      yearlyTable.push({
        label: "Final (" + totalYears.toFixed(2) + "y)", year: totalYears, value: computedFinal,
        annualGain: computedFinal - prevVal, cumulativeGain: computedFinal - initialValue, multiple: multiplier,
      });
    }

    return {
      error: null, mode: mode, initialValue: initialValue, finalValue: computedFinal,
      totalYears: totalYears, cagrPct: cagrPct, multiplier: multiplier,
      totalReturnUsd: computedFinal - initialValue, totalReturnPct: (multiplier - 1) * 100,
      doublingYears: cagrPct > 0 ? Math.log(2) / Math.log(1 + cagrPct / 100) : null,
      yearlyTable: yearlyTable,
    };
  }

  // Slug -> function map, matching the live pages on https://tools.stark-bot.com/<slug>
  var calculators = {
    "perp-liquidation-calculator": perpLiquidation,
    "funding-rate-calculator": fundingRate,
    "leverage-roe-calculator": leverageRoe,
    "crypto-position-size-calculator": positionSize,
    "polymarket-kelly-calculator": kellyCriterion,
    "polymarket-arbitrage-calculator": polymarketArbitrage,
    "crypto-profit-ladder": profitLadder,
    "fdv-market-cap-calculator": fdvMarketCap,
    "crypto-dca-calculator": cryptoDca,
    "airdrop-value-calculator": airdropValue,
    "impermanent-loss-calculator": impermanentLoss,
    "staking-apy-calculator": stakingApy,
    "crypto-tax-calculator": cryptoTax,
    "crypto-cagr-calculator": cryptoCagr,
    "ai-media-cost-calculator": aiMediaCost,
  };

  return {
    perpLiquidation: perpLiquidation,
    kellyCriterion: kellyCriterion,
    profitLadder: profitLadder,
    fdvMarketCap: fdvMarketCap,
    aiMediaCost: aiMediaCost,
    fundingRate: fundingRate,
    leverageRoe: leverageRoe,
    impermanentLoss: impermanentLoss,
    cryptoDca: cryptoDca,
    stakingApy: stakingApy,
    positionSize: positionSize,
    polymarketArbitrage: polymarketArbitrage,
    cryptoTax: cryptoTax,
    airdropValue: airdropValue,
    cryptoCagr: cryptoCagr,
    calculators: calculators,
    // Aliases matching the function names used on tools.stark-bot.com
    calcPerp: perpLiquidation,
    calcKelly: kellyCriterion,
    calcLadder: profitLadder,
    calcMcap: fdvMarketCap,
    calcAiCost: aiMediaCost,
    calcFunding: fundingRate,
    calcLeverageRoe: leverageRoe,
    calcImpermanentLoss: impermanentLoss,
    calcDca: cryptoDca,
    calcStakingApy: stakingApy,
    calcPositionSize: positionSize,
    calcPolymarketArb: polymarketArbitrage,
    calcCryptoTax: cryptoTax,
    calcAirdropValue: airdropValue,
    calcCagr: cryptoCagr,
  };
});
