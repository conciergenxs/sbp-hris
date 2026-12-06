/**
 * Deterministic pseudo-random numbers, so the seed data is identical on
 * every load (same names, same salaries, same attendance) while still
 * looking organic. Each module creates its own stream from a fixed seed.
 */
export function createRng(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** Integer in [min, max] inclusive. */
    int(min: number, max: number) {
      return Math.floor(next() * (max - min + 1)) + min;
    },
    pick<T>(items: readonly T[]): T {
      return items[Math.floor(next() * items.length)]!;
    },
    /** Weighted pick: [[value, weight], ...]. */
    weighted<T>(entries: readonly (readonly [T, number])[]): T {
      const total = entries.reduce((sum, [, w]) => sum + w, 0);
      let r = next() * total;
      for (const [value, w] of entries) {
        r -= w;
        if (r <= 0) return value;
      }
      return entries[entries.length - 1]![0];
    },
    chance(p: number) {
      return next() < p;
    },
    /** Round to a step, e.g. salaries to the nearest 50,000. */
    step(min: number, max: number, stepBy: number) {
      return Math.round((min + next() * (max - min)) / stepBy) * stepBy;
    },
    digits(n: number) {
      let out = "";
      for (let i = 0; i < n; i++) out += Math.floor(next() * 10).toString();
      return out;
    },
    shuffle<T>(items: T[]): T[] {
      const a = [...items];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j]!, a[i]!];
      }
      return a;
    },
  };
}

export type Rng = ReturnType<typeof createRng>;
