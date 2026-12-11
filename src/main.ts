import './style.css';
import page from '../runs/page.json';
import { naive } from './recaman.ts';

interface Check {
  id: string;
  source: string;
  claim: string;
  result: string;
  status: string;
}
interface Checkpoint {
  n: number;
  a: number;
  smallestMissing: number;
  missingBelow1e6: number;
  intervals: number;
  jumps: number;
  singles: number;
  repeats: number;
  maxValue: number;
  maxHeight: number;
  seconds: number;
}
const P = page as unknown as {
  N: number;
  seconds: number;
  checkpoints: Checkpoint[];
  records: { value: number; index: number }[];
  landings: { index: number; value: number }[];
  chaffinLandings: { index: number; value: number; k: number }[];
  missing: number[];
  late: [number, number][];
  longest: { steps: number; index: number; low: number };
  heights: number;
  checks: Check[];
};

const $ = (id: string) => document.getElementById(id)!;
const fmt = (n: number) => n.toLocaleString('en-US');
const sup = (s: string) => s.replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]);
const pow10 = (x: number) => {
  const e = Math.floor(Math.log10(x) + 1e-9);
  const m = x / 10 ** e;
  if (Math.abs(m - 1) < 1e-9) return `10${sup(String(e))}`;
  if (Math.abs(m - Math.round(m)) < 1e-9) return `${Math.round(m)}·10${sup(String(e))}`;
  return `${m.toFixed(2)}·10${sup(String(e))}`;
};
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// ---------- lede
const holds = P.checks.filter((c) => c.status === 'holds').length;
const cons = P.checks.filter((c) => c.status === 'consistent').length;
const fails = P.checks.filter((c) => c.status === 'fails').length;
const last = P.checkpoints[P.checkpoints.length - 1];
$('lede').innerHTML =
  `Kept as a list of intervals, the visited set lets each zigzag run be skipped in one lookup: ` +
  `<b>${pow10(P.N)}</b> terms took <b>${Math.round(P.seconds)} s</b> on one Node thread ` +
  `(${fmt(last.jumps)} jumps + ${fmt(last.singles)} single steps), stopping only because the values reach 2⁵³. ` +
  `${holds} published statements reproduce exactly, ${cons} more are consistent as far as we can see` +
  (fails ? `, <span class="ng">${fails} fail</span>` : '') +
  '.';

// ---------- arcs
const arcCanvas = $('arcs') as HTMLCanvasElement;
const arcN = $('arcN') as HTMLInputElement;
const A = naive(400);
let shownArcs = Number(arcN.value);
function drawArcs(n: number, partial = 1) {
  const ctx = arcCanvas.getContext('2d')!;
  const W = arcCanvas.width;
  const H = arcCanvas.height;
  ctx.clearRect(0, 0, W, H);
  let mx = 1;
  for (let i = 0; i <= n; i++) mx = Math.max(mx, A[i]);
  const pad = 20;
  const sx = (W - 2 * pad) / mx;
  // radius of the biggest arc is n/2 in value units: fit it vertically too
  const s = Math.min(sx, (H / 2 - 10) / (n / 2));
  const x0 = pad;
  const y0 = H / 2;
  ctx.strokeStyle = css('--line');
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, y0);
  ctx.lineTo(W, y0);
  ctx.stroke();
  const up = css('--up');
  const down = css('--down');
  ctx.lineWidth = 1.6;
  for (let i = 1; i <= n; i++) {
    const a = A[i - 1];
    const b = A[i];
    const c = x0 + ((a + b) / 2) * s;
    const r = (i / 2) * s;
    const fwd = b > a;
    ctx.strokeStyle = fwd ? up : down;
    ctx.globalAlpha = 0.35 + 0.65 * (i / n);
    const frac = i === n ? partial : 1;
    ctx.beginPath();
    // forward arcs above the axis, drawn left→right (π → 2π); backward below, right→left (0 → π)
    if (fwd) ctx.arc(c, y0, r, Math.PI, Math.PI + Math.PI * frac);
    else ctx.arc(c, y0, r, 0, Math.PI * frac);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  $('arcNVal').textContent = `a(0..${n})`;
  const reps: string[] = [];
  const seen = new Map<number, number>();
  for (let i = 0; i <= n; i++) {
    if (seen.has(A[i])) reps.push(`${A[i]} = a(${seen.get(A[i])}) = a(${i})`);
    else seen.set(A[i], i);
  }
  $('arcNote').textContent =
    `a(${n}) = ${A[n]}. ` +
    (reps.length ? `Repeats so far: ${reps.slice(0, 4).join(', ')}${reps.length > 4 ? `, … (${reps.length})` : ''}.` : 'No repeats yet (the first is 42 = a(20) = a(24)).');
}
arcN.oninput = () => {
  shownArcs = Number(arcN.value);
  drawArcs(shownArcs);
};
let playing = 0;
$('arcPlay').onclick = () => {
  cancelAnimationFrame(playing);
  const target = shownArcs;
  let t = 0;
  const tick = () => {
    t += 0.35;
    const n = Math.min(target, Math.floor(t) + 1);
    drawArcs(n, Math.min(1, t - Math.floor(t) + 0.05));
    if (t < target) playing = requestAnimationFrame(tick);
    else drawArcs(target);
  };
  tick();
};
drawArcs(shownArcs);

// ---------- worker
const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
const runN = $('runN') as HTMLSelectElement;
const sizes: [number, string][] = [
  [1e6, ''],
  [1e8, ''],
  [1e10, ''],
  [1e11, ''],
  [1e12, ' (a few s)'],
  [1e13, ' (~15 s)'],
  [1e14, ' (1–2 min)'],
];
for (const [n, note] of sizes) {
  const o = document.createElement('option');
  o.value = String(n);
  o.textContent = pow10(n) + note;
  runN.appendChild(o);
}
runN.value = '1000000000000';
let runReady = 0;
interface RunMsg {
  kind: 'run';
  N: number;
  a: number;
  ms: number;
  jumps: number;
  singles: number;
  intervals: number;
  smallestMissing: number;
  missingBelow: number;
  repeats: number;
  maxV: number;
  maxH: number;
  landings: number;
  longest: { steps: number; index: number; low: number };
}
worker.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.kind === 'progress') {
    $('runOut').textContent = `running… n = ${pow10(m.n)} after ${(m.ms / 1000).toFixed(1)} s`;
  } else if (m.kind === 'run') {
    const r = m as RunMsg;
    runReady = r.N;
    ($('run') as HTMLButtonElement).disabled = false;
    $('runOut').innerHTML =
      `a(${fmt(r.N)}) = <b>${fmt(r.a)}</b> in <b>${(r.ms / 1000).toFixed(2)} s</b>: ` +
      `${fmt(r.jumps + r.singles)} operations for ${pow10(r.N)} terms (one per ${fmt(Math.round(r.N / (r.jumps + r.singles)))} terms). ` +
      `The longest single jump covered ${fmt(r.longest.steps)} terms.`;
    const st = $('runStats');
    st.hidden = false;
    const cell = (k: string, v: string) => `<div><span class="k">${k}</span><b>${v}</b></div>`;
    st.innerHTML =
      cell('smallest missing', fmt(r.smallestMissing)) +
      cell('missing ≤ 10⁶', fmt(r.missingBelow)) +
      cell('intervals', fmt(r.intervals)) +
      cell('repeated terms', `${((100 * r.repeats) / r.N).toFixed(1)}%`) +
      cell('max value', pow10(r.maxV)) +
      cell('max height', String(r.maxH)) +
      cell('jumps', fmt(r.jumps)) +
      cell('landings', fmt(r.landings));
    look();
  } else if (m.kind === 'look') {
    showLook(m);
  }
};
function run() {
  ($('run') as HTMLButtonElement).disabled = true;
  runReady = 0;
  $('runOut').textContent = 'running…';
  worker.postMessage({ kind: 'run', N: Number(runN.value) });
}
$('run').onclick = run;

// ---------- lookup
const lookK = $('lookK') as HTMLInputElement;
const lateMap = new Map(P.late);
const missingSet = new Set(P.missing);
function look() {
  const k = Number(lookK.value.replace(/[,_\s]/g, ''));
  if (!Number.isInteger(k) || k < 0 || k > 1e6) {
    lookK.classList.add('bad');
    $('lookOut').textContent = 'k must be an integer from 0 to 1,000,000.';
    return;
  }
  lookK.classList.remove('bad');
  if (!runReady) {
    $('lookOut').textContent = 'waiting for the run to finish…';
    return;
  }
  worker.postMessage({ kind: 'look', k });
}
function showLook(m: { k: number; N: number; first: number; height: number; count: number }) {
  const { k } = m;
  let s: string;
  if (m.first >= 0) {
    s = `<b>${fmt(k)}</b> first appears as <b>a(${fmt(m.first)})</b>, at height ${m.height}; it has appeared ${m.count} time${m.count > 1 ? 's' : ''} by n = ${pow10(m.N)}.`;
  } else if (lateMap.has(k)) {
    s = `<b>${fmt(k)}</b> has not appeared by n = ${pow10(m.N)} in this run. The Node run finds it at <b>a(${fmt(lateMap.get(k)!)})</b>.`;
  } else if (missingSet.has(k)) {
    s = `<b>${fmt(k)}</b> has not appeared by n = ${pow10(P.N)} (the Node run's end)` +
      (k === 852655
        ? ', nor by 10⁶¹² (Chaffin, 2026): it is the smallest number never seen.'
        : k === 963744
          ? '. Chaffin finds it at a(899,989,616,955,022,684), past 2⁵³.'
          : '.');
  } else {
    s = `<b>${fmt(k)}</b> has not appeared by n = ${pow10(m.N)} in this run.`;
  }
  $('lookOut').innerHTML = s;
}
$('look').onclick = look;
lookK.onkeydown = (e) => {
  if (e.key === 'Enter') look();
};
document.querySelectorAll<HTMLButtonElement>('button[data-k]').forEach((b) => {
  b.onclick = () => {
    lookK.value = b.dataset.k!;
    look();
  };
});

// ---------- landings plot
function drawLandings() {
  const cv = $('land') as HTMLCanvasElement;
  const ctx = cv.getContext('2d')!;
  const W = cv.width;
  const H = cv.height;
  const L = 70;
  const R = 20;
  const Tp = 16;
  const B = 44;
  ctx.clearRect(0, 0, W, H);
  const xmax = 17;
  const ymax = 10;
  const X = (lx: number) => L + (lx / xmax) * (W - L - R);
  const Y = (ly: number) => H - B - (ly / ymax) * (H - Tp - B);
  ctx.font = '22px ui-monospace, Menlo, monospace';
  ctx.fillStyle = css('--dim');
  ctx.strokeStyle = css('--line');
  ctx.lineWidth = 1;
  for (let e = 0; e <= xmax; e++) {
    ctx.beginPath();
    ctx.moveTo(X(e), Tp);
    ctx.lineTo(X(e), H - B);
    ctx.stroke();
    if (e % 2 === 0) ctx.fillText(`10${sup(String(e))}`, X(e) - 16, H - 14);
  }
  for (let e = 0; e <= ymax; e++) {
    ctx.beginPath();
    ctx.moveTo(L, Y(e));
    ctx.lineTo(W - R, Y(e));
    ctx.stroke();
    if (e % 2 === 0) ctx.fillText(`10${sup(String(e))}`, 6, Y(e) + 8);
  }
  // end of our run, and 2^53
  ctx.strokeStyle = css('--accent');
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(X(Math.log10(P.N)), Tp);
  ctx.lineTo(X(Math.log10(P.N)), H - B);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = css('--accent');
  ctx.fillText(`our end ${pow10(P.N)}`, X(Math.log10(P.N)) - 250, Tp + 22);
  // smallest-missing staircase from the records
  ctx.strokeStyle = '#9be3b0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const rec = P.records.filter((r) => r.index > 0);
  for (let i = 0; i < rec.length; i++) {
    const next = i + 1 < rec.length ? rec[i + 1].value : 852655;
    const x1 = X(Math.log10(rec[i].index));
    const x2 = i + 1 < rec.length ? X(Math.log10(rec[i + 1].index)) : X(xmax);
    const y = Y(Math.log10(next));
    if (i === 0) ctx.moveTo(x1, y);
    else ctx.lineTo(x1, y);
    ctx.lineTo(x2, y);
  }
  ctx.stroke();
  const recIdx = new Set(P.records.map((r) => r.index));
  for (const l of P.landings) {
    if (l.value < 1) continue;
    const filled = recIdx.has(l.index);
    ctx.fillStyle = filled ? '#9be3b0' : css('--up');
    ctx.beginPath();
    ctx.arc(X(Math.log10(l.index)), Y(Math.log10(l.value)), filled ? 7 : 5, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.strokeStyle = css('--down');
  ctx.lineWidth = 1.5;
  for (const l of P.chaffinLandings) {
    if (Math.log10(l.index) > xmax) break;
    ctx.beginPath();
    ctx.arc(X(Math.log10(l.index)), Y(Math.log10(l.value)), 5, 0, 2 * Math.PI);
    ctx.stroke();
  }
  $('landNote').innerHTML =
    `<span style="color:var(--up)">●</span> the ${P.landings.length} landings before ${pow10(P.N)} (all match OEIS A393814/5), ` +
    `<span style="color:#9be3b0">●</span> those that fill the smallest hole, green line = smallest missing number, ` +
    `<span style="color:var(--down)">○</span> Chaffin's next landings, past 2⁵³. Holes get filled only when a landing dips below them.`;
}
drawLandings();

// ---------- side tables
$('cpTable').innerHTML =
  '<tr><th>n</th><th class="r">smallest missing</th><th class="r">holes ≤ 10⁶</th><th class="r">ops</th><th class="r">s</th></tr>' +
  P.checkpoints
    .filter((c) => /^1/.test(String(c.n)) || c.n === P.N)
    .map(
      (c) =>
        `<tr><td>${pow10(c.n)}</td><td class="num">${fmt(c.smallestMissing)}</td><td class="num">${fmt(c.missingBelow1e6)}</td><td class="num">${fmt(c.jumps + c.singles)}</td><td class="num">${c.seconds.toFixed(1)}</td></tr>`,
    )
    .join('');
$('recTable').innerHTML =
  '<tr><th>k</th><th class="r">first appears at n</th></tr>' +
  P.records.map((r) => `<tr><td class="num">${fmt(r.value)}</td><td class="num">${fmt(r.index)}</td></tr>`).join('') +
  `<tr><td class="num">852,655</td><td class="num dim">&gt; 10⁶¹²</td></tr>`;
const badge = (s: string) =>
  s === 'holds' ? '<span class="ok">holds</span>' : s === 'fails' ? '<span class="ng">fails</span>' : s === 'open' ? '<span class="warn">open</span>' : '<span class="ok">consistent</span>';
$('checks').innerHTML = P.checks
  .map(
    (c) =>
      `<div class="claim">${badge(c.status)} <b>${c.id}</b> <span class="src">— ${c.source}</span><br>${c.claim}<br><span class="res">${c.result}</span></div>`,
  )
  .join('');

run();
