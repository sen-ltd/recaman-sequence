// Recamán's sequence (OEIS A005132):
//   a(0) = 0,  a(n) = a(n-1) - n  if that is >= 0 and not already in the sequence,
//              a(n) = a(n-1) + n  otherwise.
//
// Two engines:
//  * `naive(N)` — the textbook loop over a bitset, one step at a time.
//  * `Recaman` — the visited set kept as sorted disjoint intervals, and every
//    "zigzag run" skipped in one go. Whenever the current value v is below the
//    next step m = n+1, the subtraction is impossible, so the sequence goes up
//    to H = v + n + 1, then comes back down to v - 1, up to H + 1, down to v - 2 ...
//    The lows walk down one by one until they hit the nearest visited number g
//    below v, the highs walk up one by one. That is 2·(v - 1 - g) steps decided by
//    one predecessor lookup, so the cost is per run, not per term.
//
// All values stay exact in doubles while they are below 2^53 (≈ 9.007·10^15).

/**
 * Sorted disjoint closed intervals [s, e] of non-negative integers, stored in
 * blocks of at most CAP intervals (a two-level sorted array), so that a lookup
 * is two binary searches and an insert or delete moves at most CAP entries.
 */
const CAP = 512;
interface Block {
  s: Float64Array;
  e: Float64Array;
  n: number;
}
const newBlock = (): Block => ({ s: new Float64Array(CAP), e: new Float64Array(CAP), n: 0 });

export class IntervalSet {
  blocks: Block[] = [newBlock()];
  /** s[0] of every block (blocks are never empty except a lone first block) */
  mins: number[] = [0];
  size = 0;

  /** [block, pos] of the last interval with s <= v, or [-1, -1] */
  locate(v: number): [number, number] {
    const mins = this.mins;
    if (this.size === 0 || mins[0] > v) return [-1, -1];
    let lo = 0;
    let hi = mins.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >>> 1;
      if (mins[mid] <= v) lo = mid;
      else hi = mid - 1;
    }
    const s = this.blocks[lo].s;
    let a = 0;
    let b = this.blocks[lo].n - 1;
    while (a < b) {
      const mid = (a + b + 1) >>> 1;
      if (s[mid] <= v) a = mid;
      else b = mid - 1;
    }
    return [lo, a];
  }
  has(v: number): boolean {
    const [bi, pi] = this.locate(v);
    return bi >= 0 && this.blocks[bi].e[pi] >= v;
  }
  /** largest member < v, or -1 if none */
  below(v: number): number {
    const [bi, pi] = this.locate(v - 1);
    if (bi < 0) return -1;
    return Math.min(this.blocks[bi].e[pi], v - 1);
  }
  /** how many members lie in [a, b] */
  countIn(a: number, b: number): number {
    if (b < a || this.size === 0) return 0;
    let [bi, pi] = this.locate(a);
    if (bi < 0) [bi, pi] = [0, 0];
    let c = 0;
    for (; bi < this.blocks.length; bi++, pi = 0) {
      const B = this.blocks[bi];
      for (; pi < B.n; pi++) {
        if (B.s[pi] > b) return c;
        const lo = Math.max(a, B.s[pi]);
        const hi = Math.min(b, B.e[pi]);
        if (hi >= lo) c += hi - lo + 1;
      }
    }
    return c;
  }
  /** number of consecutive j = 0, 1, ... (capped at `limit`) with c - 3j negative or a member */
  stride3(c: number, limit: number): number {
    let j = 0;
    while (j < limit) {
      if (c < 0) return limit;
      const [bi, pi] = this.locate(c);
      if (bi < 0) return j;
      const B = this.blocks[bi];
      if (B.e[pi] < c) return j;
      const t = Math.floor((c - B.s[pi]) / 3) + 1;
      j += t;
      c -= 3 * t;
    }
    return limit;
  }
  /** add [a, b] (a <= b), merging with overlapping or adjacent intervals */
  add(a: number, b: number): void {
    let [bi, pi] = this.locate(a - 1);
    if (bi < 0) {
      bi = 0;
      pi = 0;
    } else if (this.blocks[bi].e[pi] < a - 1) pi++;
    let lo = a;
    let hi = b;
    // remove everything from (bi, pi) on that starts at or before b + 1
    const first = this.blocks[bi];
    let k = pi;
    while (k < first.n && first.s[k] <= b + 1) {
      if (first.s[k] < lo) lo = first.s[k];
      if (first.e[k] > hi) hi = first.e[k];
      k++;
    }
    let spill = k === first.n;
    if (k > pi) {
      first.s.copyWithin(pi, k, first.n);
      first.e.copyWithin(pi, k, first.n);
      first.n -= k - pi;
      this.size -= k - pi;
    }
    let bj = bi + 1;
    while (spill && bj < this.blocks.length) {
      const B = this.blocks[bj];
      let t = 0;
      while (t < B.n && B.s[t] <= b + 1) {
        if (B.e[t] > hi) hi = B.e[t];
        t++;
      }
      spill = t === B.n;
      if (t > 0) {
        B.s.copyWithin(0, t, B.n);
        B.e.copyWithin(0, t, B.n);
        B.n -= t;
        this.size -= t;
      }
      if (B.n === 0) {
        this.blocks.splice(bj, 1);
        this.mins.splice(bj, 1);
      } else {
        this.mins[bj] = B.s[0];
        bj++;
      }
      if (!spill) break;
    }
    // insert [lo, hi] at (bi, pi)
    let B = first;
    if (B.n === CAP) {
      const R = newBlock();
      const half = CAP >> 1;
      R.s.set(B.s.subarray(half));
      R.e.set(B.e.subarray(half));
      R.n = CAP - half;
      B.n = half;
      this.blocks.splice(bi + 1, 0, R);
      this.mins.splice(bi + 1, 0, R.s[0]);
      if (pi > half) {
        bi++;
        pi -= half;
        B = R;
      }
    }
    B.s.copyWithin(pi + 1, pi, B.n);
    B.e.copyWithin(pi + 1, pi, B.n);
    B.s[pi] = lo;
    B.e[pi] = hi;
    B.n++;
    this.size++;
    this.mins[bi] = B.s[0];
  }
  /** smallest non-member */
  mex(): number {
    const B = this.blocks[0];
    return this.size && B.s[0] === 0 ? B.e[0] + 1 : 0;
  }
  /** the first `k` non-members (gaps) below `limit` */
  gaps(k: number, limit = Infinity): number[] {
    const out: number[] = [];
    let next = 0;
    for (const B of this.blocks) {
      for (let i = 0; i < B.n; i++) {
        for (let x = next; x < B.s[i] && x < limit; x++) {
          out.push(x);
          if (out.length >= k) return out;
        }
        next = B.e[i] + 1;
        if (next >= limit) return out;
      }
    }
    return out;
  }
  /** number of non-members in [0, limit) */
  gapCount(limit: number): number {
    let next = 0;
    let c = 0;
    for (const B of this.blocks) {
      for (let i = 0; i < B.n; i++) {
        if (B.s[i] >= limit) return c + (limit - next);
        c += B.s[i] - next;
        next = B.e[i] + 1;
        if (next >= limit) return c;
      }
    }
    return c + Math.max(0, limit - next);
  }
}

export interface HeightRecord {
  height: number;
  value: number;
  index: number;
}

export interface RecamanOptions {
  /** keep first-occurrence index and multiplicity for values 0..table */
  table?: number;
  /** keep every record-high value up to this bound (A064291) */
  recordBound?: number;
  /** keep this many alternating-run lengths (A119632) */
  altCap?: number;
}

export class Recaman {
  /** current index n and value a(n) */
  n = 0;
  v = 0;
  /** height = (#additions) − (#subtractions) so far, A064289 */
  h = 0;
  readonly visited = new IntervalSet();
  /** jumps taken / single steps taken */
  jumps = 0;
  singles = 0;
  /** steps covered by jumps */
  jumpedSteps = 0;
  /** steps where a(n) repeated an earlier value */
  repeats = 0;
  maxV = 0;
  maxH = 0;
  readonly heights: HeightRecord[] = [{ height: 0, value: 0, index: 0 }];
  readonly table: number;
  /** first index at which v appears (−1 = not yet), v <= table — A057167 */
  readonly first: Float64Array;
  /** times v has appeared so far, v <= table — A064284 */
  readonly count: Uint32Array;
  readonly recordBound: number;
  /** record highs up to recordBound — A064291 */
  readonly recordHighs: number[] = [0];
  /** height at first appearance, v <= table — A064288 */
  readonly firstH: Int16Array;
  /**
   * Landings (A393814 / A393815): the minimum term between consecutive
   * "wraparounds", the steps k where a(k) mod k increases.
   */
  readonly landings: { index: number; value: number }[] = [];
  private segMin = Infinity;
  private segIdx = -1;
  private prevR = Infinity;
  /** records for the most additions / subtractions in a row (A390717 / A392407) */
  readonly addRecords: { index: number; length: number }[] = [];
  readonly subRecords: { index: number; length: number }[] = [];
  private lastSign = 0;
  private sameLen = 0;
  /** lengths of maximal alternating runs of signs (A119632), the first `altCap` of them */
  readonly altRuns: number[] = [];
  altCount = 0;
  private altLen = 0;
  readonly altCap: number;
  /** longest run skipped in one jump, and where */
  longest = { steps: 0, index: 0, low: 0 };

  constructor(opts: RecamanOptions = {}) {
    this.table = opts.table ?? 0;
    this.recordBound = opts.recordBound ?? 0;
    this.first = new Float64Array(this.table + 1).fill(-1);
    this.count = new Uint32Array(this.table + 1);
    this.firstH = new Int16Array(this.table + 1);
    this.altCap = opts.altCap ?? 0;
    this.visited.add(0, 0);
    if (this.table >= 0) {
      this.first[0] = 0;
      this.count[0] = 1;
    }
  }

  /** smallest non-negative integer not yet in the sequence */
  smallestMissing(): number {
    return this.visited.mex();
  }

  private seen(u: number, idx: number, h: number): void {
    if (u <= this.table) {
      if (this.first[u] < 0) {
        this.first[u] = idx;
        this.firstH[u] = h;
      }
      this.count[u]++;
    }
  }

  private highs(a: number, b: number): void {
    if (b > this.maxV) {
      if (this.maxV < this.recordBound) {
        const hi = Math.min(b, this.recordBound);
        for (let x = Math.max(a, this.maxV + 1); x <= hi; x++) this.recordHighs.push(x);
      }
      this.maxV = b;
    }
  }

  private closeSeg(): void {
    if (this.segIdx >= 0) this.landings.push({ index: this.segIdx, value: this.segMin });
    this.segMin = Infinity;
    this.segIdx = -1;
  }

  private closeAlt(): void {
    if (this.altLen > 0) {
      if (this.altRuns.length < this.altCap) this.altRuns.push(this.altLen);
      this.altCount++;
    }
    this.altLen = 1;
  }

  /** bookkeeping for one step of sign s (+1 / -1) landing on index t */
  private signStep(s: number, t: number): void {
    if (s === this.lastSign) {
      this.sameLen++;
      this.closeAlt();
    } else {
      this.sameLen = 1;
      this.altLen++;
    }
    this.lastSign = s;
    const rec = s > 0 ? this.addRecords : this.subRecords;
    if (rec.length === 0 || this.sameLen > rec[rec.length - 1].length) rec.push({ index: t, length: this.sameLen });
  }

  /** one step of the definition */
  step(): void {
    const m = this.n + 1;
    const c = this.v - m;
    if (c >= 0 && !this.visited.has(c)) {
      this.v = c;
      this.h--;
      this.visited.add(c, c);
      this.signStep(-1, m);
    } else {
      this.v += m;
      this.h++;
      if (this.visited.has(this.v)) this.repeats++;
      else this.visited.add(this.v, this.v);
      if (this.h > this.maxH) {
        this.maxH = this.h;
        this.heights.push({ height: this.h, value: this.v, index: m });
      }
      this.highs(this.v, this.v);
      this.signStep(1, m);
    }
    this.n = m;
    this.seen(this.v, m, this.h);
    const r = this.v % m;
    if (r > this.prevR) {
      this.closeSeg();
      this.segMin = this.v;
      this.segIdx = m;
    } else if (this.v < this.segMin) {
      this.segMin = this.v;
      this.segIdx = m;
    }
    this.prevR = r;
    this.singles++;
  }

  /**
   * Landing bookkeeping for a jump from low L at index n over 2K steps.
   * At step t = n + s the term is x(s) = L - floor(s/2) (lows, s even) or
   * x(s) + t (highs, s odd), so a(t) mod t = x(s) mod t for both. With
   * q(t) = floor(x(s) / t) non-increasing, a wraparound happens exactly where
   * q drops (the residue then jumps up by about t). Inside each piece between
   * wraparounds the minimum is the last low.
   */
  private landJump(n: number, L: number, K: number): void {
    const T = 2 * K;
    const wraps: number[] = [];
    const q = Math.floor(L / n);
    for (let c = q; c >= 1; c--) {
      // first s in [1, T] with c·(n+s) + floor(s/2) > L
      if (c * (n + T) + Math.floor(T / 2) <= L) break;
      let s = Math.max(1, Math.floor((L - c * n) / (c + 0.5)) - 2);
      while (c * (n + s) + Math.floor(s / 2) <= L) s++;
      while (s > 1 && c * (n + s - 1) + Math.floor((s - 1) / 2) > L) s--;
      if (wraps.length === 0 || wraps[wraps.length - 1] !== s) wraps.push(s);
    }
    let s1 = 1;
    for (let w = 0; w <= wraps.length; w++) {
      const s2 = w < wraps.length ? wraps[w] - 1 : T;
      if (s2 >= s1) {
        const se = s2 - (s2 % 2);
        let val: number;
        let idx: number;
        if (se >= s1) {
          val = L - se / 2;
          idx = n + se;
        } else {
          val = L - (s1 - 1) / 2 + n + s1;
          idx = n + s1;
        }
        if (val < this.segMin) {
          this.segMin = val;
          this.segIdx = idx;
        }
      }
      if (w < wraps.length) {
        this.closeSeg();
        s1 = wraps[w];
      }
    }
    this.prevR = (L - K) % (n + T);
  }

  /** advance to index N (exactly), jumping over zigzag runs */
  runTo(N: number): void {
    const vs = this.visited;
    while (this.n < N) {
      if (this.maxV + 2 * N >= Number.MAX_SAFE_INTEGER) throw new RangeError(`values would pass 2^53 before n = ${N}`);
      const n = this.n;
      const L = this.v;
      if (N - n >= 2) {
        const g = vs.below(L);
        let K = Math.min(L - 1 - g, Math.floor((N - n) / 2));
        // the subtraction from each low L-j (at step n+2j+1) must fail:
        // candidates C - 3j with C = L - n - 1 must be negative or visited
        if (K > 0) K = Math.min(K, vs.stride3(L - n - 1, K));
        if (K > 0) {
          const H = L + n + 1;
          // highs H .. H+K-1 at steps n+1, n+3, ...; lows L-1 .. L-K at n+2, n+4, ...
          const hh = this.h + 1;
          if (hh > this.maxH) {
            this.maxH = hh;
            this.heights.push({ height: hh, value: H, index: n + 1 });
          }
          const rep = vs.countIn(H, H + K - 1);
          this.repeats += rep;
          vs.add(L - K, L - 1);
          vs.add(H, H + K - 1);
          this.highs(H, H + K - 1);
          const h0 = this.h;
          if (L - K <= this.table) {
            for (let u = L - K, top = Math.min(L - 1, this.table); u <= top; u++) this.seen(u, n + 2 * (L - u), h0);
          }
          if (H <= this.table) {
            for (let u = H, top = Math.min(H + K - 1, this.table); u <= top; u++) this.seen(u, n + 1 + 2 * (u - H), h0 + 1);
          }
          this.landJump(n, L, K);
          // signs: + - + - ... - ; the first + may extend a run of additions
          this.signStep(1, n + 1);
          if (this.subRecords.length === 0) this.subRecords.push({ index: n + 2, length: 1 });
          this.altLen += 2 * K - 1;
          this.lastSign = -1;
          this.sameLen = 1;
          this.n = n + 2 * K;
          this.v = L - K;
          this.jumps++;
          this.jumpedSteps += 2 * K;
          if (2 * K > this.longest.steps) this.longest = { steps: 2 * K, index: n + 1, low: L };
          continue;
        }
      }
      this.step();
    }
  }
}

/** a(0..N) by the textbook loop (bitset, grows as needed). */
export function naive(N: number): Float64Array {
  const a = new Float64Array(N + 1);
  let bits = new Uint8Array(1024);
  let v = 0;
  bits[0] = 1;
  for (let n = 1; n <= N; n++) {
    const c = v - n;
    if (c >= 0 && bits[c] === 0) v = c;
    else v += n;
    if (v >= bits.length) {
      const nb = new Uint8Array(Math.max(bits.length * 2, v + 1));
      nb.set(bits);
      bits = nb;
    }
    bits[v] = 1;
    a[n] = v;
  }
  return a;
}

/** Records of the first-occurrence table: values whose first appearance comes later than every smaller value's (A064228 / A064227). Stops at the first value never seen. */
export function firstRecords(first: Float64Array): { value: number; index: number }[] {
  const out: { value: number; index: number }[] = [];
  let best = -1;
  for (let u = 0; u < first.length; u++) {
    const f = first[u];
    if (f < 0) break;
    if (f > best) {
      best = f;
      out.push({ value: u, index: f });
    }
  }
  return out;
}

/** Everything the engine tracks, recomputed step by step from `naive` (for tests). */
export function reference(N: number, table: number) {
  const a = naive(N);
  const first = new Float64Array(table + 1).fill(-1);
  const firstH = new Int16Array(table + 1);
  const count = new Uint32Array(table + 1);
  const heights: HeightRecord[] = [{ height: 0, value: 0, index: 0 }];
  const landings: { index: number; value: number }[] = [];
  const addRecords: { index: number; length: number }[] = [];
  const subRecords: { index: number; length: number }[] = [];
  const altRuns: number[] = [];
  const seen = new Set<number>();
  let repeats = 0;
  let h = 0;
  let segMin = Infinity;
  let segIdx = -1;
  let prevR = Infinity;
  let last = 0;
  let same = 0;
  let alt = 0;
  first[0] = 0;
  count[0] = 1;
  seen.add(0);
  for (let n = 1; n <= N; n++) {
    const s = a[n] > a[n - 1] ? 1 : -1;
    h += s;
    if (s > 0 && h > heights[heights.length - 1].height) heights.push({ height: h, value: a[n], index: n });
    if (seen.has(a[n])) repeats++;
    seen.add(a[n]);
    if (a[n] <= table) {
      if (first[a[n]] < 0) {
        first[a[n]] = n;
        firstH[a[n]] = h;
      }
      count[a[n]]++;
    }
    const r = a[n] % n;
    if (r > prevR) {
      if (segIdx >= 0) landings.push({ index: segIdx, value: segMin });
      segMin = a[n];
      segIdx = n;
    } else if (a[n] < segMin) {
      segMin = a[n];
      segIdx = n;
    }
    prevR = r;
    if (s === last) {
      same++;
      altRuns.push(alt);
      alt = 1;
    } else {
      same = 1;
      alt++;
    }
    last = s;
    const rec = s > 0 ? addRecords : subRecords;
    if (rec.length === 0 || same > rec[rec.length - 1].length) rec.push({ index: n, length: same });
  }
  return { a, first, firstH, count, heights, landings, addRecords, subRecords, altRuns, repeats };
}
