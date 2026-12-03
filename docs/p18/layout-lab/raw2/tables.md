
## Main comparison, symbol level (change vs C0; seed 1 unless noted)

| graph | role | candidate | crossings | through | length | bends | area | min gap | layout ms |
|---|---|---|---|---|---|---|---|---|---|
| anchor-fixture | validation | C0 (absolute) | 322 | 14 | 40,646 | 26 | 3.3 M | 80 | 0 |
| | | C5-lite guarded (global) (C0 (fallback)) | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 80 | 10 |
| | | B card order only | +0.6% | +0.0% | +0.4% | +0.0% | +0.0% | 80 | 10 |
| | | C4-Order uniform seed1 | -51.6% | +7.1% | +5.7% | +92.3% | +25.3% | 32 | 60 |
| | | C4-Direct uniform seed1 | -30.1% | -28.6% | +7.0% | -23.1% | +78.8% | 71 | 10 |
| | | C4-Direct+compact uniform seed1 | -32.3% | +71.4% | -12.3% | +53.8% | +15.2% | 32 | 10 |
| | | C4-Order rawSum seed1 | -53.7% | -21.4% | -22.8% | +69.2% | +3.8% | 32 | 29 |
| | | C4-Direct rawSum seed1 | -39.8% | -21.4% | -10.0% | -7.7% | +44.0% | 32 | 3 |
| | | C4-Direct+compact rawSum seed1 | -0.9% | +50.0% | -4.8% | +7.7% | +6.3% | 32 | 3 |
| | | C6 fCoSE seed1 | -45.0% | -85.7% | +17.1% | -15.4% | +95.8% | 72 | 70 |
| | | C6 fCoSE+compact seed1 | -46.0% | -64.3% | -41.0% | +15.4% | -16.2% | 32 | 71 |
| | | C7 ELK layered RIGHT | -40.1% | +78.6% | -16.0% | -3.8% | -33.1% | 32 | 252 |
| | | C7 ELK layered RIGHT +compact | -4.3% | +71.4% | -19.5% | -30.8% | -16.0% | 32 | 253 |
| | | C7 ELK layered RIGHT no model order | -37.0% | -7.1% | -15.8% | +38.5% | -28.5% | 32 | 82 |
| | | C7 ELK layered DOWN | +4.3% | +50.0% | +22.0% | -30.8% | +22.2% | 80 | 96 |
| demo-d1 | tuning | C0 (absolute) | 138 | 19 | 63,359 | 8 | 8.9 M | 80 | 0 |
| | | C5-lite guarded (global) (B card order only) | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 80 | 15 |
| | | B card order only | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 80 | 15 |
| | | C4-Order uniform seed1 | +70.3% | -21.1% | +19.2% | +275.0% | -26.1% | 80 | 102 |
| | | C4-Direct uniform seed1 | -8.7% | -36.8% | -10.4% | +0.0% | +70.4% | 55 | 16 |
| | | C4-Direct+compact uniform seed1 | +26.8% | -21.1% | -25.1% | +0.0% | -22.3% | 32 | 17 |
| | | C4-Order rawSum seed1 | +17.4% | -21.1% | +26.7% | +475.0% | +0.0% | 80 | 80 |
| | | C4-Direct rawSum seed1 | +68.8% | -15.8% | -11.5% | +25.0% | +40.4% | 80 | 9 |
| | | C4-Direct+compact rawSum seed1 | +66.7% | +5.3% | -11.1% | +37.5% | -8.6% | 32 | 9 |
| | | C6 fCoSE seed1 | +2.2% | -21.1% | -9.1% | -25.0% | +50.3% | 95 | 95 |
| | | C6 fCoSE+compact seed1 | +4.3% | +5.3% | -23.3% | +25.0% | -7.2% | 32 | 97 |
| | | C7 ELK layered RIGHT | +1.4% | -26.3% | +19.7% | -25.0% | +2.7% | 32 | 281 |
| | | C7 ELK layered RIGHT +compact | +51.4% | -52.6% | -0.3% | +12.5% | +32.1% | 32 | 282 |
| | | C7 ELK layered RIGHT no model order | +1.4% | -26.3% | +19.7% | -25.0% | +2.7% | 32 | 101 |
| | | C7 ELK layered DOWN | +138.4% | -26.3% | +73.8% | +75.0% | +19.8% | 80 | 86 |
| demo-d2 | tuning | C0 (absolute) | 431 | 27 | 88,932 | 27 | 11.2 M | 80 | 0 |
| | | C5-lite guarded (global) (C5-lite) | -29.9% | +0.0% | +0.4% | +18.5% | +9.5% | 80 | 20 |
| | | B card order only | +0.9% | +3.7% | -2.3% | -22.2% | +0.0% | 80 | 20 |
| | | C4-Order uniform seed1 | +7.9% | -11.1% | +41.4% | +122.2% | +9.5% | 80 | 165 |
| | | C4-Direct uniform seed1 | -8.1% | -18.5% | -0.5% | -40.7% | +145.4% | 80 | 19 |
| | | C4-Direct+compact uniform seed1 | +22.0% | +14.8% | +4.1% | -25.9% | -5.4% | 32 | 20 |
| | | C4-Order rawSum seed1 | -3.2% | -11.1% | +26.7% | +137.0% | +9.5% | 80 | 96 |
| | | C4-Direct rawSum seed1 | +0.0% | +14.8% | -0.2% | -33.3% | +51.1% | 76 | 11 |
| | | C4-Direct+compact rawSum seed1 | +27.1% | +22.2% | +29.9% | -33.3% | +30.7% | 32 | 11 |
| | | C6 fCoSE seed1 | -10.2% | -3.7% | +13.6% | -70.4% | +45.7% | 163 | 115 |
| | | C6 fCoSE+compact seed1 | +26.0% | +18.5% | +12.7% | -11.1% | -14.4% | 32 | 116 |
| | | C7 ELK layered RIGHT | -21.6% | -25.9% | +42.1% | -74.1% | +95.6% | 82 | 358 |
| | | C7 ELK layered RIGHT +compact | -21.6% | +29.6% | +4.2% | -63.0% | +43.0% | 80 | 359 |
| | | C7 ELK layered RIGHT no model order | -21.6% | -25.9% | +42.1% | -74.1% | +95.6% | 82 | 150 |
| | | C7 ELK layered DOWN | -10.2% | +33.3% | +33.0% | -25.9% | +96.4% | 80 | 139 |
| synthetic-650 | tuning | C0 (absolute) | 218,749 | 1063 | 6,167,126 | 28 | 67.4 M | 80 | 0 |
| | | C5-lite guarded (global) (C0 (fallback)) | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 80 | 307 |
| | | B card order only | -1.3% | +2.7% | -0.5% | +64.3% | +0.0% | 80 | 307 |
| | | C4-Order uniform seed1 | -0.1% | +4.0% | +0.9% | +185.7% | +0.0% | 80 | 6597 |
| | | C4-Direct uniform seed1 | +1.4% | -42.5% | +734.9% | +28.6% | +8639.3% | 32 | 339 |
| | | C4-Direct+compact uniform seed1 | +2.8% | +7.9% | +63.2% | +114.3% | +245.0% | 32 | 344 |
| | | C4-Order rawSum seed1 | -11.8% | +1.5% | -2.9% | +292.9% | +0.0% | 80 | 5748 |
| | | C4-Direct rawSum seed1 | -5.2% | -51.5% | +804.9% | -64.3% | +10807.4% | 161 | 245 |
| | | C4-Direct+compact rawSum seed1 | -4.3% | +3.8% | +80.0% | +235.7% | +266.7% | 32 | 249 |
| | | C6 fCoSE seed1 | -10.9% | -5.8% | +130.0% | +150.0% | +692.9% | 32 | 641 |
| | | C6 fCoSE+compact seed1 | -4.4% | +12.0% | +10.7% | +285.7% | +52.5% | 32 | 647 |
| | | C7 ELK layered RIGHT | -0.9% | -26.5% | +327.7% | -71.4% | +1380.4% | 32 | 3909 |
| | | C7 ELK layered RIGHT +compact | -8.1% | +7.5% | +30.9% | +100.0% | +128.0% | 32 | 3922 |
| | | C7 ELK layered RIGHT no model order | -0.9% | -26.5% | +327.7% | -71.4% | +1380.4% | 32 | 3475 |
| | | C7 ELK layered DOWN | -4.9% | -34.9% | +562.5% | -78.6% | +2484.6% | 80 | 3207 |
| hono-context | validation | C0 (absolute) | 15,981 | 448 | 2,082,603 | 238 | 59.7 M | 80 | 0 |
| | | C5-lite guarded (global) (B card order only) | -11.4% | -25.2% | -5.1% | +180.7% | -6.8% | 80 | 108 |
| | | B card order only | -11.4% | -25.2% | -5.1% | +180.7% | -6.8% | 80 | 108 |
| | | C4-Order uniform seed1 | +59.0% | -23.7% | +9.9% | -18.9% | +12.0% | 32 | 1917 |
| | | C4-Direct uniform seed1 | +44.0% | -10.3% | +287.9% | -47.9% | +3562.5% | 32 | 229 |
| | | C4-Direct+compact uniform seed1 | -8.5% | +16.7% | -22.5% | -10.9% | +41.7% | 32 | 265 |
| | | C4-Order rawSum seed1 | -17.8% | -26.6% | -45.1% | +189.9% | -8.2% | 32 | 1319 |
| | | C4-Direct rawSum seed1 | -19.7% | -28.8% | +210.0% | -43.7% | +4386.5% | 32 | 190 |
| | | C4-Direct+compact rawSum seed1 | -19.2% | -10.5% | -35.7% | +20.2% | +47.6% | 32 | 222 |
| | | C6 fCoSE seed1 | +33.3% | -5.8% | +101.1% | -43.7% | +317.6% | 32 | 462 |
| | | C6 fCoSE+compact seed1 | +59.6% | +13.6% | +14.8% | +26.5% | +17.5% | 32 | 507 |
| | | C7 ELK layered RIGHT | -38.1% | -30.4% | +31.9% | -74.8% | +85.6% | 32 | 1361 |
| | | C7 ELK layered RIGHT +compact | +67.0% | +22.8% | +9.6% | -48.7% | -1.8% | 32 | 1408 |
| | | C7 ELK layered RIGHT no model order | -38.1% | -30.4% | +31.9% | -74.8% | +85.6% | 32 | 884 |
| | | C7 ELK layered DOWN | +48.5% | -18.8% | +144.0% | -55.0% | +197.9% | 32 | 1191 |
| vite-server | validation | C0 (absolute) | 1,559,601 | 3616 | 40,897,349 | 1154 | 629.6 M | 32 | 0 |
| | | C5-lite guarded (global) (C0 (fallback)) | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 32 | 2074 |
| | | B card order only | +7.0% | +3.3% | +0.6% | +2.0% | -2.7% | 32 | 2074 |
| | | C4-Order uniform seed1 | +2.4% | +2.4% | +1.1% | +12.5% | +3.8% | 32 | 65227 |
| | | C4-Order rawSum seed1 | +2.9% | -0.8% | -0.3% | +7.5% | +8.2% | 32 | 73684 |
| | | C6 fCoSE seed1 | -15.8% | -2.9% | +63.3% | -8.6% | +251.7% | 32 | 12425 |
| | | C6 fCoSE+compact seed1 | -6.1% | +10.4% | -6.3% | +5.6% | +3.0% | 32 | 12643 |
| query-client | holdout | C0 (absolute) | 43,412 | 624 | 2,606,759 | 330 | 72.5 M | 32 | 0 |
| | | C5-lite guarded (global) (C5-lite) | -9.3% | -10.7% | -12.7% | -6.7% | +23.6% | 32 | 204 |
| | | B card order only | +20.7% | -4.3% | +31.7% | +0.0% | +4.9% | 32 | 204 |
| | | C4-Order uniform seed1 | +2.1% | -8.7% | -4.1% | +60.0% | -3.4% | 32 | 6614 |
| | | C4-Direct uniform seed1 | -17.3% | -36.7% | +248.3% | +4.2% | +3572.3% | 32 | 527 |
| | | C4-Direct+compact uniform seed1 | -9.4% | +2.1% | -12.6% | +30.0% | +29.1% | 32 | 630 |
| | | C4-Order rawSum seed1 | +8.5% | -10.9% | +15.7% | +69.1% | -10.0% | 32 | 8445 |
| | | C4-Direct rawSum seed1 | -16.2% | -29.8% | +281.6% | +35.2% | +2911.3% | 32 | 405 |
| | | C4-Direct+compact rawSum seed1 | +0.6% | -3.0% | -2.2% | +33.3% | +20.7% | 32 | 498 |
| | | C6 fCoSE seed1 | -6.8% | -4.8% | -5.2% | +30.9% | +79.7% | 32 | 1036 |
| | | C6 fCoSE+compact seed1 | +1.7% | +7.5% | -26.9% | +46.1% | -25.9% | 32 | 1132 |
| | | C7 ELK layered RIGHT | -9.2% | -17.1% | +40.2% | -25.5% | +138.4% | 32 | 1343 |
| | | C7 ELK layered RIGHT +compact | -15.7% | -4.2% | -21.1% | +10.3% | -7.0% | 32 | 1458 |
| | | C7 ELK layered RIGHT no model order | -9.2% | -17.1% | +40.2% | -25.5% | +138.4% | 32 | 991 |
| | | C7 ELK layered DOWN | -10.9% | -19.4% | +53.1% | +8.2% | +267.2% | 32 | 1358 |

## Main comparison, file level (change vs C0; seed 1 unless noted)

| graph | role | candidate | crossings | through | length | bends | area | min gap | layout ms |
|---|---|---|---|---|---|---|---|---|---|
| anchor-fixture | validation | C0 (absolute) | 22 | 1 | 10,319 | 6 | 1.0 M | 0 | 0 |
| | | C5-lite guarded (global) (B card order only) | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 3 |
| | | B card order only | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 3 |
| | | C4-Order uniform seed1 | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 6 |
| | | C4-Direct uniform seed1 | +27.3% | -100.0% | -17.2% | -100.0% | +6.7% | 0 | 2 |
| | | C4-Direct+compact uniform seed1 | +9.1% | -100.0% | -20.1% | -100.0% | +4.7% | 0 | 2 |
| | | C4-Order rawSum seed1 | +59.1% | +100.0% | -6.6% | +0.0% | +0.0% | 0 | 7 |
| | | C4-Direct rawSum seed1 | +81.8% | -100.0% | -7.5% | +100.0% | +6.1% | 0 | 1 |
| | | C4-Direct+compact rawSum seed1 | +63.6% | +400.0% | +16.7% | +66.7% | -31.8% | 0 | 1 |
| | | C6 fCoSE seed1 | +31.8% | -100.0% | +6.9% | -100.0% | +114.7% | 0 | 7 |
| | | C6 fCoSE+compact seed1 | +18.2% | -100.0% | -18.2% | -100.0% | +7.3% | 0 | 7 |
| | | C7 ELK layered RIGHT | -13.6% | +400.0% | -8.9% | -33.3% | -29.4% | 0 | 20 |
| | | C7 ELK layered RIGHT +compact | -13.6% | +400.0% | -9.9% | -33.3% | -35.5% | 0 | 20 |
| | | C7 ELK layered RIGHT no model order | -13.6% | +400.0% | -8.9% | -33.3% | -29.4% | 0 | 24 |
| | | C7 ELK layered DOWN | +59.1% | +500.0% | -25.7% | +133.3% | -31.2% | 0 | 28 |
| demo-d1 | tuning | C0 (absolute) | 79 | 12 | 37,022 | 0 | 4.9 M | 0 | 0 |
| | | C5-lite guarded (global) (C5-lite) | -7.6% | -16.7% | -26.7% | — | +0.0% | 0 | 7 |
| | | B card order only | +0.0% | +0.0% | +0.0% | — | +0.0% | 0 | 7 |
| | | C4-Order uniform seed1 | +60.8% | +50.0% | -2.0% | — | -13.5% | 0 | 31 |
| | | C4-Direct uniform seed1 | +15.2% | +16.7% | -32.1% | — | +24.8% | 0 | 4 |
| | | C4-Direct+compact uniform seed1 | +41.8% | -33.3% | -34.4% | — | +12.8% | 0 | 4 |
| | | C4-Order rawSum seed1 | -21.5% | -8.3% | -28.9% | — | -4.6% | 0 | 24 |
| | | C4-Direct rawSum seed1 | -24.1% | -33.3% | -37.7% | — | +15.6% | 0 | 4 |
| | | C4-Direct+compact rawSum seed1 | +5.1% | -16.7% | +14.3% | — | +64.8% | 0 | 4 |
| | | C6 fCoSE seed1 | +20.3% | +8.3% | +23.3% | — | +61.6% | 0 | 14 |
| | | C6 fCoSE+compact seed1 | +36.7% | +16.7% | +18.0% | — | +13.0% | 0 | 14 |
| | | C7 ELK layered RIGHT | +25.3% | -33.3% | +40.8% | — | +19.7% | 0 | 52 |
| | | C7 ELK layered RIGHT +compact | -3.8% | -66.7% | -17.6% | — | +14.6% | 0 | 53 |
| | | C7 ELK layered RIGHT no model order | +25.3% | -33.3% | +40.8% | — | +19.7% | 0 | 48 |
| | | C7 ELK layered DOWN | +72.2% | +16.7% | +54.0% | — | +35.0% | 0 | 50 |
| demo-d2 | tuning | C0 (absolute) | 177 | 18 | 42,048 | 2 | 6.3 M | 0 | 0 |
| | | C5-lite guarded (global) (C5-lite) | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 9 |
| | | B card order only | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 9 |
| | | C4-Order uniform seed1 | -5.6% | -5.6% | +17.8% | +500.0% | -4.7% | 0 | 41 |
| | | C4-Direct uniform seed1 | -47.5% | -27.8% | -10.0% | +300.0% | +82.0% | 0 | 6 |
| | | C4-Direct+compact uniform seed1 | -35.6% | -11.1% | +0.8% | +400.0% | +8.4% | 0 | 6 |
| | | C4-Order rawSum seed1 | -1.1% | -33.3% | +24.5% | +600.0% | -4.7% | 0 | 41 |
| | | C4-Direct rawSum seed1 | -50.3% | -27.8% | -19.0% | +500.0% | +38.2% | 0 | 6 |
| | | C4-Direct+compact rawSum seed1 | +10.7% | +0.0% | +30.8% | +100.0% | +23.7% | 0 | 6 |
| | | C6 fCoSE seed1 | +1.1% | -5.6% | +39.9% | +400.0% | +42.0% | 0 | 21 |
| | | C6 fCoSE+compact seed1 | +4.5% | -16.7% | +22.2% | +0.0% | +30.6% | 0 | 22 |
| | | C7 ELK layered RIGHT | -26.0% | -16.7% | +30.9% | -100.0% | +101.8% | 0 | 67 |
| | | C7 ELK layered RIGHT +compact | -34.5% | -5.6% | +32.8% | -100.0% | +72.2% | 0 | 68 |
| | | C7 ELK layered RIGHT no model order | -26.6% | -16.7% | +30.9% | -100.0% | +101.8% | 0 | 59 |
| | | C7 ELK layered DOWN | +11.9% | +27.8% | +33.4% | -100.0% | +100.8% | 0 | 66 |
| synthetic-650 | tuning | C0 (absolute) | 209,011 | 795 | 3,218,984 | 66 | 18.2 M | 0 | 0 |
| | | C5-lite guarded (global) (C5-lite) | -9.5% | -7.7% | -3.5% | +124.2% | -9.8% | 0 | 155 |
| | | B card order only | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 155 |
| | | C4-Order uniform seed1 | -0.8% | -1.5% | +1.2% | +72.7% | +0.0% | 0 | 7004 |
| | | C4-Direct uniform seed1 | +5.2% | -5.7% | +12.3% | +151.5% | +37.4% | 0 | 98 |
| | | C4-Direct+compact uniform seed1 | +6.3% | -19.4% | +75.5% | +475.8% | +102.0% | 0 | 100 |
| | | C4-Order rawSum seed1 | -0.6% | -0.9% | +3.3% | +78.8% | +0.0% | 0 | 6916 |
| | | C4-Direct rawSum seed1 | -3.2% | -17.9% | +67.5% | +460.6% | +136.1% | 0 | 92 |
| | | C4-Direct+compact rawSum seed1 | -11.1% | -17.2% | +84.5% | +500.0% | +158.3% | 0 | 94 |
| | | C6 fCoSE seed1 | +16.3% | -48.9% | +224.0% | +151.5% | +493.9% | 0 | 274 |
| | | C6 fCoSE+compact seed1 | +17.5% | +4.7% | +117.6% | +1027.3% | +40.0% | 0 | 277 |
| | | C7 ELK layered RIGHT | +0.9% | -39.5% | +534.8% | -63.6% | +3624.2% | 0 | 3067 |
| | | C7 ELK layered RIGHT +compact | -3.1% | -7.9% | +13.3% | +118.2% | +79.7% | 0 | 3068 |
| | | C7 ELK layered RIGHT no model order | +0.9% | -39.5% | +534.8% | -63.6% | +3624.2% | 0 | 2842 |
| | | C7 ELK layered DOWN | +2.7% | -53.7% | +552.5% | -87.9% | +4018.5% | 0 | 2943 |
| hono-context | validation | C0 (absolute) | 271 | 18 | 67,386 | 8 | 9.2 M | 0 | 0 |
| | | C5-lite guarded (global) (C5-lite) | -1.1% | -38.9% | -12.9% | +75.0% | -3.7% | 0 | 31 |
| | | B card order only | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 31 |
| | | C4-Order uniform seed1 | -27.3% | -27.8% | -16.7% | +175.0% | -3.7% | 0 | 60 |
| | | C4-Direct uniform seed1 | -56.1% | -44.4% | -17.7% | +25.0% | +86.3% | 0 | 13 |
| | | C4-Direct+compact uniform seed1 | -38.7% | +0.0% | -3.9% | +150.0% | -9.2% | 0 | 13 |
| | | C4-Order rawSum seed1 | -26.6% | +0.0% | -12.6% | +125.0% | -3.7% | 0 | 58 |
| | | C4-Direct rawSum seed1 | -51.7% | -72.2% | -32.1% | +75.0% | +30.1% | 0 | 13 |
| | | C4-Direct+compact rawSum seed1 | -29.5% | -33.3% | -26.7% | +50.0% | +3.4% | 0 | 13 |
| | | C6 fCoSE seed1 | -55.0% | -66.7% | -29.9% | +75.0% | +22.8% | 0 | 18 |
| | | C6 fCoSE+compact seed1 | -48.3% | -38.9% | -24.1% | +75.0% | +1.7% | 0 | 18 |
| | | C7 ELK layered RIGHT | -36.9% | -55.6% | -12.9% | -50.0% | +26.2% | 0 | 52 |
| | | C7 ELK layered RIGHT +compact | +0.4% | +22.2% | +2.2% | -50.0% | -14.1% | 0 | 54 |
| | | C7 ELK layered RIGHT no model order | -36.9% | -50.0% | -12.9% | -50.0% | +26.6% | 0 | 46 |
| | | C7 ELK layered DOWN | -23.2% | -44.4% | -6.8% | -25.0% | +34.7% | 0 | 56 |
| vite-server | validation | C0 (absolute) | 124,948 | 723 | 4,730,464 | 154 | 93.9 M | 0 | 0 |
| | | C5-lite guarded (global) (B card order only) | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 974 |
| | | B card order only | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 974 |
| | | C4-Order uniform seed1 | +4.7% | +8.2% | +7.6% | +27.3% | +25.4% | 0 | 8564 |
| | | C4-Order rawSum seed1 | +2.0% | +3.9% | +13.1% | -19.5% | +19.2% | 0 | 12291 |
| | | C6 fCoSE seed1 | +17.5% | -4.7% | +52.0% | -61.0% | +139.1% | 0 | 765 |
| | | C6 fCoSE+compact seed1 | +13.5% | -6.4% | +20.2% | +10.4% | +43.7% | 0 | 783 |
| query-client | holdout | C0 (absolute) | 1,239 | 33 | 121,349 | 44 | 4.2 M | 0 | 0 |
| | | C5-lite guarded (global) (C5-lite) | -33.8% | -3.0% | -26.5% | -22.7% | +0.0% | 0 | 38 |
| | | B card order only | +0.0% | +0.0% | +0.0% | +0.0% | +0.0% | 0 | 38 |
| | | C4-Order uniform seed1 | -23.9% | -24.2% | -2.0% | +18.2% | +0.0% | 0 | 188 |
| | | C4-Direct uniform seed1 | -40.3% | -81.8% | -37.0% | +40.9% | +61.3% | 0 | 15 |
| | | C4-Direct+compact uniform seed1 | -11.2% | -36.4% | -17.5% | +40.9% | +21.1% | 0 | 16 |
| | | C4-Order rawSum seed1 | -24.5% | -3.0% | -7.5% | -4.5% | +0.0% | 0 | 248 |
| | | C4-Direct rawSum seed1 | -29.1% | -33.3% | -11.3% | +86.4% | +55.2% | 0 | 15 |
| | | C4-Direct+compact rawSum seed1 | +30.8% | +12.1% | +56.1% | +68.2% | +24.3% | 0 | 16 |
| | | C6 fCoSE seed1 | -34.8% | -24.2% | -27.3% | +0.0% | +100.0% | 0 | 23 |
| | | C6 fCoSE+compact seed1 | +7.7% | -33.3% | +29.2% | -72.7% | +165.0% | 0 | 24 |
| | | C7 ELK layered RIGHT | -31.6% | -18.2% | +14.6% | -45.5% | +134.0% | 0 | 72 |
| | | C7 ELK layered RIGHT +compact | -27.1% | +15.2% | +13.2% | +59.1% | +24.9% | 0 | 73 |
| | | C7 ELK layered RIGHT no model order | -31.6% | -18.2% | +14.7% | -45.5% | +134.0% | 0 | 65 |
| | | C7 ELK layered DOWN | -19.0% | -18.2% | +27.8% | -72.7% | +167.6% | 0 | 78 |

## RQ1/RQ2: C4-Order vs C4-Direct, same simulation inputs (crossings / through / length vs C0)

| graph | level | weights | iters | C4-Order | C4-Direct | C4-Direct+compact |
|---|---|---|---|---|---|---|
| anchor-fixture | symbol | uniform | 1 | -43.8%/-35.7%/-0.1% | -22.7%/+21.4%/-0.2% | -29.8%/+57.1%/-23.4% |
| anchor-fixture | symbol | uniform | 3 | -51.6%/+7.1%/+5.7% | -30.1%/-28.6%/+7.0% | -32.3%/+71.4%/-12.3% |
| anchor-fixture | symbol | rawSum | 1 | -45.3%/-28.6%/+11.0% | -9.9%/+57.1%/+0.0% | -17.7%/+21.4%/-18.1% |
| anchor-fixture | symbol | rawSum | 3 | -53.7%/-21.4%/-22.8% | -39.8%/-21.4%/-10.0% | -0.9%/+50.0%/-4.8% |
| anchor-fixture | file | uniform | 1 | +0.0%/+0.0%/+0.0% | +9.1%/-100.0%/-16.5% | +13.6%/-100.0%/-20.0% |
| anchor-fixture | file | uniform | 3 | +0.0%/+0.0%/+0.0% | +27.3%/-100.0%/-17.2% | +9.1%/-100.0%/-20.1% |
| anchor-fixture | file | rawSum | 1 | +59.1%/+100.0%/-6.6% | +9.1%/+200.0%/+17.6% | +31.8%/+500.0%/+16.8% |
| anchor-fixture | file | rawSum | 3 | +59.1%/+100.0%/-6.6% | +81.8%/-100.0%/-7.5% | +63.6%/+400.0%/+16.7% |
| demo-d1 | symbol | uniform | 1 | +53.6%/-31.6%/-7.1% | -6.5%/-31.6%/-16.5% | -8.7%/-15.8%/-27.6% |
| demo-d1 | symbol | uniform | 3 | +70.3%/-21.1%/+19.2% | -8.7%/-36.8%/-10.4% | +26.8%/-21.1%/-25.1% |
| demo-d1 | symbol | rawSum | 1 | +14.5%/-21.1%/+40.6% | -11.6%/-31.6%/-27.6% | +56.5%/-10.5%/-11.1% |
| demo-d1 | symbol | rawSum | 3 | +17.4%/-21.1%/+26.7% | +68.8%/-15.8%/-11.5% | +66.7%/+5.3%/-11.1% |
| demo-d1 | file | uniform | 1 | +35.4%/+50.0%/-2.2% | -29.1%/-66.7%/-35.8% | +48.1%/+41.7%/-3.9% |
| demo-d1 | file | uniform | 3 | +60.8%/+50.0%/-2.0% | +15.2%/+16.7%/-32.1% | +41.8%/-33.3%/-34.4% |
| demo-d1 | file | rawSum | 1 | -44.3%/-41.7%/-35.3% | -10.1%/-33.3%/-38.9% | +10.1%/-16.7%/-14.1% |
| demo-d1 | file | rawSum | 3 | -21.5%/-8.3%/-28.9% | -24.1%/-33.3%/-37.7% | +5.1%/-16.7%/+14.3% |
| demo-d2 | symbol | uniform | 1 | -32.7%/-14.8%/-4.5% | -35.7%/-3.7%/+5.1% | -37.4%/+25.9%/-9.8% |
| demo-d2 | symbol | uniform | 3 | +7.9%/-11.1%/+41.4% | -8.1%/-18.5%/-0.5% | +22.0%/+14.8%/+4.1% |
| demo-d2 | symbol | rawSum | 1 | -4.6%/+3.7%/+29.0% | -16.0%/-7.4%/-3.9% | -7.0%/+18.5%/-8.0% |
| demo-d2 | symbol | rawSum | 3 | -3.2%/-11.1%/+26.7% | +0.0%/+14.8%/-0.2% | +27.1%/+22.2%/+29.9% |
| demo-d2 | file | uniform | 1 | -33.9%/-11.1%/+31.5% | -20.9%/-27.8%/+1.1% | -5.6%/+22.2%/+18.9% |
| demo-d2 | file | uniform | 3 | -5.6%/-5.6%/+17.8% | -47.5%/-27.8%/-10.0% | -35.6%/-11.1%/+0.8% |
| demo-d2 | file | rawSum | 1 | +1.1%/+5.6%/+45.1% | -44.6%/-44.4%/-18.0% | -14.1%/+5.6%/+24.8% |
| demo-d2 | file | rawSum | 3 | -1.1%/-33.3%/+24.5% | -50.3%/-27.8%/-19.0% | +10.7%/+0.0%/+30.8% |
| synthetic-650 | symbol | uniform | 1 | -11.0%/+4.5%/-4.1% | -3.4%/-11.8%/+377.4% | -6.1%/+9.1%/+42.1% |
| synthetic-650 | symbol | uniform | 3 | -0.1%/+4.0%/+0.9% | +1.4%/-42.5%/+734.9% | +2.8%/+7.9%/+63.2% |
| synthetic-650 | symbol | rawSum | 1 | -2.1%/+1.2%/+0.5% | -9.0%/-21.0%/+325.6% | -12.8%/+8.7%/+43.3% |
| synthetic-650 | symbol | rawSum | 3 | -11.8%/+1.5%/-2.9% | -5.2%/-51.5%/+804.9% | -4.3%/+3.8%/+80.0% |
| synthetic-650 | file | uniform | 1 | +3.4%/-1.0%/+2.0% | +9.2%/-2.1%/+18.4% | +1.2%/-13.2%/+14.7% |
| synthetic-650 | file | uniform | 3 | -0.8%/-1.5%/+1.2% | +5.2%/-5.7%/+12.3% | +6.3%/-19.4%/+75.5% |
| synthetic-650 | file | rawSum | 1 | -7.5%/-0.8%/-3.1% | -6.4%/-12.2%/+30.0% | -2.5%/-13.7%/+62.1% |
| synthetic-650 | file | rawSum | 3 | -0.6%/-0.9%/+3.3% | -3.2%/-17.9%/+67.5% | -11.1%/-17.2%/+84.5% |
| hono-context | symbol | uniform | 1 | +30.5%/+7.4%/-7.4% | +47.1%/+8.3%/+177.6% | +14.5%/+20.5%/+5.2% |
| hono-context | symbol | uniform | 3 | +59.0%/-23.7%/+9.9% | +44.0%/-10.3%/+287.9% | -8.5%/+16.7%/-22.5% |
| hono-context | symbol | rawSum | 1 | +30.0%/+2.7%/-8.3% | +68.3%/-6.0%/+288.8% | +86.8%/+12.5%/+30.0% |
| hono-context | symbol | rawSum | 3 | -17.8%/-26.6%/-45.1% | -19.7%/-28.8%/+210.0% | -19.2%/-10.5%/-35.7% |
| hono-context | file | uniform | 1 | -21.8%/-5.6%/-4.9% | -30.6%/-66.7%/-8.2% | -19.2%/-16.7%/+22.1% |
| hono-context | file | uniform | 3 | -27.3%/-27.8%/-16.7% | -56.1%/-44.4%/-17.7% | -38.7%/+0.0%/-3.9% |
| hono-context | file | rawSum | 1 | -20.7%/-16.7%/+9.8% | -4.8%/-55.6%/+34.2% | +11.1%/-22.2%/+20.1% |
| hono-context | file | rawSum | 3 | -26.6%/+0.0%/-12.6% | -51.7%/-72.2%/-32.1% | -29.5%/-33.3%/-26.7% |
| query-client | symbol | uniform | 1 | +21.2%/-11.5%/+8.2% | -11.4%/-26.6%/+116.5% | +0.9%/+7.1%/-19.8% |
| query-client | symbol | uniform | 3 | +2.1%/-8.7%/-4.1% | -17.3%/-36.7%/+248.3% | -9.4%/+2.1%/-12.6% |
| query-client | symbol | rawSum | 1 | -12.2%/-12.3%/-18.0% | +9.2%/-22.1%/+187.7% | +5.8%/+5.3%/-1.4% |
| query-client | symbol | rawSum | 3 | +8.5%/-10.9%/+15.7% | -16.2%/-29.8%/+281.6% | +0.6%/-3.0%/-2.2% |
| query-client | file | uniform | 1 | -10.5%/-12.1%/-5.3% | -45.1%/-87.9%/-34.0% | +1.2%/+9.1%/+24.9% |
| query-client | file | uniform | 3 | -23.9%/-24.2%/-2.0% | -40.3%/-81.8%/-37.0% | -11.2%/-36.4%/-17.5% |
| query-client | file | rawSum | 1 | -24.9%/-36.4%/-16.4% | -28.3%/+15.2%/+8.9% | -5.5%/-6.1%/+19.3% |
| query-client | file | rawSum | 3 | -24.5%/-3.0%/-7.5% | -29.1%/-33.3%/-11.3% | +30.8%/+12.1%/+56.1% |

## Stage analysis (coordinate candidates, seed 1, Symbol): crossings / length / through / overlaps / area, displacement from previous stage

| graph | candidate | S1 simulation | S2 cards legalized | S3 groups contained | S4 final | S5 compacted |
|---|---|---|---|---|---|---|
| anchor-fixture | C4-Direct uniform seed1 | 119 / 30,932 / 10 / ov 1+2 / 4.4M / Δ0 | 119 / 30,932 / 10 / ov 1+2 / 4.4M / Δ0 | 225 / 43,274 / 10 / ov 0+0 / 5.7M / Δ593 | 225 / 43,477 / 10 / ov 0+0 / 5.9M / Δ13 | 218 / 35,631 / 24 / ov 0+0 / 3.8M / Δ468 |
| anchor-fixture | C4-Direct rawSum seed1 | 137 / 23,733 / 12 / ov 1+1 / 3.2M / Δ0 | 136 / 23,797 / 12 / ov 1+1 / 3.2M / Δ3 | 192 / 35,738 / 11 / ov 0+1 / 4.1M / Δ875 | 194 / 36,567 / 11 / ov 0+0 / 4.8M / Δ368 | 319 / 38,704 / 21 / ov 0+0 / 3.5M / Δ799 |
| anchor-fixture | C6 fCoSE seed1 | 178 / 47,941 / 2 / ov 0+0 / 6.2M / Δ0 | 178 / 47,941 / 2 / ov 0+0 / 6.2M / Δ0 | 177 / 47,494 / 2 / ov 0+0 / 6.3M / Δ1844 | 177 / 47,595 / 2 / ov 0+0 / 6.5M / Δ7 | 174 / 23,974 / 5 / ov 0+0 / 2.8M / Δ851 |
| anchor-fixture | C7 ELK layered RIGHT | 195 / 33,015 / 24 / ov 0+0 / 2.1M / Δ0 | 193 / 33,047 / 24 / ov 0+0 / 2.1M / Δ4 | 193 / 34,006 / 25 / ov 0+0 / 2.2M / Δ38 | 193 / 34,133 / 25 / ov 0+0 / 2.2M / Δ7 | 308 / 32,714 / 24 / ov 0+0 / 2.8M / Δ454 |
| demo-d1 | C4-Direct uniform seed1 | 119 / 38,784 / 29 / ov 9+4 / 9.6M / Δ0 | 119 / 38,784 / 29 / ov 9+4 / 9.6M / Δ0 | 126 / 56,790 / 12 / ov 0+0 / 15.2M / Δ670 | 126 / 56,790 / 12 / ov 0+0 / 15.2M / Δ0 | 175 / 47,479 / 15 / ov 0+0 / 6.9M / Δ1268 |
| demo-d1 | C4-Direct rawSum seed1 | 143 / 38,950 / 24 / ov 4+4 / 12.0M / Δ0 | 139 / 39,227 / 24 / ov 4+4 / 12.0M / Δ2 | 233 / 56,065 / 16 / ov 0+0 / 12.5M / Δ1199 | 233 / 56,065 / 16 / ov 0+0 / 12.5M / Δ0 | 230 / 56,357 / 20 / ov 0+0 / 8.1M / Δ1032 |
| demo-d1 | C6 fCoSE seed1 | 129 / 47,818 / 21 / ov 0+6 / 7.5M / Δ0 | 129 / 47,818 / 21 / ov 0+6 / 7.5M / Δ0 | 141 / 57,593 / 15 / ov 0+0 / 13.4M / Δ2377 | 141 / 57,593 / 15 / ov 0+0 / 13.4M / Δ0 | 144 / 48,588 / 20 / ov 0+0 / 8.3M / Δ665 |
| demo-d1 | C7 ELK layered RIGHT | 139 / 74,703 / 18 / ov 0+0 / 8.0M / Δ0 | 141 / 74,698 / 14 / ov 0+0 / 8.0M / Δ2 | 140 / 75,859 / 14 / ov 0+0 / 9.1M / Δ239 | 140 / 75,859 / 14 / ov 0+0 / 9.1M / Δ0 | 209 / 63,140 / 9 / ov 0+0 / 11.8M / Δ765 |
| demo-d2 | C4-Direct uniform seed1 | 352 / 73,986 / 36 / ov 1+5 / 23.0M / Δ0 | 347 / 74,020 / 36 / ov 1+5 / 23.0M / Δ3 | 396 / 88,484 / 22 / ov 0+0 / 27.5M / Δ1402 | 396 / 88,484 / 22 / ov 0+0 / 27.5M / Δ0 | 526 / 92,577 / 31 / ov 0+0 / 10.6M / Δ1188 |
| demo-d2 | C4-Direct rawSum seed1 | 390 / 57,318 / 38 / ov 4+9 / 15.5M / Δ0 | 390 / 57,318 / 38 / ov 4+9 / 15.5M / Δ0 | 433 / 87,154 / 31 / ov 0+1 / 15.4M / Δ1424 | 431 / 88,781 / 31 / ov 0+0 / 16.9M / Δ386 | 548 / 115,490 / 33 / ov 0+0 / 14.6M / Δ927 |
| demo-d2 | C6 fCoSE seed1 | 385 / 85,256 / 26 / ov 0+4 / 14.1M / Δ0 | 385 / 85,256 / 26 / ov 0+4 / 14.1M / Δ0 | 384 / 99,909 / 27 / ov 0+1 / 15.2M / Δ2745 | 387 / 100,994 / 26 / ov 0+0 / 16.3M / Δ270 | 543 / 100,224 / 32 / ov 0+0 / 9.6M / Δ685 |
| demo-d2 | C7 ELK layered RIGHT | 349 / 127,317 / 22 / ov 0+0 / 20.4M / Δ0 | 349 / 127,317 / 22 / ov 0+0 / 20.4M / Δ0 | 339 / 126,275 / 20 / ov 0+0 / 21.8M / Δ83 | 338 / 126,378 / 20 / ov 0+0 / 21.9M / Δ1 | 338 / 92,665 / 35 / ov 0+0 / 16.0M / Δ1062 |
| synthetic-650 | C4-Direct uniform seed1 | 143,767 / 26,320,859 / 829 / ov 14+100 / 3043.7M / Δ0 | 143,785 / 26,320,784 / 826 / ov 9+100 / 3043.7M / Δ2 | 221,908 / 51,491,749 / 611 / ov 0+0 / 5893.6M / Δ30101 | 221,908 / 51,491,749 / 611 / ov 0+0 / 5893.6M / Δ0 | 224,912 / 10,065,630 / 1147 / ov 0+0 / 232.7M / Δ45597 |
| synthetic-650 | C4-Direct rawSum seed1 | 158,772 / 40,921,012 / 611 / ov 2+80 / 5818.0M / Δ0 | 158,772 / 40,921,012 / 611 / ov 2+80 / 5818.0M / Δ0 | 207,280 / 55,804,038 / 516 / ov 0+0 / 7355.7M / Δ43206 | 207,280 / 55,804,038 / 516 / ov 0+0 / 7355.7M / Δ0 | 209,329 / 11,100,931 / 1103 / ov 0+0 / 247.3M / Δ48198 |
| synthetic-650 | C6 fCoSE seed1 | 199,584 / 3,786,848 / 1251 / ov 154+122 / 62.2M / Δ0 | 199,515 / 3,786,657 / 1251 / ov 148+122 / 62.2M / Δ2 | 194,812 / 14,185,744 / 1001 / ov 0+0 / 534.7M / Δ16410 | 194,812 / 14,185,744 / 1001 / ov 0+0 / 534.7M / Δ0 | 209,016 / 6,825,160 / 1191 / ov 0+0 / 102.8M / Δ10699 |
| synthetic-650 | C7 ELK layered RIGHT | 226,138 / 26,437,395 / 779 / ov 0+0 / 1004.0M / Δ0 | 226,138 / 26,437,395 / 779 / ov 0+0 / 1004.0M / Δ0 | 216,770 / 26,377,086 / 781 / ov 0+0 / 998.4M / Δ664 | 216,770 / 26,377,086 / 781 / ov 0+0 / 998.4M / Δ0 | 200,929 / 8,074,457 / 1143 / ov 0+0 / 153.8M / Δ17231 |
| hono-context | C4-Direct uniform seed1 | 18,991 / 5,903,154 / 411 / ov 16+16 / 1338.9M / Δ0 | 18,912 / 5,896,872 / 403 / ov 0+16 / 1338.9M / Δ15 | 33,672 / 7,134,274 / 403 / ov 0+2 / 2107.7M / Δ25752 | 23,019 / 8,079,148 / 402 / ov 0+0 / 2186.0M / Δ938 | 14,622 / 1,614,570 / 523 / ov 0+0 / 84.6M / Δ32420 |
| hono-context | C4-Direct rawSum seed1 | 17,006 / 6,030,043 / 413 / ov 23+15 / 1491.6M / Δ0 | 16,476 / 6,031,476 / 275 / ov 0+15 / 1491.6M / Δ19 | 24,022 / 9,900,696 / 446 / ov 0+2 / 2600.2M / Δ28835 | 12,829 / 6,456,327 / 319 / ov 0+0 / 2677.7M / Δ1206 | 12,919 / 1,339,846 / 401 / ov 0+0 / 88.1M / Δ37054 |
| hono-context | C6 fCoSE seed1 | 20,777 / 3,770,103 / 420 / ov 25+19 / 154.7M / Δ0 | 20,651 / 3,768,411 / 396 / ov 5+19 / 154.7M / Δ17 | 21,808 / 4,208,526 / 422 / ov 0+1 / 249.2M / Δ11502 | 21,300 / 4,187,946 / 422 / ov 0+0 / 249.2M / Δ4 | 25,505 / 2,390,051 / 509 / ov 0+0 / 70.1M / Δ6117 |
| hono-context | C7 ELK layered RIGHT | 10,512 / 2,823,953 / 400 / ov 0+0 / 108.9M / Δ0 | 10,502 / 2,826,780 / 351 / ov 0+0 / 108.9M / Δ4 | 9,899 / 2,741,600 / 312 / ov 0+0 / 109.9M / Δ376 | 9,898 / 2,746,023 / 312 / ov 0+0 / 110.8M / Δ1 | 26,696 / 2,282,747 / 550 / ov 0+0 / 58.6M / Δ3068 |
| vite-server | C6 fCoSE seed1 | 999,312 / 16,500,274 / 4412 / ov 359+294 / 349.1M / Δ0 | 996,104 / 16,505,676 / 4354 / ov 245+296 / 350.9M / Δ22 | 1,241,233 / 41,423,374 / 3755 / ov 35+106 / 1174.7M / Δ21849 | 1,313,736 / 66,780,442 / 3512 / ov 0+0 / 2214.4M / Δ14754 | 1,464,394 / 38,308,064 / 3992 / ov 0+0 / 648.4M / Δ20998 |
| query-client | C4-Direct uniform seed1 | 35,460 / 4,337,736 / 496 / ov 36+20 / 1622.8M / Δ0 | 35,516 / 4,340,302 / 479 / ov 1+20 / 1622.8M / Δ18 | 35,880 / 9,071,134 / 395 / ov 0+1 / 2625.7M / Δ14628 | 35,892 / 9,079,300 / 395 / ov 0+0 / 2663.6M / Δ683 | 39,351 / 2,277,551 / 637 / ov 0+0 / 93.6M / Δ27918 |
| query-client | C4-Direct rawSum seed1 | 38,596 / 5,835,459 / 575 / ov 64+22 / 1591.5M / Δ0 | 38,780 / 5,837,809 / 574 / ov 14+22 / 1591.5M / Δ30 | 36,565 / 9,856,989 / 440 / ov 0+1 / 2163.8M / Δ12814 | 36,395 / 9,946,623 / 438 / ov 0+0 / 2184.2M / Δ85 | 43,655 / 2,548,632 / 605 / ov 0+0 / 87.6M / Δ26668 |
| query-client | C6 fCoSE seed1 | 38,247 / 1,788,764 / 686 / ov 96+34 / 87.0M / Δ0 | 38,562 / 1,814,096 / 673 / ov 22+34 / 87.8M / Δ90 | 40,149 / 2,446,888 / 597 / ov 0+1 / 122.6M / Δ7926 | 40,446 / 2,471,162 / 594 / ov 0+0 / 130.4M / Δ729 | 44,139 / 1,906,364 / 671 / ov 0+0 / 53.8M / Δ3297 |
| query-client | C7 ELK layered RIGHT | 39,481 / 3,650,676 / 509 / ov 0+0 / 171.1M / Δ0 | 39,537 / 3,651,479 / 506 / ov 0+0 / 171.1M / Δ2 | 39,406 / 3,654,116 / 517 / ov 0+0 / 172.6M / Δ105 | 39,407 / 3,654,290 / 517 / ov 0+0 / 172.9M / Δ0 | 36,601 / 2,057,894 / 598 / ov 0+0 / 67.4M / Δ4247 |

## Seeds: crossings change vs C0 — best / median / worst / stdev (pp) over seeds; reproducibility

| graph | level | candidate | n | best | median | worst | stdev |
|---|---|---|---|---|---|---|---|
| anchor-fixture | symbol | C4-Order uniform | 5 | -51.6% | -51.6% | -51.6% | 0.0 |
| anchor-fixture | symbol | C4-Order rawSum | 5 | -53.7% | -49.4% | -45.3% | 3.4 |
| anchor-fixture | symbol | C4-Direct uniform | 5 | -31.4% | -30.7% | -30.1% | 0.4 |
| anchor-fixture | symbol | C4-Direct+compact uniform | 5 | -32.3% | -32.3% | -32.3% | 0.0 |
| anchor-fixture | symbol | C4-Direct rawSum | 5 | -40.7% | -39.4% | +6.2% | 18.8 |
| anchor-fixture | symbol | C4-Direct+compact rawSum | 5 | -41.3% | -9.6% | +15.5% | 20.1 |
| anchor-fixture | symbol | C6 fCoSE | 5 | -45.0% | -41.6% | -18.6% | 9.8 |
| anchor-fixture | symbol | C6 fCoSE+compact | 5 | -47.2% | -46.0% | -18.0% | 11.4 |
| anchor-fixture | file | C4-Order uniform | 3 | +0.0% | +0.0% | +0.0% | 0.0 |
| anchor-fixture | file | C4-Order rawSum | 3 | +0.0% | +0.0% | +59.1% | 27.9 |
| anchor-fixture | file | C4-Direct uniform | 3 | +13.6% | +13.6% | +27.3% | 6.4 |
| anchor-fixture | file | C4-Direct+compact uniform | 3 | +9.1% | +9.1% | +9.1% | 0.0 |
| anchor-fixture | file | C4-Direct rawSum | 3 | +68.2% | +77.3% | +81.8% | 5.7 |
| anchor-fixture | file | C4-Direct+compact rawSum | 3 | +59.1% | +63.6% | +63.6% | 2.1 |
| anchor-fixture | file | C6 fCoSE | 3 | -13.6% | -4.5% | +31.8% | 19.6 |
| anchor-fixture | file | C6 fCoSE+compact | 3 | +0.0% | +13.6% | +18.2% | 7.7 |
| demo-d1 | symbol | C4-Order uniform | 5 | +60.1% | +60.1% | +70.3% | 4.1 |
| demo-d1 | symbol | C4-Order rawSum | 5 | +11.6% | +18.8% | +97.1% | 31.9 |
| demo-d1 | symbol | C4-Direct uniform | 5 | -11.6% | -8.7% | +25.4% | 14.0 |
| demo-d1 | symbol | C4-Direct+compact uniform | 5 | +26.1% | +26.8% | +96.4% | 28.0 |
| demo-d1 | symbol | C4-Direct rawSum | 5 | -21.7% | +33.3% | +68.8% | 30.4 |
| demo-d1 | symbol | C4-Direct+compact rawSum | 5 | -8.7% | +42.8% | +101.4% | 42.5 |
| demo-d1 | symbol | C6 fCoSE | 5 | +2.2% | +85.5% | +204.3% | 66.0 |
| demo-d1 | symbol | C6 fCoSE+compact | 5 | +4.3% | +102.9% | +153.6% | 52.0 |
| demo-d1 | file | C4-Order uniform | 3 | -1.3% | -1.3% | +60.8% | 29.2 |
| demo-d1 | file | C4-Order rawSum | 3 | -21.5% | -5.1% | +0.0% | 9.2 |
| demo-d1 | file | C4-Direct uniform | 3 | +11.4% | +13.9% | +15.2% | 1.6 |
| demo-d1 | file | C4-Direct+compact uniform | 3 | -6.3% | -6.3% | +41.8% | 22.7 |
| demo-d1 | file | C4-Direct rawSum | 3 | -24.1% | -8.9% | +10.1% | 14.0 |
| demo-d1 | file | C4-Direct+compact rawSum | 3 | +5.1% | +22.8% | +41.8% | 15.0 |
| demo-d1 | file | C6 fCoSE | 3 | -22.8% | +12.7% | +20.3% | 18.8 |
| demo-d1 | file | C6 fCoSE+compact | 3 | -11.4% | +11.4% | +36.7% | 19.6 |
| demo-d2 | symbol | C4-Order uniform | 5 | -3.7% | +7.9% | +7.9% | 5.7 |
| demo-d2 | symbol | C4-Order rawSum | 5 | -3.2% | -3.2% | -3.2% | 0.0 |
| demo-d2 | symbol | C4-Direct uniform | 5 | -32.7% | -12.5% | -8.1% | 9.5 |
| demo-d2 | symbol | C4-Direct+compact uniform | 5 | -34.3% | +12.1% | +22.7% | 23.8 |
| demo-d2 | symbol | C4-Direct rawSum | 5 | -41.1% | -10.0% | +0.0% | 15.9 |
| demo-d2 | symbol | C4-Direct+compact rawSum | 5 | -38.1% | +5.1% | +27.1% | 26.6 |
| demo-d2 | symbol | C6 fCoSE | 5 | -35.0% | -0.2% | +13.5% | 17.4 |
| demo-d2 | symbol | C6 fCoSE+compact | 5 | -22.0% | -3.0% | +27.4% | 19.5 |
| demo-d2 | file | C4-Order uniform | 3 | -5.6% | +6.8% | +6.8% | 5.9 |
| demo-d2 | file | C4-Order rawSum | 3 | -50.8% | -13.0% | -1.1% | 21.2 |
| demo-d2 | file | C4-Direct uniform | 3 | -47.5% | -22.0% | -11.9% | 15.0 |
| demo-d2 | file | C4-Direct+compact uniform | 3 | -35.6% | -31.6% | +10.2% | 20.7 |
| demo-d2 | file | C4-Direct rawSum | 3 | -50.3% | -44.6% | -1.7% | 21.7 |
| demo-d2 | file | C4-Direct+compact rawSum | 3 | +0.6% | +10.7% | +37.3% | 15.5 |
| demo-d2 | file | C6 fCoSE | 3 | +1.1% | +5.1% | +11.9% | 4.4 |
| demo-d2 | file | C6 fCoSE+compact | 3 | -14.7% | -3.4% | +4.5% | 7.9 |
| synthetic-650 | symbol | C4-Order uniform | 3 | -1.7% | -0.1% | +0.9% | 1.1 |
| synthetic-650 | symbol | C4-Order rawSum | 3 | -14.7% | -11.8% | -10.4% | 1.8 |
| synthetic-650 | symbol | C4-Direct uniform | 3 | -7.4% | +0.8% | +1.4% | 4.0 |
| synthetic-650 | symbol | C4-Direct+compact uniform | 3 | +1.6% | +2.8% | +3.7% | 0.9 |
| synthetic-650 | symbol | C4-Direct rawSum | 3 | -13.2% | -5.2% | -3.9% | 4.1 |
| synthetic-650 | symbol | C4-Direct+compact rawSum | 3 | -12.4% | -11.1% | -4.3% | 3.6 |
| synthetic-650 | symbol | C6 fCoSE | 3 | -16.0% | -10.9% | -5.1% | 4.4 |
| synthetic-650 | symbol | C6 fCoSE+compact | 3 | -7.9% | -4.4% | -1.1% | 2.8 |
| synthetic-650 | file | C4-Order uniform | 3 | -1.7% | -0.8% | -0.8% | 0.4 |
| synthetic-650 | file | C4-Order rawSum | 3 | -6.3% | -2.0% | -0.6% | 2.4 |
| synthetic-650 | file | C4-Direct uniform | 3 | +0.8% | +5.2% | +11.0% | 4.2 |
| synthetic-650 | file | C4-Direct+compact uniform | 3 | -0.4% | +1.3% | +6.3% | 2.8 |
| synthetic-650 | file | C4-Direct rawSum | 3 | -3.2% | -1.4% | +4.4% | 3.2 |
| synthetic-650 | file | C4-Direct+compact rawSum | 3 | -11.1% | -6.8% | -5.8% | 2.3 |
| synthetic-650 | file | C6 fCoSE | 3 | +4.1% | +9.1% | +16.3% | 5.0 |
| synthetic-650 | file | C6 fCoSE+compact | 3 | +0.9% | +7.7% | +17.5% | 6.8 |
| hono-context | symbol | C4-Order uniform | 5 | -9.1% | +64.9% | +65.8% | 29.2 |
| hono-context | symbol | C4-Order rawSum | 5 | -22.7% | -17.8% | +68.7% | 34.8 |
| hono-context | symbol | C4-Direct uniform | 5 | -30.4% | +22.6% | +44.0% | 30.2 |
| hono-context | symbol | C4-Direct+compact uniform | 5 | -28.8% | +3.0% | +27.2% | 21.0 |
| hono-context | symbol | C4-Direct rawSum | 5 | -19.7% | +1.5% | +73.2% | 33.4 |
| hono-context | symbol | C4-Direct+compact rawSum | 5 | -23.3% | -16.5% | +83.0% | 46.3 |
| hono-context | symbol | C6 fCoSE | 5 | +7.0% | +33.3% | +191.5% | 76.9 |
| hono-context | symbol | C6 fCoSE+compact | 5 | +57.4% | +74.7% | +217.7% | 60.6 |
| hono-context | file | C4-Order uniform | 3 | -27.3% | -27.3% | -22.5% | 2.3 |
| hono-context | file | C4-Order rawSum | 3 | -26.6% | -22.9% | +12.9% | 17.8 |
| hono-context | file | C4-Direct uniform | 3 | -56.1% | -53.1% | -44.3% | 5.0 |
| hono-context | file | C4-Direct+compact uniform | 3 | -46.1% | -38.7% | -38.7% | 3.5 |
| hono-context | file | C4-Direct rawSum | 3 | -51.7% | -43.2% | -23.6% | 11.7 |
| hono-context | file | C4-Direct+compact rawSum | 3 | -45.4% | -40.2% | -29.5% | 6.6 |
| hono-context | file | C6 fCoSE | 3 | -55.0% | -53.9% | -32.8% | 10.2 |
| hono-context | file | C6 fCoSE+compact | 3 | -48.3% | -27.3% | -25.8% | 10.3 |
| vite-server | symbol | C4-Order uniform | 3 | -0.6% | +2.4% | +3.6% | 1.7 |
| vite-server | symbol | C4-Order rawSum | 3 | +2.9% | +5.9% | +13.3% | 4.3 |
| vite-server | symbol | C6 fCoSE | 3 | -15.8% | -12.9% | -8.5% | 3.0 |
| vite-server | symbol | C6 fCoSE+compact | 3 | -6.1% | +2.5% | +8.7% | 6.1 |
| vite-server | file | C4-Order uniform | 3 | +2.8% | +4.7% | +15.3% | 5.5 |
| vite-server | file | C4-Order rawSum | 3 | +2.0% | +3.5% | +10.0% | 3.5 |
| vite-server | file | C6 fCoSE | 3 | -2.6% | +3.7% | +17.5% | 8.4 |
| vite-server | file | C6 fCoSE+compact | 3 | +1.3% | +4.7% | +13.5% | 5.1 |
| query-client | symbol | C4-Order uniform | 5 | -3.4% | +3.4% | +16.4% | 6.5 |
| query-client | symbol | C4-Order rawSum | 5 | -6.4% | +7.8% | +15.4% | 7.9 |
| query-client | symbol | C4-Direct uniform | 5 | -23.9% | -18.4% | -0.3% | 8.5 |
| query-client | symbol | C4-Direct+compact uniform | 5 | -23.4% | -9.4% | +1.2% | 8.7 |
| query-client | symbol | C4-Direct rawSum | 5 | -16.2% | +13.4% | +30.6% | 15.6 |
| query-client | symbol | C4-Direct+compact rawSum | 5 | -5.4% | +29.0% | +35.0% | 16.7 |
| query-client | symbol | C6 fCoSE | 5 | -14.1% | -10.1% | -5.8% | 3.0 |
| query-client | symbol | C6 fCoSE+compact | 5 | -0.2% | +12.7% | +25.1% | 9.9 |
| query-client | file | C4-Order uniform | 3 | -37.1% | -25.0% | -23.9% | 6.0 |
| query-client | file | C4-Order rawSum | 3 | -37.6% | -33.4% | -24.5% | 5.5 |
| query-client | file | C4-Direct uniform | 3 | -41.4% | -40.3% | -34.3% | 3.1 |
| query-client | file | C4-Direct+compact uniform | 3 | -11.2% | +0.2% | +36.9% | 20.5 |
| query-client | file | C4-Direct rawSum | 3 | -39.9% | -29.1% | -11.2% | 11.8 |
| query-client | file | C4-Direct+compact rawSum | 3 | +17.4% | +18.3% | +30.8% | 6.1 |
| query-client | file | C6 fCoSE | 3 | -38.0% | -34.8% | -34.8% | 1.5 |
| query-client | file | C6 fCoSE+compact | 3 | -22.7% | +7.7% | +7.7% | 14.3 |
- anchor-fixture symbol C6 reproducibility seed1 x2: max position delta 0 px
- anchor-fixture file C6 reproducibility seed1 x2: max position delta 0 px
- anchor-fixture symbol C7 reproducibility x2: max position delta 0 px
- anchor-fixture file C7 reproducibility x2: max position delta 0 px
- demo-d1 symbol C6 reproducibility seed1 x2: max position delta 0 px
- demo-d1 file C6 reproducibility seed1 x2: max position delta 0 px
- demo-d1 symbol C7 reproducibility x2: max position delta 0 px
- demo-d1 file C7 reproducibility x2: max position delta 0 px
- demo-d2 symbol C6 reproducibility seed1 x2: max position delta 0 px
- demo-d2 file C6 reproducibility seed1 x2: max position delta 0 px
- demo-d2 symbol C7 reproducibility x2: max position delta 0 px
- demo-d2 file C7 reproducibility x2: max position delta 0 px
- hono-context symbol C6 reproducibility seed1 x2: max position delta 0 px
- hono-context file C6 reproducibility seed1 x2: max position delta 0 px
- hono-context symbol C7 reproducibility x2: max position delta 0 px
- hono-context file C7 reproducibility x2: max position delta 0 px
- query-client symbol C6 reproducibility seed1 x2: max position delta 0 px
- query-client file C6 reproducibility seed1 x2: max position delta 0 px
- query-client symbol C7 reproducibility x2: max position delta 0 px
- query-client file C7 reproducibility x2: max position delta 0 px
- synthetic-650 symbol C6 reproducibility seed1 x2: max position delta 0 px
- synthetic-650 file C6 reproducibility seed1 x2: max position delta 0 px
- synthetic-650 symbol C7 reproducibility x2: max position delta 0 px
- synthetic-650 file C7 reproducibility x2: max position delta 0 px
- vite-server symbol C6 reproducibility seed1 x2: max position delta 0 px
- vite-server file C6 reproducibility seed1 x2: max position delta 0 px

## Weight factorial (C4-Direct+compact, Symbol, 3 seeds): mean change vs C0 (crossings / through / length)

| configuration | anchor-fixture | demo-d1 | demo-d2 | synthetic-650 | hono-context | query-client |
|---|---|---|---|---|---|---|
| log · balanced | -20 / +69 / -12 | +7 / -21 / -23 | -13 / +33 / -9 | -5 / +6 / +73 | -8 / -1 / -19 | +10 / +6 / -2 |
| log · calls | -19 / +71 / -11 | +67 / -19 / +0 | -4 / -6 / -9 | +3 / +5 / +75 | +29 / +16 / -16 | -6 / +2 / -7 |
| log · dataflow | -19 / +60 / -13 | +83 / -42 / -21 | +4 / +14 / -6 | +6 / +7 / +81 | +14 / +5 / -23 | -16 / -1 / -7 |
| log · uniform | -32 / +71 / -12 | +50 / -23 / -20 | +3 / +10 / -6 | +3 / +7 / +61 | -4 / +15 / -20 | -18 / -1 / -17 |
| log +degNorm · balanced | -38 / -21 / -28 | -25 / -26 / -36 | -52 / +7 / -32 | +12 / -7 / +230 | -6 / -20 / +49 | -22 / -13 / -5 |
| log +degNorm · calls | -28 / -7 / -23 | -20 / -32 / -36 | -48 / +7 / -31 | +12 / -6 / +229 | -4 / +5 / +12 | -29 / -16 / -7 |
| log +degNorm · dataflow | -28 / -7 / -23 | -23 / -21 / -40 | -52 / +7 / -33 | +12 / -7 / +232 | +49 / -22 / +111 | -35 / -19 / -4 |
| log +degNorm · uniform | -38 / -14 / -23 | -23 / -26 / -34 | -51 / +22 / -29 | +9 / -4 / +185 | -2 / -21 / +31 | -34 / -14 / -10 |
| pair · balanced | -4 / +48 / -13 | +38 / +5 / -18 | +9 / +19 / +3 | -2 / +5 / +84 | +32 / -3 / -16 | -6 / -0 / -12 |
| pair · calls | -16 / +57 / -11 | +21 / -16 / -7 | -16 / +20 / -15 | -4 / +4 / +95 | +27 / -2 / -23 | -2 / -2 / -13 |
| pair · dataflow | -21 / +57 / -11 | -10 / -21 / -35 | +2 / +6 / -8 | -2 / +5 / +78 | -3 / +6 / -32 | -7 / -0 / -16 |
| pair · uniform | -27 / -7 / -35 | +12 / +5 / -21 | +15 / +20 / +4 | +0 / +5 / +69 | +28 / +13 / -16 | -15 / +2 / -22 |
| pair +degNorm · balanced | -36 / -21 / -24 | -27 / -32 / -35 | -43 / +33 / -25 | +13 / -8 / +279 | +3 / +3 / +102 | -22 / -8 / +27 |
| pair +degNorm · calls | -34 / -21 / -24 | -27 / -53 / -38 | -50 / +4 / -31 | +13 / -7 / +267 | -24 / -32 / +104 | -25 / -16 / +35 |
| pair +degNorm · dataflow | -35 / -29 / -24 | -12 / +5 / -33 | -21 / -4 / -19 | +13 / -8 / +279 | +5 / -8 / +95 | -23 / -11 / +32 |
| pair +degNorm · uniform | -37 / -21 / -24 | -17 / +0 / -29 | -16 / +19 / -18 | +14 / -11 / +286 | +1 / +9 / +120 | -23 / -6 / +20 |
| sum · balanced | -7 / +67 / -15 | +66 / +9 / -1 | +3 / +20 / +1 | -10 / +5 / +89 | +34 / +4 / +9 | +10 / +4 / -8 |
| sum · calls | +14 / +67 / -14 | +104 / -4 / -20 | -11 / +17 / +6 | -8 / +6 / +91 | +36 / +15 / +11 | +8 / +3 / +3 |
| sum · dataflow | -14 / +57 / -7 | +93 / +16 / -9 | -4 / +14 / +9 | -14 / +7 / +102 | +2 / +1 / -0 | +15 / +6 / -2 |
| sum · uniform | -5 / +48 / -9 | +54 / -7 / -9 | -15 / +23 / +1 | -9 / +4 / +82 | +43 / +5 / +9 | +20 / +2 / +1 |
| sum +degNorm · balanced | -22 / +12 / -29 | +11 / +5 / -6 | -36 / -4 / -22 | -15 / -1 / +88 | -13 / +7 / -36 | -26 / -12 / -28 |
| sum +degNorm · calls | -22 / +12 / -28 | +7 / -42 / -30 | -15 / +11 / -5 | -15 / -1 / +88 | -19 / +10 / -32 | -26 / -8 / -24 |
| sum +degNorm · dataflow | -22 / +12 / -29 | +25 / -32 / -17 | +12 / +12 / +10 | -15 / -1 / +87 | -11 / -6 / -28 | -16 / -11 / -22 |
| sum +degNorm · uniform | -19 / -7 / -28 | +18 / -21 / -23 | +7 / +7 / -9 | -15 / -1 / +75 | -15 / +12 / -39 | -19 / -9 / -24 |
| sum cap2 · uniform | +6 / +31 / -2 | -4 / +21 / -32 | +4 / +28 / -1 | -7 / +5 / +81 | +63 / +16 / +7 | +10 / +7 / +6 |
| sum cap4 · uniform | -5 / +57 / -15 | +21 / -26 / -19 | -6 / +15 / -2 | -6 / +7 / +73 | +52 / +9 / +5 | +10 / +2 / -10 |

### Main effects (mean crossings change vs C0, averaged over the other factors and seeds)

- **multiplicity** — log: anchor -28, demo +14, demo -27, synthetic +6, hono +9, query -19 · pair: anchor -26, demo -3, demo -15, synthetic +6, hono +9, query -15 · sum: anchor -12, demo +47, demo -8, synthetic -13, hono +7, query -4 · sum cap2:  · sum cap4: 
- **degree normalization** — False: anchor -14, demo +49, demo -2, synthetic -4, hono +19, query -1 · True: anchor -30, demo -10, demo -30, synthetic +3, hono -3, query -25
- **semantic weights** — uniform: anchor -26, demo +15, demo -10, synthetic +0, hono +8, query -15 · calls: anchor -18, demo +25, demo -24, synthetic +0, hono +8, query -13 · dataflow: anchor -23, demo +26, demo -10, synthetic -0, hono +9, query -14 · balanced: anchor -21, demo +12, demo -22, synthetic -1, hono +7, query -9

## C8 guarded selection (rule in the file header; cost includes every evaluated candidate)

| graph | level | pool | chosen | crossings | through | length | area | cost ms (layout) |
|---|---|---|---|---|---|---|---|---|
| anchor-fixture | symbol | F-full (24) | C6 fCoSE+compact seed3 | -45.7% | -64.3% | -38.2% | -18.5% | 439 |
| anchor-fixture | symbol | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 263 |
| anchor-fixture | file | F-full (16) | C6 fCoSE+compact seed3 | +0.0% | -100.0% | -8.9% | +7.3% | 48 |
| anchor-fixture | file | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 23 |
| demo-d1 | symbol | F-full (24) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 596 |
| demo-d1 | symbol | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 297 |
| demo-d1 | file | F-full (16) | C6 fCoSE+compact seed2 | -11.4% | -50.0% | -25.7% | +7.2% | 114 |
| demo-d1 | file | F-lite (3) | C5-lite guarded (global) (C5-lite) | -7.6% | -16.7% | -26.7% | +0.0% | 60 |
| demo-d2 | symbol | F-full (24) | C4-Direct+compact uniform seed3 | -34.3% | +0.0% | -26.9% | +12.9% | 745 |
| demo-d2 | symbol | F-lite (3) | C5-lite guarded (global) (C5-lite) | -29.9% | +0.0% | +0.4% | +9.5% | 379 |
| demo-d2 | file | F-full (16) | C4-Direct+compact uniform seed1 | -35.6% | -11.1% | +0.8% | +8.4% | 152 |
| demo-d2 | file | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 77 |
| synthetic-650 | symbol | F-full (16) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 6,786 |
| synthetic-650 | symbol | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 4,229 |
| synthetic-650 | file | F-full (16) | C5-lite guarded (global) (C5-lite) | -9.5% | -7.7% | -3.5% | -9.8% | 4,331 |
| synthetic-650 | file | F-lite (3) | C5-lite guarded (global) (C5-lite) | -9.5% | -7.7% | -3.5% | -9.8% | 3,223 |
| hono-context | symbol | F-full (24) | C5-lite guarded (global) (B card order only) | -11.4% | -25.2% | -5.1% | -6.8% | 4,620 |
| hono-context | symbol | F-lite (3) | C5-lite guarded (global) (B card order only) | -11.4% | -25.2% | -5.1% | -6.8% | 1,516 |
| hono-context | file | F-full (16) | C6 fCoSE seed1 | -55.0% | -66.7% | -29.9% | +22.8% | 178 |
| hono-context | file | F-lite (3) | C5-lite guarded (global) (C5-lite) | -1.1% | -38.9% | -12.9% | -3.7% | 85 |
| vite-server | symbol | F-full (8) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 32,388 |
| vite-server | symbol | F-lite (2) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 2,074 |
| vite-server | file | F-full (8) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 3,337 |
| vite-server | file | F-lite (2) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 974 |
| query-client | symbol | F-full (24) | C5-lite guarded (global) (C5-lite) | -9.3% | -10.7% | -12.7% | +23.6% | 9,027 |
| query-client | symbol | F-lite (3) | C5-lite guarded (global) (C5-lite) | -9.3% | -10.7% | -12.7% | +23.6% | 1,662 |
| query-client | file | F-full (16) | C5-lite guarded (global) (C5-lite) | -33.8% | -3.0% | -26.5% | +0.0% | 232 |
| query-client | file | F-lite (3) | C5-lite guarded (global) (C5-lite) | -33.8% | -3.0% | -26.5% | +0.0% | 111 |

### C8 sensitivity (POST-HOC, added after the results): Symbol min-gap gate with 0.5 px tolerance

The compacted candidates end at a min card gap of 31.99 px (float residue of legalize), so the pre-declared gate (>= 32) rejects them by 0.01 px. This table only relaxes that gate to >= 31.5 px; everything else is unchanged. The pre-declared table above stays the primary result.

| graph | level | pool | chosen | crossings | through | length | area | cost ms (layout) |
|---|---|---|---|---|---|---|---|---|
| anchor-fixture | symbol | F-full (24) | C6 fCoSE+compact seed5 | -47.2% | -7.1% | -26.0% | -16.2% | 439 |
| anchor-fixture | symbol | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 263 |
| anchor-fixture | file | F-full (16) | C6 fCoSE+compact seed3 | +0.0% | -100.0% | -8.9% | +7.3% | 48 |
| anchor-fixture | file | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 23 |
| demo-d1 | symbol | F-full (24) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 596 |
| demo-d1 | symbol | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 297 |
| demo-d1 | file | F-full (16) | C6 fCoSE+compact seed2 | -11.4% | -50.0% | -25.7% | +7.2% | 114 |
| demo-d1 | file | F-lite (3) | C5-lite guarded (global) (C5-lite) | -7.6% | -16.7% | -26.7% | +0.0% | 60 |
| demo-d2 | symbol | F-full (24) | C4-Direct+compact uniform seed3 | -34.3% | +0.0% | -26.9% | +12.9% | 745 |
| demo-d2 | symbol | F-lite (3) | C5-lite guarded (global) (C5-lite) | -29.9% | +0.0% | +0.4% | +9.5% | 379 |
| demo-d2 | file | F-full (16) | C4-Direct+compact uniform seed1 | -35.6% | -11.1% | +0.8% | +8.4% | 152 |
| demo-d2 | file | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 77 |
| synthetic-650 | symbol | F-full (16) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 6,786 |
| synthetic-650 | symbol | F-lite (3) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 4,229 |
| synthetic-650 | file | F-full (16) | C5-lite guarded (global) (C5-lite) | -9.5% | -7.7% | -3.5% | -9.8% | 4,331 |
| synthetic-650 | file | F-lite (3) | C5-lite guarded (global) (C5-lite) | -9.5% | -7.7% | -3.5% | -9.8% | 3,223 |
| hono-context | symbol | F-full (24) | C5-lite guarded (global) (B card order only) | -11.4% | -25.2% | -5.1% | -6.8% | 4,620 |
| hono-context | symbol | F-lite (3) | C5-lite guarded (global) (B card order only) | -11.4% | -25.2% | -5.1% | -6.8% | 1,516 |
| hono-context | file | F-full (16) | C6 fCoSE seed1 | -55.0% | -66.7% | -29.9% | +22.8% | 178 |
| hono-context | file | F-lite (3) | C5-lite guarded (global) (C5-lite) | -1.1% | -38.9% | -12.9% | -3.7% | 85 |
| vite-server | symbol | F-full (8) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 32,388 |
| vite-server | symbol | F-lite (2) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 2,074 |
| vite-server | file | F-full (8) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 3,337 |
| vite-server | file | F-lite (2) | C0 baseline | +0.0% | +0.0% | +0.0% | +0.0% | 974 |
| query-client | symbol | F-full (24) | C4-Direct+compact uniform seed2 | -19.9% | -5.4% | -23.1% | +22.5% | 9,027 |
| query-client | symbol | F-lite (3) | C7 ELK layered RIGHT +compact | -15.7% | -4.2% | -21.1% | -7.0% | 1,662 |
| query-client | file | F-full (16) | C5-lite guarded (global) (C5-lite) | -33.8% | -3.0% | -26.5% | +0.0% | 232 |
| query-client | file | F-lite (3) | C5-lite guarded (global) (C5-lite) | -33.8% | -3.0% | -26.5% | +0.0% | 111 |

## Pareto front per graph (Symbol; seed-1 / deterministic variants; minimise crossings, through, length, bends, area)

- **anchor-fixture**: C0 baseline; C4-Direct rawSum seed1; C4-Direct uniform seed1; C4-Order rawSum seed1; C5-lite guarded (global); C6 fCoSE seed1; C6 fCoSE+compact seed1; C7 ELK layered DOWN; C7 ELK layered DOWN +compact; C7 ELK layered RIGHT; C7 ELK layered RIGHT +compact; C7 ELK layered RIGHT no model order; C7 ELK layered RIGHT no model order +compact
- **demo-d1**: B card order only; C0 baseline; C4-Direct uniform seed1; C4-Direct+compact uniform seed1; C4-Order rawSum seed1; C4-Order uniform seed1; C5-lite (local guard); C5-lite guarded (global); C6 fCoSE seed1; C6 fCoSE+compact seed1; C7 ELK layered RIGHT; C7 ELK layered RIGHT +compact; C7 ELK layered RIGHT no model order; C7 ELK layered RIGHT no model order +compact
- **demo-d2**: B card order only; C0 baseline; C4-Direct uniform seed1; C4-Direct+compact uniform seed1; C4-Order rawSum seed1; C4-Order uniform seed1; C5-lite (local guard); C5-lite guarded (global); C6 fCoSE seed1; C6 fCoSE+compact seed1; C7 ELK layered DOWN +compact; C7 ELK layered RIGHT; C7 ELK layered RIGHT no model order
- **synthetic-650**: B card order only; C0 baseline; C4-Direct rawSum seed1; C4-Direct uniform seed1; C4-Direct+compact rawSum seed1; C4-Order rawSum seed1; C5-lite (local guard); C5-lite guarded (global); C6 fCoSE seed1; C6 fCoSE+compact seed1; C7 ELK layered DOWN; C7 ELK layered DOWN +compact; C7 ELK layered RIGHT; C7 ELK layered RIGHT +compact; C7 ELK layered RIGHT no model order; C7 ELK layered RIGHT no model order +compact
- **hono-context**: B card order only; C0 baseline; C4-Direct+compact rawSum seed1; C4-Direct+compact uniform seed1; C4-Order rawSum seed1; C4-Order uniform seed1; C5-lite (local guard); C5-lite guarded (global); C7 ELK layered DOWN +compact; C7 ELK layered RIGHT; C7 ELK layered RIGHT +compact; C7 ELK layered RIGHT no model order; C7 ELK layered RIGHT no model order +compact
- **vite-server**: B card order only; C0 baseline; C4-Order rawSum seed1; C5-lite (local guard); C5-lite guarded (global); C6 fCoSE seed1; C6 fCoSE+compact seed1
- **query-client**: B card order only; C0 baseline; C4-Direct rawSum seed1; C4-Direct uniform seed1; C4-Order rawSum seed1; C4-Order uniform seed1; C5-lite (local guard); C5-lite guarded (global); C6 fCoSE+compact seed1; C7 ELK layered DOWN; C7 ELK layered DOWN +compact; C7 ELK layered RIGHT; C7 ELK layered RIGHT +compact; C7 ELK layered RIGHT no model order; C7 ELK layered RIGHT no model order +compact

## Peak RSS per (graph, family) process (MB) and slowest layout (ms)

| graph | c0 | c5lite | c4order | c4direct | wfact | c6 | c7 |
|---|---|---|---|---|---|---|---|
| anchor-fixture | 73 MB / 0 ms | 73 MB / 10 ms | 97 MB / 60 ms | 163 MB / 10 ms | 112 MB / 11 ms | 133 MB / 71 ms | 154 MB / 253 ms |
| demo-d1 | 73 MB / 0 ms | 77 MB / 15 ms | 111 MB / 102 ms | 172 MB / 17 ms | 166 MB / 18 ms | 167 MB / 97 ms | 177 MB / 282 ms |
| demo-d2 | 73 MB / 0 ms | 88 MB / 20 ms | 169 MB / 165 ms | 263 MB / 23 ms | 231 MB / 26 ms | 226 MB / 116 ms | 265 MB / 359 ms |
| synthetic-650 | 364 MB / 0 ms | 440 MB / 307 ms | 571 MB / 7,004 ms | 2070 MB / 344 ms | 1171 MB / 344 ms | 822 MB / 647 ms | 1888 MB / 3,922 ms |
| hono-context | 153 MB / 0 ms | 251 MB / 108 ms | 368 MB / 1,917 ms | 670 MB / 271 ms | 386 MB / 266 ms | 425 MB / 507 ms | 473 MB / 1,408 ms |
| vite-server | 984 MB / 0 ms | 1501 MB / 2,074 ms | 1801 MB / 77,623 ms | — | — | 2081 MB / 12,643 ms | — |
| query-client | 280 MB / 0 ms | 294 MB / 204 ms | 500 MB / 8,667 ms | 949 MB / 630 ms | 516 MB / 563 ms | 529 MB / 1,132 ms | 684 MB / 1,458 ms |