import { Recaman } from './recaman.ts';

const TABLE = 1_000_000;
let R: Recaman | null = null;

self.onmessage = (e: MessageEvent) => {
  const msg = e.data as { kind: 'run'; N: number } | { kind: 'look'; k: number };
  if (msg.kind === 'run') {
    R = new Recaman({ table: TABLE });
    const t0 = performance.now();
    let last = t0;
    while (R.n < msg.N) {
      R.runTo(Math.min(msg.N, Math.max(1000, R.n * 1.5)));
      const now = performance.now();
      if (now - last > 150) {
        last = now;
        self.postMessage({ kind: 'progress', n: R.n, ms: now - t0 });
      }
    }
    const ms = performance.now() - t0;
    self.postMessage({
      kind: 'run',
      N: R.n,
      a: R.v,
      ms,
      jumps: R.jumps,
      singles: R.singles,
      intervals: R.visited.size,
      smallestMissing: R.smallestMissing(),
      missingBelow: R.visited.gapCount(TABLE + 1),
      repeats: R.repeats,
      maxV: R.maxV,
      maxH: R.maxH,
      h: R.h,
      landings: R.landings.length,
      longest: R.longest,
    });
  } else if (R) {
    const k = msg.k;
    self.postMessage({ kind: 'look', k, N: R.n, first: R.first[k], height: R.firstH[k], count: R.count[k] });
  }
};
