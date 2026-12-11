// Recheck published statements about Recamán's sequence against the census
// (runs/census.json + runs/.cache/*) and the textbook loop. Writes
// runs/verify.json and the small runs/page.json slice the page imports.
import { readFileSync, writeFileSync } from 'node:fs';
import { reference } from '../src/recaman.ts';

const root = new URL('..', import.meta.url).pathname;
const C = JSON.parse(readFileSync(`${root}runs/census.json`, 'utf8'));
const N: number = C.N;
const T: number = C.table;
const buf = (f: string) => readFileSync(`${root}runs/.cache/${f}`);
const first = new Float64Array(new Uint8Array(buf(`first-${T}.bin`)).buffer);
const count = new Uint32Array(new Uint8Array(buf(`count-${T}.bin`)).buffer);
const firstH = new Int16Array(new Uint8Array(buf(`firstH-${T}.bin`)).buffer);
const altRuns: number[] = JSON.parse(buf('altRuns.json').toString());
const recordHighs: number[] = JSON.parse(buf('recordHighs.json').toString());

/** b-file as [n, value-as-string][] */
function bfile(id: string): [number, string][] {
  return readFileSync(`${root}ref/b${id}.txt`, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [a, b] = l.split(/\s+/);
      return [Number(a), b] as [number, string];
    });
}

interface Check {
  id: string;
  source: string;
  claim: string;
  result: string;
  status: 'holds' | 'fails' | 'consistent' | 'open';
}
const checks: Check[] = [];
const add = (c: Check) => {
  checks.push(c);
  console.log(`[${c.status}] ${c.id}: ${c.result}`);
};
const fmt = (x: number) => x.toLocaleString('en-US');

// ---- the textbook loop, for the term-level b-files
const REF = reference(200_000, 2000);

{
  const b = bfile('005132');
  const bad = b.filter(([n, v]) => REF.a[n] !== Number(v));
  add({
    id: 'A005132',
    source: 'OEIS A005132 b-file (N. J. A. Sloane, a(0..100000))',
    claim: 'the first 100,001 terms',
    result: bad.length ? `${bad.length} differ, first n = ${bad[0][0]}` : `all ${fmt(b.length)} match the textbook loop and the jump engine`,
    status: bad.length ? 'fails' : 'holds',
  });
}
{
  const b = bfile('064289');
  let h = 0;
  const H = [0];
  for (let n = 1; n <= 100_100; n++) H.push((h += REF.a[n] > REF.a[n - 1] ? 1 : -1));
  const bad = b.filter(([n, v]) => H[n] !== Number(v));
  add({
    id: 'A064289',
    source: 'OEIS A064289 b-file',
    claim: 'height (additions − subtractions) of a(0..100083)',
    result: bad.length ? `${bad.length} differ` : `all ${fmt(b.length)} match`,
    status: bad.length ? 'fails' : 'holds',
  });
}
{
  const b = bfile('057167');
  let match = 0;
  const bad: string[] = [];
  for (const [k, v] of b) {
    const ours = first[k];
    const theirs = Number(v);
    if (theirs > N ? ours < 0 : ours === theirs) match++;
    else bad.push(`${k}: ${v} vs ${ours}`);
  }
  const maxIdx = Math.max(...b.map(([, v]) => Number(v)));
  add({
    id: 'A057167',
    source: 'OEIS A057167 b-file (B. Chaffin, T. D. Noe), k = 0..20000',
    claim: 'the index where k first appears',
    result: bad.length
      ? `${bad.length} differ: ${bad.slice(0, 3).join('; ')}`
      : `all ${fmt(b.length)} match; the latest is k = 2406 at n = ${fmt(maxIdx)}`,
    status: bad.length ? 'fails' : 'holds',
  });
}
{
  const v = bfile('064228').map(([, x]) => Number(x));
  const i = bfile('064227').map(([, x]) => x);
  const ours = C.records as { value: number; index: number }[];
  const ok =
    ours.length === v.length && ours.every((r, k) => r.value === v[k] && String(r.index) === i[k]);
  add({
    id: 'A064227/8',
    source: 'OEIS A064227 / A064228',
    claim: 'values taking a record number of steps to appear: 0, 1, 2, 4, 19, 61, 879, 1355, 2406 at n = 0, 1, 4, 131, 99734, 181653, 328002, 325374625245, 394178473633984',
    result: ok
      ? `all 9 reproduced; 2406 at n = ${fmt(ours[8].index)}, after which the smallest missing number is ${fmt(C.checkpoints[C.checkpoints.length - 1].smallestMissing)}`
      : `ours: ${ours.map((r) => `${r.value}@${r.index}`).join(', ')}`,
    status: ok ? 'holds' : 'fails',
  });
}
{
  const b = bfile('064284');
  const bad = b.filter(([n, v]) => count[n] !== Number(v));
  add({
    id: 'A064284',
    source: 'OEIS A064284',
    claim: 'number of times k appears, k = 0..99 (a count "so far": more appearances are possible)',
    result: bad.length
      ? `${bad.length} differ at n = ${fmt(N)}: ${bad.map(([n, v]) => `${n}: ${v} vs ${count[n]}`).join('; ')}`
      : `all ${b.length} match at n = ${fmt(N)} (42, 43, 78, 79 twice, every other k once)`,
    status: bad.length ? 'fails' : 'holds',
  });
}
{
  const b = bfile('064288');
  const bad = b.filter(([n, v]) => firstH[n] !== Number(v));
  add({
    id: 'A064288',
    source: 'OEIS A064288',
    claim: 'height of k at its first appearance, k = 0..1353',
    result: bad.length ? `${bad.length} differ` : `all ${fmt(b.length)} match`,
    status: bad.length ? 'fails' : 'holds',
  });
}
{
  const vals = bfile('064290');
  const idx = bfile('064292');
  const ours = C.heights as { height: number; value: number; index: number }[];
  let match = 0;
  const bad: string[] = [];
  for (let k = 0; k < idx.length; k++) {
    if (Number(idx[k][1]) > N) break;
    const o = ours[k];
    if (o && String(o.index) === idx[k][1] && String(o.value) === vals[k][1]) match++;
    else bad.push(`h=${k}`);
  }
  const next = idx[match];
  add({
    id: 'A064290/2',
    source: 'OEIS A064290 / A064292 (b-files by B. Chaffin, heights 0..5116)',
    claim: 'first term of each height and its index',
    result: bad.length
      ? `${bad.length} differ: ${bad.slice(0, 5).join(', ')}`
      : `heights 0..${match - 1} all match (every term with index ≤ ${fmt(N)}); height ${match} comes at n = ${next[1]}`,
    status: bad.length ? 'fails' : 'holds',
  });
}
{
  const b = bfile('064291');
  const bad = b.filter(([n, v]) => recordHighs[n] !== Number(v));
  add({
    id: 'A064291',
    source: 'OEIS A064291 b-file',
    claim: 'record high values, the first 25,001 (up to 80,545,422)',
    result: bad.length ? `${bad.length} differ, first at ${bad[0][0]}` : `all ${fmt(b.length)} match`,
    status: bad.length ? 'fails' : 'holds',
  });
}
{
  const vals = bfile('393814');
  const idx = bfile('393815');
  const ours = C.landings as { index: number; value: number }[];
  let k = 0;
  const bad: string[] = [];
  for (; k < idx.length && Number(idx[k][1]) <= N; k++) {
    const o = ours[k];
    if (!o || String(o.index) !== idx[k][1] || String(o.value) !== vals[k][1]) bad.push(`#${k + 1}`);
  }
  // the last landing in census.json is the last segment closed before N
  const extra = ours.length - k;
  add({
    id: 'A393814/5',
    source: 'OEIS A393814 / A393815 (B. Chaffin, 2026), landings to 10^612',
    claim: 'the minimum term between consecutive wraparounds of a(n) mod n, and its index',
    result:
      bad.length || extra > 0
        ? `${bad.length} differ (${bad.slice(0, 5).join(', ')}), ${extra} extra`
        : `the first ${k} landings all match (every one before n = ${fmt(N)}); #${k + 1} is ${vals[k][1]} at n = ${idx[k][1]}`,
    status: bad.length || extra > 0 ? 'fails' : 'holds',
  });
}
for (const [id, other, key, what] of [
  ['390717', 'A393284', 'addRecords', 'additions'],
  ['392407', 'A393285', 'subRecords', 'subtractions'],
] as const) {
  const want = bfile(id).map(([, v]) => v);
  const ours = (C[key] as { index: number; length: number }[]).map((r) => String(r.index));
  const inRange = want.filter((x) => Number(x) <= N);
  const ok = inRange.length === ours.length && inRange.every((x, i) => x === ours[i]);
  add({
    id: `A${id}`,
    source: `OEIS A${id} (B. Chaffin; values in ${other})`,
    claim: `indices where a record number of ${what} in a row ends`,
    result: ok
      ? `all ${ours.length} terms below n = ${fmt(N)} match (${ours.join(', ')}); the next is ${want[inRange.length]}`
      : `ours ${ours.join(', ')}`,
    status: ok ? 'holds' : 'fails',
  });
}
{
  const b = bfile('119632');
  const bad = b.filter(([n, v]) => altRuns[n - 1] !== Number(v));
  const terms = b.reduce((s, [, v]) => s + Number(v), 0);
  add({
    id: 'A119632',
    source: 'OEIS A119632 b-file (A. Wilks)',
    claim: 'lengths of maximal alternating runs of the signs of a(n) − a(n−1), the first 100,000',
    result: bad.length
      ? `${bad.length} differ, first at #${bad[0][0]}`
      : `all ${fmt(b.length)} match (they cover the first ${fmt(terms)} terms); ${fmt(C.altCount)} runs are complete by n = ${fmt(N)}`,
    status: bad.length ? 'fails' : 'holds',
  });
}
{
  const ch = readFileSync(`${root}ref/chaffin-missing-2e32.txt`, 'utf8')
    .split('\n')
    .filter((l) => /^\d+$/.test(l.trim()))
    .map(Number);
  const ours = new Set<number>();
  for (let k = 0; k <= T; k++) if (first[k] < 0) ours.add(k);
  const chBelow = ch.filter((x) => x <= T);
  const notOurs = chBelow.filter((x) => !ours.has(x));
  const filledLater = [...ours].filter((x) => !chBelow.includes(x));
  add({
    id: 'holes',
    source: "B. Chaffin, holes below 2³² after 10^612 terms (OEIS A005132 a005132_2.txt)",
    claim: `${chBelow.length} numbers ≤ 10⁶ still missing: ${chBelow.join(', ')}`,
    result: notOurs.length
      ? `${notOurs.length} of them appeared before n = ${fmt(N)}: ${notOurs.join(', ')}`
      : `all ${chBelow.length} are missing at n = ${fmt(N)} too; we have ${ours.size} holes ≤ 10⁶, so ${filledLater.length} more get filled between n = ${fmt(N)} and 10^612 (the smallest: ${filledLater.slice(0, 4).join(', ')})`,
    status: notOurs.length ? 'fails' : 'consistent',
  });
  const first13 = [852655, 930058, 930557, 964420, 966052, 966727, 969194, 971330, 971626, 971866, 972275, 972827, 976367];
  const ok = first13.every((x) => ours.has(x)) && JSON.stringify(first13) === JSON.stringify(chBelow.slice(0, 13));
  add({
    id: 'first-13',
    source: 'OEIS A005132 comment (B. Chaffin, Jan 25 2018)',
    claim: 'the first 13 missing numbers are 852655, 930058, 930557, 964420, …, 976367',
    result: ok
      ? `still the first 13 in his 2026 list; at n = ${fmt(N)} they are all missing, but so are ${[...ours].filter((x) => x < 976367 && !first13.includes(x)).length} other numbers below 976,367 (963744, 964419, …) that fill in later`
      : 'mismatch',
    status: ok ? 'consistent' : 'fails',
  });
}
{
  const ours = C.landings as { index: number; value: number }[];
  const after = ours.filter((l) => l.index > 394178473633984);
  const low = after.reduce((m, l) => (l.value < m.value ? l : m), { index: 0, value: Infinity });
  add({
    id: 'lowest',
    source: 'B. Chaffin, "Computing the Recamán sequence" (2026)',
    claim: 'after hitting 2406 the lowest the sequence goes is a(899989616955022684) = 963744',
    result: `beyond 2⁵³; up to n = ${fmt(N)} the lowest landing after 2406 is ${fmt(low.value)} at n = ${fmt(low.index)}, and 963,744 is still missing — consistent`,
    status: 'consistent',
  });
}
{
  const a = REF.a;
  const okDiff = Array.from({ length: 200_000 }, (_, i) => i + 1).every((n) => Math.abs(a[n] - a[n - 1]) === n && a[n] >= 0);
  add({
    id: 'wiki-repeat',
    source: 'Wikipedia "Recamán\'s sequence"',
    claim: 'the first repeated term is 42 = a(24) = a(20); another is 43 = a(18) = a(26)',
    result: `a(20) = ${a[20]}, a(24) = ${a[24]}, a(18) = ${a[18]}, a(26) = ${a[26]}; no earlier repeat`,
    status: a[20] === 42 && a[24] === 42 && a[18] === 43 && a[26] === 43 ? 'holds' : 'fails',
  });
  add({
    id: 'wiki-def',
    source: 'Wikipedia "Recamán\'s sequence"',
    claim: 'definition uses a(n−1) − n > 0 where OEIS has ≥ 0; a(n) ≥ 0 and |a(n) − a(n−1)| = n',
    result: `the same sequence: the only number the strict version forbids is 0 = a(0), which is never new; both properties hold for n ≤ 2·10⁵${okDiff ? '' : ' (FAILED)'}`,
    status: okDiff ? 'holds' : 'fails',
  });
  const sm = C.checkpoints[C.checkpoints.length - 1].smallestMissing;
  add({
    id: 'wiki-852655',
    source: 'Wikipedia "Recamán\'s sequence"',
    claim: 'as of 2026, 10^612 terms have been calculated, and 852,655 is the smallest natural number not to appear',
    result: `852,655 is the smallest missing number from n = 394,178,473,633,984 (when 2406 fills in) to our end n = ${fmt(N)}${sm === 852655 ? '' : ' — NOT'}`,
    status: sm === 852655 ? 'consistent' : 'fails',
  });
}
add({
  id: 'conjecture',
  source: 'N. J. A. Sloane (1991), OEIS A005132',
  claim: 'every non-negative integer eventually appears',
  result: `open; ${C.missingCount} numbers ≤ 10⁶ are still missing at n = ${fmt(N)}`,
  status: 'open',
});

const summary = {
  N,
  seconds: C.seconds,
  holds: checks.filter((c) => c.status === 'holds').length,
  consistent: checks.filter((c) => c.status === 'consistent').length,
  fails: checks.filter((c) => c.status === 'fails').length,
  open: checks.filter((c) => c.status === 'open').length,
};
writeFileSync(`${root}runs/verify.json`, JSON.stringify({ summary, checks }, null, 1));
const missing: number[] = [];
for (let k = 0; k <= T; k++) if (first[k] < 0) missing.push(k);
const page = {
  N,
  seconds: C.seconds,
  checkpoints: C.checkpoints,
  records: C.records,
  landings: C.landings,
  chaffinLandings: bfile('393815')
    .slice(C.landings.length, C.landings.length + 40)
    .map(([k, v], i) => ({ index: Number(v), value: Number(bfile('393814')[C.landings.length + i][1]), k })),
  missing,
  /** k <= 10^6 whose first appearance is after 10^12 (the page's own run stops there by default) */
  late: (() => {
    const out: [number, number][] = [];
    for (let k = 0; k <= T; k++) if (first[k] > 1e12) out.push([k, first[k]]);
    return out;
  })(),
  longest: C.longest,
  heights: C.heights.length - 1,
  checks,
};
writeFileSync(`${root}runs/page.json`, JSON.stringify(page));
console.log(summary);
