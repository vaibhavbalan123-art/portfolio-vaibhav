/**
 * Deterministic seeded pseudo-random number generator (mulberry32).
 * The demo dataset must be reproducible: the same seed always yields the
 * same 10k+ orders so KPIs stay consistent between reloads/restarts.
 */

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rng {
  next: () => number;
  int: (min: number, max: number) => number;
  float: (min: number, max: number) => number;
  pick: <T>(arr: readonly T[]) => T;
  chance: (p: number) => boolean;
  weighted: <T>(items: readonly { value: T; weight: number }[]) => T;
  gaussian: (mean: number, stdev: number, min?: number, max?: number) => number;
}

export function createRng(seed: number): Rng {
  const next = mulberry32(seed);
  return {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    float: (min, max) => next() * (max - min) + min,
    pick: <T,>(arr: readonly T[]) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    weighted: <T,>(items: readonly { value: T; weight: number }[]) => {
      const total = items.reduce((s, it) => s + it.weight, 0);
      let roll = next() * total;
      for (const it of items) {
        roll -= it.weight;
        if (roll <= 0) return it.value;
      }
      return items[items.length - 1].value;
    },
    gaussian: (mean, stdev, min?, max?) => {
      // Box-Muller
      const u1 = Math.max(next(), 1e-9);
      const u2 = next();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      let v = mean + z * stdev;
      if (min !== undefined) v = Math.max(min, v);
      if (max !== undefined) v = Math.min(max, v);
      return v;
    },
  };
}
