## Decisions per policy (mode guarded; one order set, Symbol / File / Folder checked)

| graph | role | relations | G0 decision | G0 reason | G1 decision | G1 reason | first failures G0 | first failures G1 |
|---|---|---|---|---|---|---|---|---|
| anchor-fixture | validation | 40 | original | fallback | original | fallback | symbol/c5lite/through 24>14; file/c5lite/crossings 24>22; symbol/cards/crossings 324>322 | symbol/c5lite/through 24>14; file/c5lite/crossings 24>22; symbol/cards/crossings 324>322 |
| demo-d1 | tuning | 42 | original | fallback | original | fallback | symbol/c5lite/crossings 143>138; symbol/c5lite/through 20>19; folder/c5lite/crossings 42>39 | symbol/c5lite/crossings 143>138; symbol/c5lite/through 20>19; symbol/c5lite/bends 22>20; file/c5lite/bends 12>10 |
| demo-d2 | tuning | 64 | original | fallback | original | fallback | folder/c5lite/crossings 135>101; symbol/cards/crossings 435>431; symbol/cards/through 28>27 | folder/c5lite/crossings 135>101; folder/c5lite/bends 14>12; symbol/cards/crossings 435>431; symbol/cards/through 28>27 |
| hono-context | validation | 675 | cards | accepted | original | fallback | symbol/c5lite/crossings 25,455>15,981; file/c5lite/crossings 392>271; folder/c5lite/crossings 248>128; folder/c5lite/through 14>11 | symbol/c5lite/crossings 25,455>15,981; symbol/c5lite/bends 586>308; file/c5lite/crossings 392>271; folder/c5lite/crossings 248>128 |
| query-client | holdout | 942 | c5lite | accepted | original | fallback | symbol/cards/crossings 52,414>43,412 | symbol/c5lite/area 89,660,076>83,411,616; symbol/cards/crossings 52,414>43,412 |
| synthetic-650-nobudget | tuning | 1266 | original | fallback | original | fallback | symbol/c5lite/through 1,070>1,063; symbol/cards/through 1,092>1,063 | symbol/c5lite/through 1,070>1,063; symbol/c5lite/bends 152>45; file/c5lite/bends 110>92; symbol/cards/through 1,092>1,063 |
| vite-server-nobudget | validation | 4849 | original | fallback | original | fallback | symbol/c5lite/crossings 1,667,335>1,559,601; symbol/c5lite/through 3,709>3,616; file/c5lite/crossings 125,303>124,948; file/c5lite/through 725>723 | symbol/c5lite/crossings 1,667,335>1,559,601; symbol/c5lite/through 3,709>3,616; file/c5lite/crossings 125,303>124,948; file/c5lite/through 725>723 |
| excalidraw-scene | holdout-c2b | 626 | original | fallback | original | fallback | symbol/c5lite/through 473>429; folder/c5lite/through 5>4; symbol/cards/through 470>429 | symbol/c5lite/through 473>429; folder/c5lite/through 5>4; symbol/cards/through 470>429 |

- **G0**: c5lite 1, cards 1, original 6
- **G1**: original 8

## Candidate metrics vs C0 per level (absolute C0, then change; bends absolute; area and aspect)

| graph | level | candidate | crossings | through | bends (abs) | length | area | aspect |
|---|---|---|---|---|---|---|---|---|
| anchor-fixture | symbol | C0 | 322 | 14 | 26 | 40,646 | 3.3 M | 1.27 |
| | | c5lite | -2.2% | +71.4% | 20 (-23.1%) | -10.6% | +0.0% | 1.27 |
| | | cards | +0.6% | +0.0% | 26 (+0.0%) | +0.4% | +0.0% | 1.27 |
| anchor-fixture | file | C0 | 22 | 1 | 6 | 10,319 | 1.0 M | 2.21 |
| | | c5lite | +9.1% | +0.0% | 2 (-66.7%) | -23.3% | +0.0% | 2.21 |
| | | cards | +0.0% | +0.0% | 6 (+0.0%) | +0.0% | +0.0% | 2.21 |
| anchor-fixture | folder | C0 | 1 | 0 | 0 | 806 | 0.2 M | 0.63 |
| | | c5lite | +0.0% | — | 0 (—) | +0.0% | +0.0% | 0.63 |
| | | cards | +0.0% | — | 0 (—) | +0.0% | +0.0% | 0.63 |
| demo-d1 | symbol | C0 | 138 | 19 | 8 | 63,359 | 8.9 M | 1.58 |
| | | c5lite | +3.6% | +5.3% | 22 (+175.0%) | -22.3% | -27.5% | 1.73 |
| demo-d1 | file | C0 | 79 | 12 | 0 | 37,022 | 4.9 M | 1.66 |
| | | c5lite | -40.5% | -33.3% | 12 (—) | -19.5% | -24.5% | 2.00 |
| demo-d1 | folder | C0 | 39 | 5 | 0 | 11,612 | 1.5 M | 1.43 |
| | | c5lite | +7.7% | -40.0% | 10 (—) | +51.7% | +0.0% | 1.43 |
| demo-d2 | symbol | C0 | 431 | 27 | 27 | 88,932 | 11.2 M | 1.65 |
| | | c5lite | -29.9% | +0.0% | 32 (+18.5%) | +0.4% | +9.5% | 1.80 |
| | | cards | +0.9% | +3.7% | 21 (-22.2%) | -2.3% | +0.0% | 1.65 |
| demo-d2 | file | C0 | 177 | 18 | 2 | 42,048 | 6.3 M | 1.80 |
| | | c5lite | -15.3% | +0.0% | 0 (-100.0%) | +34.8% | -4.7% | 2.04 |
| | | cards | +0.0% | +0.0% | 2 (+0.0%) | +0.0% | +0.0% | 1.80 |
| demo-d2 | folder | C0 | 101 | 7 | 2 | 22,933 | 2.1 M | 1.99 |
| | | c5lite | +33.7% | -14.3% | 14 (+600.0%) | +34.6% | +0.0% | 1.99 |
| | | cards | +0.0% | +0.0% | 2 (+0.0%) | +0.0% | +0.0% | 1.99 |
| hono-context | symbol | C0 | 15,981 | 448 | 238 | 2,082,603 | 59.7 M | 1.67 |
| | | c5lite | +59.3% | -24.3% | 586 (+146.2%) | -17.9% | +5.9% | 1.72 |
| | | cards | -11.4% | -25.2% | 668 (+180.7%) | -5.1% | -6.8% | 1.56 |
| hono-context | file | C0 | 271 | 18 | 8 | 67,386 | 9.2 M | 1.85 |
| | | c5lite | +44.6% | -38.9% | 16 (+100.0%) | +19.5% | -3.7% | 1.51 |
| | | cards | +0.0% | +0.0% | 8 (+0.0%) | +0.0% | +0.0% | 1.85 |
| hono-context | folder | C0 | 128 | 11 | 10 | 30,801 | 3.9 M | 1.53 |
| | | c5lite | +93.8% | +27.3% | 14 (+40.0%) | +44.7% | +4.4% | 1.60 |
| | | cards | +0.0% | +0.0% | 10 (+0.0%) | +0.0% | +0.0% | 1.53 |
| query-client | symbol | C0 | 43,412 | 624 | 330 | 2,606,759 | 72.5 M | 1.44 |
| | | c5lite | -9.3% | -10.7% | 308 (-6.7%) | -12.7% | +23.6% | 1.61 |
| | | cards | +20.7% | -4.3% | 330 (+0.0%) | +31.7% | +4.9% | 1.62 |
| query-client | file | C0 | 1,239 | 33 | 44 | 121,349 | 4.2 M | 2.13 |
| | | c5lite | -7.8% | -6.1% | 24 (-45.5%) | -8.7% | +0.0% | 2.13 |
| | | cards | +0.0% | +0.0% | 44 (+0.0%) | +0.0% | +0.0% | 2.13 |
| query-client | folder | C0 | 1 | 0 | 0 | 806 | 0.2 M | 0.63 |
| | | c5lite | +0.0% | — | 0 (—) | +0.0% | +0.0% | 0.63 |
| | | cards | +0.0% | — | 0 (—) | +0.0% | +0.0% | 0.63 |
| synthetic-650-nobudget | symbol | C0 | 218,749 | 1,063 | 28 | 6,167,126 | 67.4 M | 1.44 |
| | | c5lite | -8.4% | +0.7% | 152 (+442.9%) | -1.2% | +0.0% | 1.44 |
| | | cards | -1.3% | +2.7% | 46 (+64.3%) | -0.5% | +0.0% | 1.44 |
| synthetic-650-nobudget | file | C0 | 209,011 | 795 | 66 | 3,218,984 | 18.2 M | 1.37 |
| | | c5lite | -10.3% | -1.6% | 110 (+66.7%) | -0.6% | +0.0% | 1.37 |
| | | cards | +0.0% | +0.0% | 66 (+0.0%) | +0.0% | +0.0% | 1.37 |
| synthetic-650-nobudget | folder | C0 | 2,069 | 33 | 64 | 110,458 | 1.5 M | 1.43 |
| | | c5lite | -6.0% | +0.0% | 40 (-37.5%) | +3.6% | +0.0% | 1.43 |
| | | cards | +0.0% | +0.0% | 64 (+0.0%) | +0.0% | +0.0% | 1.43 |
| vite-server-nobudget | symbol | C0 | 1,559,601 | 3,616 | 1,154 | 40,897,349 | 629.6 M | 1.62 |
| | | c5lite | +6.9% | +2.6% | 1,179 (+2.2%) | +1.9% | -2.1% | 1.54 |
| | | cards | +7.0% | +3.3% | 1,177 (+2.0%) | +0.6% | -2.7% | 1.66 |
| vite-server-nobudget | file | C0 | 124,948 | 723 | 154 | 4,730,464 | 93.9 M | 1.81 |
| | | c5lite | +0.3% | +0.3% | 144 (-6.5%) | +0.0% | +0.0% | 1.81 |
| | | cards | +0.0% | +0.0% | 154 (+0.0%) | +0.0% | +0.0% | 1.81 |
| vite-server-nobudget | folder | C0 | 55,851 | 383 | 132 | 1,777,766 | 34.2 M | 1.84 |
| | | c5lite | +0.0% | +0.0% | 132 (+0.0%) | +0.0% | +0.0% | 1.84 |
| | | cards | +0.0% | +0.0% | 132 (+0.0%) | +0.0% | +0.0% | 1.84 |
| excalidraw-scene | symbol | C0 | 26,618 | 429 | 164 | 2,436,319 | 102.1 M | 1.72 |
| | | c5lite | -13.1% | +10.3% | 112 (-31.7%) | -37.7% | -36.3% | 1.60 |
| | | cards | -18.8% | +9.6% | 120 (-26.8%) | -25.2% | -18.5% | 1.49 |
| excalidraw-scene | file | C0 | 1,120 | 36 | 20 | 145,793 | 9.4 M | 1.77 |
| | | c5lite | -31.1% | -5.6% | 14 (-30.0%) | -15.6% | +0.0% | 1.77 |
| | | cards | +0.0% | +0.0% | 20 (+0.0%) | +0.0% | +0.0% | 1.77 |
| excalidraw-scene | folder | C0 | 33 | 4 | 10 | 14,440 | 1.5 M | 1.58 |
| | | c5lite | -21.2% | +25.0% | 0 (-100.0%) | -26.5% | +0.0% | 1.58 |
| | | cards | +0.0% | +0.0% | 10 (+0.0%) | +0.0% | +0.0% | 1.58 |

## Stage timings (G0 guarded, exhaustive lab run; ms)

| graph | aggregate | cardOrder | groupOrder | localGuard | guardBaseline | globalGuard | fallbackGuard | total | peak RSS |
|---|---|---|---|---|---|---|---|---|---|
| anchor-fixture | 0 | 3 | 6 | 1 | 22 | 8 | 7 | 89 | 59 MB |
| demo-d1 | 0 | 3 | 9 | 2 | 29 | 13 | 1 | 71 | 67 MB |
| demo-d2 | 0 | 3 | 13 | 2 | 45 | 19 | 8 | 107 | 84 MB |
| hono-context | 1 | 18 | 39 | 5 | 202 | 156 | 126 | 566 | 210 MB |
| query-client | 1 | 30 | 46 | 7 | 457 | 413 | 548 | 1522 | 409 MB |
| synthetic-650-nobudget | 1 | 34 | 164 | 14 | 1217 | 1232 | 516 | 3198 | 431 MB |
| vite-server-nobudget | 2 | 234 | 963 | 49 | 6275 | 7312 | 5704 | 20592 | 1569 MB |
| excalidraw-scene | 0 | 21 | 51 | 5 | 448 | 224 | 315 | 1084 | 402 MB |
