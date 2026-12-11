import { describe, expect, it } from 'vitest';
import { IntervalSet, Recaman, firstRecords, naive, reference } from '../src/recaman.ts';

describe('naive', () => {
  it('matches the first terms of A005132', () => {
    expect(Array.from(naive(25))).toEqual([
      0, 1, 3, 6, 2, 7, 13, 20, 12, 21, 11, 22, 10, 23, 9, 24, 8, 25, 43, 62, 42, 63, 41, 18, 42, 17,
    ]);
  });
  it('first repeat is 42 = a(20) = a(24)', () => {
    const a = naive(30);
    const seen = new Map<number, number>();
    let rep: number[] = [];
    for (let n = 0; n <= 30 && !rep.length; n++) {
      if (seen.has(a[n])) rep = [a[n], seen.get(a[n])!, n];
      seen.set(a[n], n);
    }
    expect(rep).toEqual([42, 20, 24]);
  });
});

describe('IntervalSet', () => {
  it('agrees with a plain Set under random inserts', () => {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
    const S = new IntervalSet();
    const ref = new Set<number>();
    for (let i = 0; i < 20000; i++) {
      const a = Math.floor(rnd() * 5000);
      const b = a + Math.floor(rnd() * (rnd() < 0.9 ? 3 : 60));
      S.add(a, b);
      for (let x = a; x <= b; x++) ref.add(x);
    }
    for (let x = 0; x < 5200; x++) expect(S.has(x)).toBe(ref.has(x));
    let below = -1;
    for (let x = 0; x < 5200; x++) {
      expect(S.below(x)).toBe(below);
      if (ref.has(x)) below = x;
    }
    expect(S.countIn(100, 4000)).toBe([...ref].filter((x) => x >= 100 && x <= 4000).length);
    const gaps = [];
    for (let x = 0; x < 5000; x++) if (!ref.has(x)) gaps.push(x);
    expect(S.gapCount(5000)).toBe(gaps.length);
    expect(S.gaps(10)).toEqual(gaps.slice(0, 10));
  });
  it('stride3 counts members on a stride of 3, crossing small gaps', () => {
    const S = new IntervalSet();
    S.add(0, 10);
    S.add(12, 20); // 11 is a gap: 20,17,14 in, 11 out
    expect(S.stride3(20, 100)).toBe(3);
    S.add(11, 11);
    expect(S.stride3(20, 100)).toBe(100); // all the way below 0
    expect(S.stride3(25, 5)).toBe(0);
  });
});

describe('jump engine vs the textbook loop', () => {
  const N = 3_000_000;
  const T = 3000;
  const ref = reference(N, T);
  const R = new Recaman({ table: T, recordBound: 1e9, altCap: 1e9 });
  // stop at awkward places on the way, then go to N
  const stops = [1, 2, 3, 7, 18, 19, 23, 100, 101, 999, 12345, 99733, 99734, 99735, 400001, 1234567, N];
  const values: [number, number][] = [];
  for (const s of stops) {
    R.runTo(s);
    values.push([R.v, ref.a[s]]);
  }
  it('lands on the same a(n) at every stop', () => {
    for (const [x, y] of values) expect(x).toBe(y);
  });
  it('really jumps (most steps are skipped)', () => {
    expect(R.jumpedSteps / N).toBeGreaterThan(0.99);
    expect(R.jumps + R.singles).toBeLessThan(N / 100);
  });
  it('first occurrences, heights at first occurrence and multiplicities', () => {
    expect(Array.from(R.first)).toEqual(Array.from(ref.first));
    expect(Array.from(R.firstH)).toEqual(Array.from(ref.firstH));
    expect(Array.from(R.count)).toEqual(Array.from(ref.count));
  });
  it('height records, repeats, record highs', () => {
    expect(R.heights).toEqual(ref.heights);
    expect(R.repeats).toBe(ref.repeats);
    let mx = -1;
    const highs: number[] = [];
    for (let n = 0; n <= N; n++) if (ref.a[n] > mx) highs.push((mx = ref.a[n]));
    expect(R.recordHighs).toEqual(highs);
  });
  it('landings (wraparounds of a(n) mod n inside jumps)', () => {
    expect(ref.landings.length).toBeGreaterThan(15);
    expect(R.landings).toEqual(ref.landings);
  });
  it('same-sign records and alternating runs', () => {
    expect(R.addRecords).toEqual(ref.addRecords);
    expect(R.subRecords).toEqual(ref.subRecords);
    expect(R.altRuns).toEqual(ref.altRuns);
  });
  it('a single runTo(N) from scratch tracks the same things', () => {
    const S = new Recaman({ table: T, recordBound: 1e9, altCap: 1e9 });
    S.runTo(N);
    expect(S.v).toBe(ref.a[N]);
    expect(S.landings).toEqual(ref.landings);
    expect(S.addRecords).toEqual(ref.addRecords);
    expect(S.subRecords).toEqual(ref.subRecords);
    expect(S.altRuns).toEqual(ref.altRuns);
    expect(S.heights).toEqual(ref.heights);
    expect(Array.from(S.first)).toEqual(Array.from(ref.first));
    expect(Array.from(S.firstH)).toEqual(Array.from(ref.firstH));
  });
  it('records of first appearance start 0, 1, 2, 4, 19, 61, 879', () => {
    expect(firstRecords(R.first).map((r) => r.value)).toEqual([0, 1, 2, 4, 19, 61, 879]);
  });
});
