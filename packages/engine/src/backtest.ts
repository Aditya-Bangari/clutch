import type { Predictor } from "./calibrated";
import { byTime, EloModel, type EloConfig, type RatedMatch, type Tier } from "./elo";

/**
 * Walk-forward backtest: for every match, predict BEFORE applying its result,
 * then score the prediction. No look-ahead, so the numbers are honest.
 */

export interface Scored {
  match: RatedMatch;
  pA: number;
  aWon: boolean;
  provisional: boolean;
}

export interface Metrics {
  n: number;
  /** Mean negative log-likelihood. Coin flip = 0.693; lower is better. */
  logLoss: number;
  /** Mean squared error of the probability. Coin flip = 0.25; lower is better. */
  brier: number;
  /** Share of matches where the favourite won. */
  accuracy: number;
}

export interface CalibrationBucket {
  /** e.g. "60–70%" — favourite's predicted probability */
  bucket: string;
  n: number;
  predicted: number;
  actual: number;
}

const EPS = 1e-6;

export function metrics(scored: readonly Scored[]): Metrics {
  if (scored.length === 0) return { n: 0, logLoss: NaN, brier: NaN, accuracy: NaN };
  let ll = 0;
  let br = 0;
  let hits = 0;
  for (const s of scored) {
    const p = Math.min(1 - EPS, Math.max(EPS, s.pA));
    const y = s.aWon ? 1 : 0;
    ll += -(y * Math.log(p) + (1 - y) * Math.log(1 - p));
    br += (p - y) ** 2;
    if ((p >= 0.5) === s.aWon) hits++;
  }
  const n = scored.length;
  return { n, logLoss: ll / n, brier: br / n, accuracy: hits / n };
}

/** Bucket by the favourite's probability (50–60%, …, 90–100%). */
export function calibration(scored: readonly Scored[]): CalibrationBucket[] {
  const buckets = [0.5, 0.6, 0.7, 0.8, 0.9].map((lo) => ({ lo, n: 0, pred: 0, won: 0 }));
  for (const s of scored) {
    const favA = s.pA >= 0.5;
    const pFav = favA ? s.pA : 1 - s.pA;
    const favWon = favA === s.aWon;
    const b = buckets[Math.min(4, Math.floor((pFav - 0.5) * 10))]!;
    b.n++;
    b.pred += pFav;
    if (favWon) b.won++;
  }
  return buckets
    .filter((b) => b.n > 0)
    .map((b) => ({
      bucket: `${Math.round(b.lo * 100)}–${Math.round(b.lo * 100) + 10}%`,
      n: b.n,
      predicted: b.pred / b.n,
      actual: b.won / b.n,
    }));
}

export interface WalkForwardResult<M extends Predictor = EloModel> {
  model: M;
  /** Predictions for matches inside the evaluation window. */
  scored: Scored[];
}

/**
 * Replays history. Matches before `evalFrom` only train the model; matches
 * from `evalFrom` (until `evalTo`) are predicted, scored, then trained on.
 */
export function walkForward(
  matches: readonly RatedMatch[],
  config: EloConfig,
  evalFrom: string,
  evalTo = "9999",
): WalkForwardResult {
  return walkForwardModel(matches, new EloModel(config), evalFrom, evalTo);
}

/** Same, for any predictor (e.g. CalibratedElo). */
export function walkForwardModel<M extends Predictor>(
  matches: readonly RatedMatch[],
  model: M,
  evalFrom: string,
  evalTo = "9999",
): WalkForwardResult<M> {
  const scored: Scored[] = [];
  // Compare instants, not strings: "…00.000Z" < "…00Z" as text.
  const fromMs = Date.parse(evalFrom);
  const toMs = evalTo === "9999" ? Infinity : Date.parse(evalTo);
  for (const m of byTime(matches)) {
    const t = Date.parse(m.startsAt);
    if (m.winnerId !== null && t >= fromMs && t < toMs) {
      const p = model.predict(m.teamAId, m.teamBId, m.startsAt, m.tier);
      scored.push({ match: m, pA: p.pA, aWon: m.winnerId === m.teamAId, provisional: p.provisional });
    }
    model.update(m);
  }
  return { model, scored };
}

export const BIG_EVENT: ReadonlySet<Tier> = new Set(["s", "a"]);

/** Every config in the grid, for tuning. */
export function grid(base: EloConfig, axes: { [K in keyof EloConfig]?: EloConfig[K][] }): EloConfig[] {
  let out: EloConfig[] = [base];
  for (const [key, values] of Object.entries(axes) as [keyof EloConfig, EloConfig[keyof EloConfig][]][]) {
    out = out.flatMap((c) => values.map((v) => ({ ...c, [key]: v })));
  }
  return out;
}
