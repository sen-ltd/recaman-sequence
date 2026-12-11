// Run Recamán's sequence to N (default 8·10^14, about the largest n whose
// values all stay below 2^53) with the interval engine and
// record checkpoints, first occurrences of 0..TABLE, height records and the
// longest skipped runs. Usage: node tools/census.mts [N] [TABLE]
import { mkdirSync, writeFileSync } from 'node:fs';
import { Recaman, firstRecords } from '../src/recaman.ts';

const root = new URL('..', import.meta.url).pathname;
const N = Number(process.argv[2] ?? 8e14);
const TABLE = Number(process.argv[3] ?? 1e6);
mkdirSync(`${root}runs/.cache`, { recursive: true });

const marks: number[] = [];
for (let p = 10; p <= N; p *= 10) for (const m of [1, 2, 5]) if (m * p <= N) marks.push(m * p);
if (marks[marks.length - 1] !== N) marks.push(N);

const R = new Recaman({ table: TABLE, recordBound: 1e8, altCap: 100000 });
const t0 = performance.now();
const checkpoints: Record<string, number>[] = [];
let ok = true;
for (const x of marks) {
  try {
    R.runTo(x);
  } catch (e) {
    console.log(String(e));
    ok = false;
  }
  if (!ok) break;
  const c = {
    n: x,
    a: R.v,
    smallestMissing: R.smallestMissing(),
    missingBelow1e6: R.visited.gapCount(1e6),
    intervals: R.visited.size,
    jumps: R.jumps,
    singles: R.singles,
    repeats: R.repeats,
    maxValue: R.maxV,
    maxHeight: R.maxH,
    height: R.h,
    seconds: Math.round((performance.now() - t0) / 10) / 100,
  };
  checkpoints.push(c);
  console.log(JSON.stringify(c));
}
const first = R.first;
const records = firstRecords(first);
const missing: number[] = [];
for (let u = 0; u <= TABLE; u++) if (first[u] < 0) missing.push(u);
const repeated: number[] = [];
for (let u = 0; u <= TABLE; u++) if (R.count[u] > 1) repeated.push(u);
writeFileSync(`${root}runs/.cache/first-${TABLE}.bin`, Buffer.from(first.buffer));
writeFileSync(`${root}runs/.cache/count-${TABLE}.bin`, Buffer.from(R.count.buffer));
writeFileSync(`${root}runs/.cache/firstH-${TABLE}.bin`, Buffer.from(R.firstH.buffer));
writeFileSync(`${root}runs/.cache/altRuns.json`, JSON.stringify(R.altRuns));
const out = {
  N: R.n,
  reachedTarget: ok,
  table: TABLE,
  seconds: Math.round((performance.now() - t0) / 10) / 100,
  checkpoints,
  records,
  missingCount: missing.length,
  missingFirst: missing.slice(0, 200),
  repeatedCount: repeated.length,
  heights: R.heights,
  landings: R.landings,
  addRecords: R.addRecords,
  subRecords: R.subRecords,
  altRunsKept: R.altRuns.length,
  altCount: R.altCount,
  recordHighsUpTo1e8: R.recordHighs.length,
  longest: R.longest,
  intervalsFinal: R.visited.size,
  firstGapsFinal: R.visited.gaps(50),
};
writeFileSync(`${root}runs/census.json`, JSON.stringify(out, null, 1));
writeFileSync(`${root}runs/.cache/recordHighs.json`, JSON.stringify(R.recordHighs));
console.log('done', out.seconds, 's');
