// Seeded random source: every roll in a battle comes from one stream, so a
// staged screenshot and a replayed fight agree frame for frame.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const next = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  return {
    next,
    int(n) { return Math.floor(next() * n); },
    chance(pct) { return next() * 100 < pct; },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    state() { return s; },
  };
}

export function shuffleWith(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
