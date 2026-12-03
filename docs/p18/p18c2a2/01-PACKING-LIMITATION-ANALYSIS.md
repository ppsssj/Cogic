# P18-C2A2 — 01 Packing limitation analysis (RQ2)

**Question:** in P18-C2A, the force candidate (C4) produced coordinates and then only kept the *order* of those
coordinates. The product row-major packer then placed the cards. Does that packing step throw the force gain away?

**Answer: partly yes, but packing is not the main loss.**
- The raw simulation (S1) is better than C0 on 5 of 6 graphs.
- Most of that gain is lost when the hard constraints are applied, above all **group containment (S3)**.
- Order-only packing (C4-Order) loses differently: it keeps the compact product grid but discards the 2D
  neighbourhood.
- Neither path keeps the S1 gain *and* the product's area.

All numbers are P18-C1 `measureGeometry` definitions (cards + member rows + headers, world space, canonical routes, P18-B
anchors). Seed 1, uniform weights, 3 iterations, Symbol level, aspect 1.6. Source: `raw/raw2/tables.md` §3 and §1.

## Crossings by stage — C4-Direct uniform, seed 1, Symbol

| graph | C0 | C4-Order (S4) | C4-Direct S1 raw | S3 groups contained | S4 final | S5 compacted |
|---|---|---|---|---|---|---|
| anchor-fixture | 322 | 156 (−51.6 %) | 119 (−63 %) | 225 | 225 (−30.1 %) | 218 (−32.3 %) |
| demo-d1 | 138 | 235 (+70.3 %) | 119 (−14 %) | 126 | 126 (−8.7 %) | 175 (+26.8 %) |
| demo-d2 | 431 | 465 (+7.9 %) | 352 (−18 %) | 396 | 396 (−8.1 %) | 526 (+22.0 %) |
| synthetic-650 | 218,749 | 218,530 (−0.1 %) | 143,767 (−34 %) | 221,908 | 221,908 (+1.4 %) | 224,912 (+2.8 %) |
| hono-context | 15,981 | 25,415 (+59.0 %) | 18,991 (+19 %) | 33,672 | 23,019 (+44.0 %) | 14,622 (−8.5 %) |
| query-client (holdout) | 43,412 | 44,324 (+2.1 %) | 35,460 (−18 %) | 35,880 | 35,892 (−17.3 %) | 39,351 (−9.4 %) |

**S1 is not a valid layout.**
- It has card and group overlaps: for example 16 + 16 on Hono and 36 + 20 on query-client.
- Its area is 20–90× C0 on the large graphs: 3,044 M vs 67 M on synthetic-650.
- S1 is an upper bound on what free coordinates could give, not a candidate.

## Where the movement happens (mean displacement from the previous stage, px)

| graph | S1→S2 cards legal | S2→S3 groups contained | S3→S4 final | S4→S5 compaction |
|---|---|---|---|---|
| anchor-fixture | 0 | 593 | 13 | 468 |
| demo-d2 | 3 | 1,402 | 0 | 1,188 |
| synthetic-650 | 2 | 30,101 | 0 | 45,597 |
| hono-context | 15 | 25,752 | 938 | 32,420 |
| query-client | 18 | 14,628 | 683 | 27,918 |

**Card legalization (S2) is nearly free.** The force already separates cards (<20 px).

**Group containment (S3) moves boxes by hundreds to tens of thousands of px.** The force places members of one file or
folder far apart, interleaved with other groups. Wrapping each group in a box with product padding, then separating the
groups, breaks the neighbourhoods the force had found. On the 3 largest graphs crossings rise at S3: Hono +77 %, 650
+54 %, query +1 %.

**Compaction (S5) is a second large move.** It cuts the area: Hono 2,186 M → 85 M. Crossings and through-node edges
move in either direction (see 02).

## Why order-only packing loses

C4-Order keeps the product's row-major grid inside each container. The force's 2D structure is reduced to one sort key
(y then x), so two cards that were neighbours in 2D can land on different rows. Results:
- area stays near C0 (−26 % … +25 %);
- crossings are unstable: −52 % on the fixture, +70 % on demo-d1, +59 % on Hono (seed 1);
- the same result as P18-C2A (Hono uniform seed 1: 25,415 then and now).

## Conclusion for RQ2

1. **Packing is a limit, but not the dominant one.** The C4-Direct S4 rows show that removing the packer helps on 4 of 6
   graphs vs C4-Order. That gain is smaller than the S1 → S3 loss.
2. **The dominant limit is the compound constraint itself.** Membership plus containment plus padding pulls groups
   apart. A force that is not hierarchy-aware (C4) finds positions the hierarchy cannot keep.
3. A layout that is hierarchy-aware from the start loses little at S3:
   - ELK Layered: Hono S1 10,512 → S4 9,898, displacement 376 px;
   - fCoSE, partly: Hono S1 20,777 → S4 21,300.
   - See 03.
