# Recamán's sequence, skipping the zigzags

**a(0) = 0**. Step n goes **back n** if that lands on a non-negative number that has not appeared yet, otherwise
**forward n**: 0, 1, 3, 6, 2, 7, 13, 20, 12, 21, 11, 22, 10, 23, 9, 24, 8, 25, 43, 62, 42, … (OEIS A005132).
Sloane conjectured in 1991 that every number eventually appears. Nobody knows; 852,655 has still not appeared
after 10^612 terms (Benjamin Chaffin, 2026).

This repo runs the sequence to **8·10^14 terms in 86 seconds** on one Node thread, and to **10^12 in a few
seconds in the browser**, by keeping the set of visited numbers as a list of intervals and skipping each zigzag
run with one lookup. It then rechecks what the OEIS, Chaffin and Wikipedia say about the sequence against those
8·10^14 terms.

![screenshot](assets/screenshot.png)

Demo: https://sen.ltd/portfolio/recaman-sequence/

## Results

- **8·10^14 terms in 86 s** (20,529,349 jumps + 44,914,222 single steps = one operation per 12 million terms).
  The run stops there only because the largest value, 7.37·10^15, is about to pass 2^53, where doubles stop
  being exact. The textbook loop (one byte per number) takes 14 s and 6.7 GB for 10^9 terms; at 8·10^14 even a bitset would need 0.9 PB.
- **14 published sequences reproduce exactly**, every term below 8·10^14: A005132, A057167 (k = 0..20000),
  **A064227 / A064228** (records of first appearance, ending with 1355 at n = 325,374,625,245 and 2406 at
  n = 394,178,473,633,984), A064284, A064288, A064289, A064290 / A064292 (heights 0..71), A064291
  (25,001 record highs), Chaffin's 2026 **landings A393814 / A393815** (the first 62), A390717 and A392407
  (records of additions / subtractions in a row), and Wilks's alternating runs A119632 (100,000 runs).
- **4 more are consistent as far as 2^53 allows.** 852,655 is the smallest missing number from
  n = 394,178,473,633,984 (the moment 2406 fills in) to our end. At 8·10^14 there are **221 holes ≤ 10^6**;
  Chaffin's list after 10^612 has 13 of them, so 208 fill in later (the first is 963,744, which Chaffin finds
  at a(899,989,616,955,022,684)). Our lowest landing after 2406 is 1,152,460 at n = 599,819,881,891,735.
- **Wikipedia** checks out: the first repeat is 42 = a(20) = a(24), another is 43 = a(18) = a(26); its
  definition says a(n−1) − n **> 0** where the OEIS says ≥ 0, which gives the same sequence because the only
  number it rules out, 0, is a(0).
- **Repeats are common**: 21% of the first 8·10^14 terms repeat an earlier value (28% at 10^12).
- **The longest single jump** covers 99,531,671,570 terms, from n = 648,782,428,156,007.

## The page

- **The arcs**: the Numberphile picture — a semicircle for each step, forward above, backward below. Play draws them in order.
- **Run it here**: the same engine in a Web Worker, 10^6 … 10^14 terms, with the smallest missing number, the number of holes ≤ 10^6, intervals, repeats and jumps.
- **When does k first appear?** for k ≤ 10^6, from that run, with the Node run's answer when the browser run is too short.
- **Landings**: every downward arc's lowest point, log–log, with the smallest-missing staircase and Chaffin's next landings past our end.
- **Checkpoints, records and the published claims**, from `runs/`.

## How the engine works

Look at the terms from a(6): 13, 20, 12, 21, 11, 22, 10, 23, 9, 24, 8, 25. When the current value L is below the
next step m = n + 1, subtracting is impossible, so the sequence goes up to H = L + m; then H − (m + 1) = L − 1
is tried, and if it is new the sequence comes back down to it, goes up to H + 1, down to L − 2, and so on. The
lows walk down one at a time and the highs walk up one at a time. The run ends when

1. the next low is already taken: that is the largest visited number below L, one predecessor lookup; or
2. the subtraction *from a low* would succeed (when L ≥ m). From the low L − j at step n + 2j that tries
   (L − n − 1) − 3j, so the run continues while every number on that stride-3 progression is taken: walk it
   interval by interval.

So the run of 2K terms costs two lookups and two interval inserts. Everything else is single steps. The same
idea is how Chaffin reached 10^612 ("ping-pong sections"), with C++ and multi-byte integers; the engine part of `src/recaman.ts` is a ~400-line
TypeScript version of it that stays inside doubles.

The visited set is a sorted list of disjoint intervals stored in blocks of 512 (a two-level array): a lookup is two
binary searches and an insert moves at most 512 entries. At 8·10^14 it holds 17,780,032 intervals.

What the engine also tracks across a jump, in O(1) or O(q):

- **first occurrence and height** of every k ≤ 10^6 (lows at index n + 2(L − k), highs at n + 1 + 2(k − H));
- **landings** (A393814): a wraparound of a(t) mod t happens exactly where q(t) = ⌊x/t⌋ drops, with x the
  current low; that is solvable for each q, and inside a piece the minimum is the last low;
- **record heights, record highs, runs of additions / subtractions, alternating runs** (A119632).

All of it is checked against the textbook loop on 3·10^6 terms, stopping at awkward indices and in one go
(`tests/recaman.test.ts`).

## Run it

```sh
npm install
npm test               # 12 tests: engine vs textbook loop, interval set vs Set
npm run dev            # the page
node tools/census.mts  # 8·10^14 terms, ~90 s, writes runs/census.json + runs/.cache/
node tools/verify.mts  # rechecks ref/ (OEIS b-files, Chaffin's holes, Wikipedia) → runs/verify.json, runs/page.json
```

`ref/` holds the OEIS b-files used (A064290 / A064292 cut to their first 100 heights), Chaffin's list of holes below 2^32 after 10^612 terms and the Wikipedia
wikitext. `runs/.cache/` (first-occurrence tables) is not committed; `census.mts` recreates it.

## Limits

Values are doubles, exact below 2^53 ≈ 9.007·10^15, and the census refuses to go past the point where the
largest value could reach it (about 8.1·10^14 terms). Going further needs wider integers, as Chaffin's
custom byte-packed numbers do. The browser version keeps the first occurrence of k ≤ 10^6 only.

## License

MIT © 2026 SEN LLC

<!-- sen-publish:links -->
## Links

- 🌐 Demo: https://sen.ltd/portfolio/recaman-sequence/
- 📝 記事: https://qiita.com/sen-ltd/items/a68178e631f8c46a314e
<!-- /sen-publish:links -->
