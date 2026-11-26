// A small deterministic PRNG (mulberry32) so the world, the traffic and the weather all rebuild
// identically from one integer seed. The same seed always gives the same coast and the same shot.

/** @param {number} seed any 32-bit integer */
export function createRandom(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** float in [lo, hi) */
    range: (lo, hi) => lo + (hi - lo) * next(),
    /** integer in [lo, hi] inclusive */
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    /** one of the given choices */
    pick: (arr) => arr[Math.floor(next() * arr.length)],
  };
}
