# Win probability — backtest (2026-12-08)

**Source: PandaScore.** 15,009 finished CS2 series (Bo1/Bo3/Bo5), 1,186 teams, 2025-12-13 → 2026-12-08.

Reproduce:

```bash
pnpm --filter @clutch/agent fetch:history 12   # ~150 requests, writes .cache/ (git-ignored)
pnpm --filter @clutch/engine backtest          # ~2 seconds
```

## Method

- **Model:** Elo over **series** results (what a Pick'Em asks), in `packages/engine`. It's pure TypeScript with no I/O. Code computes every probability; the LLM only explains them.
- **Walk-forward, no look-ahead:** each match is predicted *before* its result is applied.
- **Time split:**
  - Months 1–4: warmup only.
  - Months 4–9: tuning (pick the config with the best log loss).
  - Months 9–12: held-out test, never seen by the tuning step.
- **Grid:** 108 configs covering K, margin weight (does a 2-0 count more than a 2-1?), inactivity regression, and tier-based starting ratings.

## Chosen config

`k=32, marginWeight=0.5, regressPerMonth=0, tierStart={s:+400, a:+250, b:+120, c:0, d:-80, unranked:-150}`

## Results (held-out test window, 4,096 series)

| | Log loss ↓ | Brier ↓ | Favourite won |
|---|---|---|---|
| Coin flip | 0.6931 | 0.2500 | — |
| Untuned first guess | 0.6516 | 0.2301 | 61.7% |
| **Tuned, all matches** | **0.6406** | **0.2252** | **62.8%** |
| Tuned, S/A-tier events only (n=268) | 0.6590 | 0.2321 | 61.9% |
| Tuned, both teams established (≥5 series) | 0.6428 | 0.2260 | 63.0% |

### Calibration (when we say X%, the favourite wins about X% of the time)

| Favourite's predicted win % | n | Predicted | Actual |
|---|---|---|---|
| 50–60% | 1,797 | 54.8% | 54.9% |
| 60–70% | 1,278 | 64.6% | 63.6% |
| 70–80% | 722 | 74.2% | 72.3% |
| 80–90% | 272 | 84.0% | 82.4% |
| 90–100% | 27 | 92.1% | 100.0% |

Overall it's well calibrated: a "65%" means about 65%.

## What we learned

1. **The tier-aware start matters most.** CS2 has separate pools (tier-1 vs regional cups) that rarely meet. Starting a team by the tier it's first seen at beats a flat 1500.
2. **Margin helps.** A 2-0 is a stronger signal than a 2-1.
3. **Inactivity regression didn't help** over 12 months, so it's off (but kept in the model).
4. **A wider grid overfit.** Pushing K to 48, margin to 1.0 and even stronger tier starts won the tuning window (0.6420 vs 0.6430). It *lost* on the held-out test (0.6427 vs 0.6406) and clearly lost on S/A-tier (0.680 vs 0.659). We kept the simpler config. That's why the test window is held out.
5. **Face validity:** the top active teams are FURIA, Vitality, MOUZ, Spirit, NAVI, G2, TheMongolz and Falcons. Some regional grinders (e.g. Nemiga, FUT) rate high from dominating lower tiers. That's the known pool-inflation limit of plain Elo.

## Honest limits (say these out loud)

- **Big events are the hardest case.** S/A-tier log loss is 0.659 on only 268 series, and the 80–90% bucket was overconfident (n=18). Top teams are close in strength. Clutch must show uncertainty there, not hype.
- **Series outcome only.** No maps, rosters, stand-ins or patch changes. The free plan has no map or player stats.
- **Pool inflation.** Teams that farm weaker regional circuits can look stronger than they are.

Next ideas, each judged only by whether it beats the held-out test:
- Map-pool features (needs a paid plan)
- Roster-change resets
- Recency weighting
- Shrinking predictions toward 50% for cross-pool matchups

---

# Engine fix experiments (2026-12-08)

**Goal:** fix the two failure modes from the Stage 3 replay: regional-pool inflation (Nemiga) and slow reaction to tier-1 form (G2).

**Protocol, fixed before any results:**
- Fit and select on the tune window, by S/A-tier log loss.
- Accept only if the held-out test improves on S/A *and* is not worse overall.
- The Stage 3 replay is a sanity check only.
- 95% paired-bootstrap intervals tell real gains from noise.

Scripts: `pnpm --filter @clutch/engine tier-k`, `calibrate`, `shadow` (`CLUTCH_HISTORY=cs2-history-24m.json` for 24 months).

| Idea | Result | Verdict |
|---|---|---|
| Tier-weighted K (damp low tiers, boost S/A) | The best configs all chose flat weights | ❌ Rejected |
| Momentum (30-day rating change) | Weight comes out ≈0 or negative: Elo already *over*-reacts to recent results | ❌ Rejected: "react faster to form" was the wrong fix |
| Tier exposure (share of last 20 series at S/A) | Weight consistently positive (0.2–0.6) in every fit, on both 12 and 24 months: pool inflation is real | ⏸ Shadow model |

**Tier exposure on 24 months** (29,111 series; held-out test: 7,167 series, 475 at S/A):

| | Test S/A log loss | Test overall | Stage 3 replay |
|---|---|---|---|
| Plain Elo | 0.6558 | 0.6385 | 4/10, series log loss 0.668 |
| + exposure (elo 0.75, exposure 0.49) | **0.6533** | 0.6390 | **5/10**, series log loss **0.641** |

It **fails the protocol by a hair**: better on S/A, 0.0005 worse overall, and both differences are inside the noise interval. On the Major main stage it fixes exactly the Nemiga case.

**Decision:** the default stays plain Elo. The exposure model runs as a **shadow**: both models predict every big match going forward, and we promote the shadow only if it keeps winning on S/A matches it has never seen. The first shadow test is the PGL playoffs (see MAJOR-SINGAPORE-2026.md).

**Side finding (post-hoc, not adopted):** plain temperature scaling (elo weight ≈0.95, i.e. slightly less confident) was a small but statistically clear gain on test. It wasn't the pre-registered pick, so we'll check it on forward data before adopting it.

**Real bottleneck: big-event data.** Doubling history improved everything. Default fetch should move to 24 months.
