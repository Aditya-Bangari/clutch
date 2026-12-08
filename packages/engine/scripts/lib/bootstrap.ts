/** Paired bootstrap: 95% interval for mean(lossA - lossB) per match. */
export function pairedBootstrap(diffs: number[], runs = 5000, seed = 7): { mean: number; lo: number; hi: number } {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const n = diffs.length;
  const means: number[] = [];
  for (let r = 0; r < runs; r++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += diffs[Math.floor(rand() * n)]!;
    means.push(s / n);
  }
  means.sort((x, y) => x - y);
  return { mean: diffs.reduce((s, d) => s + d, 0) / n, lo: means[Math.floor(runs * 0.025)]!, hi: means[Math.floor(runs * 0.975)]! };
}
