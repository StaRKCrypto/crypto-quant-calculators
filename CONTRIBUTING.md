# Contributing to crypto-quant-calculators

Thanks for your interest in contributing! Every formula in this repo is pure, zero-dependency, and matches the live calculators at [tools.stark-bot.com](https://tools.stark-bot.com).

## Quick Start

```bash
git clone https://github.com/StaRKCrypto/crypto-quant-calculators.git
cd crypto-quant-calculators
npm test              # JavaScript tests (node js/test.js)
npm run test:python   # Python tests (python3 -m unittest python/test_calculators.py)
PYTHONPATH=src python3 -m unittest tests/test_original.py
PYTHONPATH=src python3 -m pytest tests
```

## Guidelines

- **Zero runtime dependencies** in `js/calculators.js`, `python/calculators.py`, and the `stark-quant` package in `src/stark_quant`.
- **Parity between JS and Python**: when adding or updating a formula, include matching tests in `js/test.js`, `python/test_calculators.py`, and `tests/`.
- **Edge cases**: guard against division by zero, negative inputs, and `NaN`/`Infinity`.
- **Small, focused PRs**: check issues labeled [`good first issue`](https://github.com/StaRKCrypto/crypto-quant-calculators/labels/good%20first%20issue) or [`help wanted`](https://github.com/StaRKCrypto/crypto-quant-calculators/labels/help%20wanted) for ready-to-pick tasks.
