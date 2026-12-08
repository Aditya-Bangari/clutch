# Live test: PGL Major Singapore 2026 (Source: PandaScore)

Reproduce: `pnpm --filter @clutch/agent fetch:history 12 && pnpm --filter @clutch/engine major`

## Part 1: Stage 3 (main stage) replay — graded

Trained only on the 14,724 series before Stage 3 started (2026-12-02 04:05 UTC). Then 20,000 Swiss simulations, and Valve-format picks (2× 3-0, 2× 0-3, 6× advance).

| Pick | Teams | Result |
|---|---|---|
| 3-0 | MOUZ ❌ (2-3), FURIA ✅ (3-0) | 1/2 |
| 0-3 | Legacy ❌ (2-3), G2 ❌ (3-1) | 0/2 |
| Advance | Vitality ✅, Spirit ✅, NAVI ✅, Nemiga ❌ (1-3), Falcons ❌ (1-3), FUT ❌ (went 3-0) | 3/6 |

**4/10. Short of the 5/10 needed.** The model itself expected 4.0/10: Swiss Pick'Em is high-variance even with good probabilities.

Series by series (33 Stage 3 series, predicted one at a time): the favourite won 61%, log loss 0.669 vs coin 0.693. That's better than a coin, but worse than the 0.641 overall backtest. It's consistent with the documented weak spot: tier-1 events.

What went wrong:
- **Pool inflation:** Nemiga was rated as a top-6 team from dominating regional circuits and went 1-3. This is the known limit in BACKTEST.md.
- **Underrated G2:** G2 was picked to go 0-3 and went 3-1 (beating Vitality).
- **FUT:** the model had them at 45% to advance; they went 3-0.

## Part 2: Playoffs — LIVE picks, locked before QF1 (2026-12-10 09:00 UTC)

Trained on all 15,009 series up to 2026-12-08. 50,000 bracket simulations; the final is Bo5.
Assumed bracket: the QF1 and QF2 winners meet in SF1, and the QF3 and QF4 winners meet in SF2.

| Quarterfinal (Bo3) | Clutch pick | Confidence |
|---|---|---|
| FURIA vs Spirit | **FURIA** | 63% |
| THE ONE vs Vitality | **Vitality** | 63% |
| G2 vs NIP | **NIP** | 53% (coin flip) |
| FUT Esports vs NAVI | **FUT Esports** | 54% (coin flip) |

**Semis:** FURIA over Vitality; FUT over NIP. **Final: FURIA**

| Team | Semis | Final | Champion |
|---|---|---|---|
| FURIA | 63% | 39% | 29% |
| Vitality | 64% | 30% | 20% |
| FUT Esports | 55% | 35% | 14% |
| Spirit | 37% | 18% | 11% |
| NAVI | 45% | 27% | 10% |
| THE ONE | 37% | 13% | 6% |
| NIP | 53% | 21% | 5% |
| G2 | 47% | 17% | 4% |

Note: G2 beat Vitality in Stage 3, yet the model still has them last (pool-inflation and recency limits).

## Results (fill in as played)

| Match | Pick | Winner | ✅/❌ |
|---|---|---|---|
| QF3 G2 vs NIP | NIP | | |
| QF4 FUT vs NAVI | FUT | | |
| QF2 THE ONE vs Vitality | Vitality | | |
| QF1 FURIA vs Spirit | FURIA | | |
| SF1 | FURIA | | |
| SF2 | FUT | | |
| Final | FURIA | | |

## Beat the AI: founder vs Clutch (locked 2026-12-08, in-game Pick'Em)

The in-game bracket confirms the semifinal pairing: the G2/NIP and FUT/NAVI winners meet in one semi, and the Vitality/ONE and FURIA/Spirit winners in the other.

| Match | Founder | Clutch | Winner |
|---|---|---|---|
| G2 vs NIP | NIP | NIP | |
| FUT vs NAVI | **NAVI** | **FUT** | |
| THE ONE vs Vitality | Vitality | Vitality | |
| FURIA vs Spirit | FURIA | FURIA | |
| Semi (G2/NIP/FUT/NAVI) | **NAVI** | **FUT** | |
| Semi (VIT/ONE/FURIA/TS) | FURIA | FURIA | |
| Grand final | FURIA | FURIA | |

The brackets are identical except for the FUT/NAVI side.

Odds under the model of hitting each coin goal:
- ≥2 correct quarterfinals: founder 78%, Clutch 80%.
- ≥1 correct semifinal: founder 56%, Clutch 60%.
- Grand final (FURIA): 29% for both.

## Shadow model (recorded 2026-12-08, before QF1, not part of the locked picks)

This is a forward test of the tier-exposure model (see BACKTEST.md, "Engine fix experiments"), trained on 24 months of history.

| Quarterfinal | Plain Elo (24m) | Shadow: + exposure |
|---|---|---|
| FURIA vs Spirit | FURIA 63% | FURIA 59% |
| THE ONE vs Vitality | Vitality 72% | Vitality 67% |
| G2 vs NIP | NIP 51% | **G2 53%** ← flips |
| FUT vs NAVI | FUT 55% | FUT 55% |

Champion: plain FURIA 29% / Vitality 24%; shadow FURIA 25% / Vitality 21%.
After the playoffs, compare log loss on these 7 series. That's too few to decide anything on its own, but it's the start of the forward record.
