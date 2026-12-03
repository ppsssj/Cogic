# P18-C3C — Pareto trade-offs

The objectives conflict: through-node edges, crossings, overlap (all, and between unrelated relations), length, bends
and corners, space and text scale. Units are never summed. Each option below is placed by where it moves each
objective, measured against its own baseline.

## Routing: canonical (R0) → refined (C3A2) → refined + R4-A (C3C)

Lab, 9 graphs (`raw-phase2/route-all.json`; R3q is C3A2 refined, A is C3C refined):

| objective | R0 → R3q | R3q → A | dominated? |
|---|---|---|---|
| through-node edges | **−16 … −73 %** | −0.6 … +2.4 % | — |
| crossings | **−1 … −21 %** | −0.4 … +1.0 % | — |
| overlap, total | +13 … +84 % | −0.3 … −10.7 % (+0.2 % typeorm-em) | — |
| overlap, unrelated relations | ×2.8 query, ×4.2 excalidraw, −67 % datefns | **−4 … −81 %** | — |
| length | +2.5 … +8.7 % | −0.2 … +0.1 % | — |
| directional corners | +6 … +63 % | −1.6 … +0.1 % | — |

**Readings**
- **Refined trades overlap, length and corners for through-node edges and crossings.**
  - It is not Pareto-better than canonical. It is a different point on the front.
  - The live screens (LIVE-VERIFICATION.md) are where the user should weigh it.
- **R4-A dominates the C3A2 refined point on unrelated overlap and corners.** It moves through-node edges by ≤ 2.4 %
  either way, and crossings by about 1 %.
  - It is not a strict Pareto improvement (query through-node +2.4 %, demo-d2 crossings +1 %).
  - It is the adopted trade-off, chosen by the rule fixed beforehand.
- **R4-B and R4-C are dominated by "do nothing" within noise.** They are not adopted.

## Class geometry: S0 → S1 / S2 (refined routing)

| objective | S1 / S2 against S0 |
|---|---|
| fit-to-view text scale | **+2 … +30 %** on the dominant-class graphs; −18 … +2 % elsewhere |
| graph height | down wherever a tall class sets the height |
| crossings | median **+13 % / +9 %**; fewer in 6 of the runs |
| through-node edges | median ±0 %, range −62 … +86 % |
| own-row crossings | down on EntityManager (−67 %), query and anchor; flat elsewhere |
| length | about −1 % |

**No shape choice is Pareto-better than S0 across profiles.** S1 / S2 buy text scale and compactness with crossings.
The one near-dominant case is EntityManager at aspect 1.6, where through-node, crossings, own-row crossings and text
all improve. It does not hold at the other profiles, and a rule cannot pick it out cheaply without depending on the
routing.

## Performance (Phase 1)

| change | quality | time |
|---|---|---|
| crossing grid rewrite | identical routes | −22 … −43 % batch time; worst unit 72 → 29 ms |
| drawn header widths | fewer false header blocks | through-node edges fall in the lab (hono −27 % on the header test) |

**Phase 1 is a pure gain:** it costs nothing in quality.
