import { DEFAULT_ELO, EloModel, type EloConfig, type MatchFeatures, type Prediction, type RatedMatch, type Tier } from "./elo";

/**
 * Calibration layer on top of Elo: a 3-weight logistic regression over
 * signals Elo can't see (tier exposure, momentum). Weights (1, 0, 0) are
 * exactly plain Elo, so a fit can only add what the data supports.
 */

export interface Weights {
  elo: number;
  exposure: number;
  momentum: number;
}

export const PLAIN_ELO_WEIGHTS: Weights = { elo: 1, exposure: 0, momentum: 0 };

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const dot = (w: Weights, f: MatchFeatures) => w.elo * f.eloLogit + w.exposure * f.exposure + w.momentum * f.momentum;

/** Anything that can predict a series and learn from results. */
export interface Predictor {
  predict(teamAId: string, teamBId: string, at: string, tier?: Tier): Prediction;
  update(m: RatedMatch): void;
}

export class CalibratedElo implements Predictor {
  readonly elo: EloModel;

  constructor(
    readonly weights: Weights,
    config: EloConfig = DEFAULT_ELO,
  ) {
    this.elo = new EloModel(config);
  }

  predict(teamAId: string, teamBId: string, at: string, tier: Tier = "unranked"): Prediction {
    const base = this.elo.predict(teamAId, teamBId, at, tier);
    const pA = sigmoid(dot(this.weights, this.elo.features(teamAId, teamBId, at, tier)));
    return { ...base, pA, pB: 1 - pA };
  }

  update(m: RatedMatch): void {
    this.elo.update(m);
  }
}

export interface FeatureRow {
  f: MatchFeatures;
  /** 1 if team A won. */
  y: 0 | 1;
}

/**
 * Fit weights by Newton's method (log loss + small L2 pull toward plain Elo).
 * `use` limits which weights are free; the rest stay at plain-Elo values.
 */
export function fitWeights(
  rows: readonly FeatureRow[],
  use: (keyof Weights)[] = ["elo", "exposure", "momentum"],
  l2 = 1,
): Weights {
  const keys = use;
  const w: Weights = { ...PLAIN_ELO_WEIGHTS };
  for (let iter = 0; iter < 50; iter++) {
    const n = keys.length;
    const g = new Array<number>(n).fill(0);
    const H = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const { f, y } of rows) {
      const p = sigmoid(dot(w, f));
      const x = keys.map((k) => (k === "elo" ? f.eloLogit : f[k]));
      for (let i = 0; i < n; i++) {
        g[i]! += (p - y) * x[i]!;
        for (let j = 0; j < n; j++) H[i]![j]! += p * (1 - p) * x[i]! * x[j]!;
      }
    }
    // L2 toward plain Elo
    keys.forEach((k, i) => {
      g[i]! += l2 * (w[k] - PLAIN_ELO_WEIGHTS[k]);
      H[i]![i]! += l2;
    });
    const step = solve(H, g);
    keys.forEach((k, i) => (w[k] -= step[i]!));
    if (Math.max(...step.map(Math.abs)) < 1e-9) break;
  }
  return w;
}

/** Gaussian elimination for the small Newton system. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r;
    [M[c], M[p]] = [M[p]!, M[c]!];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = M[r]![c]! / M[c]![c]!;
      for (let j = c; j <= n; j++) M[r]![j]! -= k * M[c]![j]!;
    }
  }
  return M.map((row, i) => row[n]! / row[i]!);
}
