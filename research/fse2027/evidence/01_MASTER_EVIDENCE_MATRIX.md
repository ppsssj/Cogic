# 01. Master Evidence Matrix

정본은 [CSV](01_MASTER_EVIDENCE_MATRIX.csv)(24개 필드). 아래는 읽기용 요약이며, 필드 전체는 CSV를 본다. 이번 감사에서 직접 대조한 것은 E02(원시 samples.csv 재집계)와 E09(P14-A 재채점 기록 확인)뿐이고, 나머지는 문서 판독이다.

| ID | 주제 | 상태 | 버전 | 적용성(v0.2.0) | 측정 결과 요약 | 금지 과장 |
|---|---|---|---|---|---|---|
| E01 | Static analysis architecture | IMPLEMENTED/TESTED | 0.2.0 | Direct | 5 edge kinds, 6 node kinds (protocol.ts) | Do not call it complete or sound |
| E02 | Analysis cache performance (EXP-02) | MEASURED | pre-0.1.0 analyzer | Cache design present in v0.2.0 (adaptive capacity added later) but numbers NOT measured on v0.2.0 | A: OFF 795.75 ms, SF-only 221.37 ms (-72.2%, CI 71.2-74.2), Full 218.75 ms; P-robust -70.3%; B: OFF 772.11, SF 223.02 (-71.1% recomputed); cold SF-only -20.3% (CI 9.4-27.0) | Do not call UI latency; do not attribute to Result cache; not v0.2.0 |
| E03 | Cache capacity & scalability (EXP-03) | MEASURED | pre-0.1.0 analyzer | v0.2.0 uses adaptive capacity (analyze.ts max(800,1.1N+200), cap 4400); this experiment evaluated the FIXED design | H3-1 SUPPORTED 24/24; H3-2 SUPPORTED (N500 C400->800 r=81.0%); H3-3,H3-4 SUPPORTED; H3-5, H3-6 PARTIALLY_SUPPORTED (memory R2=0.59) | Do not claim v0.2.0 adaptive policy was evaluated here |
| E04 | UI response / cache in real VS Code (P4-P10) | MEASURED/HISTORICAL | pre-0.0.6 | Renderer replaced by WebGL default in 0.1.0 -> not applicable to current UI | edit refresh 1366->656 ms (-52%) @1000 files; 1857->809 ms (-56%) @2000; first/repeat Generate unclear | Do not present as v0.2.0 UI latency |
| E05 | Adaptive SourceFile cache on real OSS projects (P11; NOT the EXP-02 fixed-cache experiment) | MEASURED/HISTORICAL | 0.0.6 | Adaptive policy exists in v0.2.0 (analyze.ts ADAPTIVE_MAX_ENTRIES=4400); these numbers are v0.0.6 and were NOT re-measured on v0.2.0 | Node active-edit median Fixed->Adaptive: hono 2823.7->1220.1 ms (-56.8%), excalidraw 5786.2->3304.7 (-42.9%), vite 5209.3->2147.5 (-58.8%), typeorm 6394.0->1236.1 (-80.7%), query 155.5->164.9 (+6.0%, control). SF hit ratio Fixed 0% -> Adaptive hono 68.4%, excalidraw 63.8%, vite 87.3%, typeorm 100% (recomputed from p11-conditions.csv; matches doc). UI edit refresh: hono 2713->1554 ms (-42.7%), vite 6972->4782 (-31.4%); file switch hono -50.8%, vite -47.9%; first/repeated Generate unclear; cache-ON first Generate tended slower on vite. Retained heap Fixed->Adaptive: hono 144->255 MB, vite 77->349, typeorm 69->496. Doc reports 1,425/1,425 Fixed-vs-Adaptive results strictly identical (NOT reproduced from raw in this audit: p11-correctness.csv is a different table; blocks.jsonl.gz not parsed). Visibility: edited node on screen only hono 9/15, vite 12/15 in all three conditions (viewport policy, not cache). | Do not present as v0.2.0 performance; do not generalize beyond 5 projects; do not merge with EXP-02 fixed-cache results; UI gain is not user-perceived responsiveness |
| E22 | ScriptKind ON/OFF discrepancy found in P11 and its fix | MEASURED/TESTED | 0.0.6 -> fixed before 0.2.0 | Fixed in v0.2.0 | 4 of 677 nodes differed in type signature (1 semantic: t(path) NestedKeyOf -> any); edges and ids identical. Fix: diskScriptKind() in analyze.ts (present in v0.2.0, 4 occurrences) | Do not say cache ON/OFF equivalence is proven in general |
| E06 | Depth analysis performance (P12) | MEASURED | pre-0.1.0 | Program session code is in 0.2.0 (perf/p12b merged) but not re-measured | Vite D2 65.6->11.1 s (-83%), Hono D2 6.8->3.9 s; graphs byte-identical (25 runs); createProgram ~90% of baseline | Do not claim UI response improved by this amount |
| E07 | Tool comparison (P13) | MEASURED/HISTORICAL | pre-0.0.6 main | NOT applicable: 0.2.0 changed renderer, P12/P14 fixes, debugger | Cogic: arg-passing verified H1,V1,V2 + example; B-R1 V1 fail; B-R3 V1,V2 fail; H2 broken for all tools; Vite D2 generate ~4-6.5 min | Do not claim superiority or productivity; do not apply to 0.2.0 |
| E08 | Accuracy Corpus A (EXP-01) | DIAGNOSTIC/BLOCKED | pre-0.1.0 | v0.2.0 analyzer not evaluated | Official P/R/F1 NOT published (runner gate ANALYZER_NOT_IDENTICAL_TO_BASELINE). No official number exists. | Any P/R/F1 for Corpus A |
| E09 | Accuracy Corpus B (P1-L) | PROVISIONAL | pre-0.1.0 | Past analyzers, not v0.2.0 | ORIGINAL P 0.692 R_in 0.923 F1_in 0.791; IMPROVED P 0.716 R_in 0.974 F1_in 0.825; paired dF1 +0.034 (CI 0.000-0.071); Recall overall 0.378/0.398 | Do not call it accuracy of Cogic or v0.2.0; do not claim improvement is established (CI lower bound 0) |
| E10 | AI cross-review of GT | DIAGNOSTIC | - | - | 146 sample: 144/146, kappa 0.940; pilot: 63/63 agree for each model pair and each model vs GT v1 (not accuracy) | Do not call it independent human validation |
| E11 | WebGL renderer (P16) | TESTED/MEASURED | 0.1.0 | WebGL is v0.2.0 default; code evolved afterwards | Rapid toggle 35/35 PASS after fix (6/32 FAIL before); renderer-loss fallback PASS; Hono pan ~102 FPS WebGL (P16 handoff) | No generic FPS claim |
| E12 | Semantic Zoom (P17) | IMPLEMENTED/TESTED | 0.1.0 | In 0.2.0 (SZ default on) | G.1a/b/c/d PASS; G.2 BLOCKED_ENV then G.2b memory fix PASS (per handoff) | Do not claim it preserves information or improves comprehension |
| E13 | Edge geometry/routing perf (P18-C1) | MEASURED | 0.2.0 code | Code in 0.2.0, later P18 work not re-measured | rebuild p50 66.4-71.8 -> 19.1-19.7 ms; p95 85.9-89.1 -> 25.6-25.9; frames>100 ms 14 -> 1-2 | Not user-perceived smoothness |
| E14 | Layout/routing lab (P18-C2/C3) | DIAGNOSTIC/HISTORICAL | - | Only parts adopted in 0.2.0 (refined routing) | Per memory: C2A/C2A2/C2B PARTIAL, 2-col classes not adopted, orientation track closed (C3D NOT_RECOMMENDED) | Metrics != human comprehension |
| E15 | Architecture Health (P19) | IMPLEMENTED/TESTED | 0.2.0 | Direct | Foundation PARTIAL (memory); use graph != import graph | Do not call it a quality score |
| E16 | Graph Debugger: static paths + runtime samples (P20/P22/P23) | TESTED | 0.2.0 | Direct (0.2.0) | DAP observation, WebGL/Compare and RF switch passed in CI; P23-01/02/03/07/08 fixed; P23-04 (n(n+1)/2 projection) unmeasured; P23-06, P23-09 partial/unverified; Compare now restricted to scopedEdges (observationProjection.ts: observed/staticOnly/uncertain/runtime-only overlay) | Never say execution trace or full call order |
| E17 | Product QA defect resolution (P23-QA -> P24) | TESTED | 0.2.0 | Fixes included in v0.2.0 | Initial: QA-001/002/012 High release-blocking. Final table (P23-QA 'Current status'): QA-001/002/012 Fixed (frameGraph re-frames <=2; fitView frames target layout); QA-003..006,008..011 Fixed; QA-007/013 Deferred to P24 then resolved per P24-C report. Ancestry: 5b18e50 and f2ee553 are ancestors of v0.2.0; frameGraph present in CanvasPane.tsx at v0.2.0. | Do not cite as evaluation; do not say 'all tests pass' |
| E18 | Export fidelity (P24) | TESTED | 0.2.0 | Direct (0.2.0) | 0 CSP violations, 0 external requests in HTML report; but run as whole Failure due to 8 unrepaired legacy harness jobs | Do not claim all exports are lossless/faithful in general |
| E19 | Release verification (P25) | TESTED | 0.2.0 | Direct | See left | QA != research evidence |
| E20 | User comprehension / productivity | PLANNED/NONE | - | - | No data | Any statement of improved understanding, speed, productivity |
| E21 | Independent human GT review | BLOCKED | - | - | review-status.json: independentReviewerSecured=false, 20/20 REVIEW_PENDING. Workbench exists (TEST deployment responds HTTP 200). | Any claim of human-validated GT |
| E23 | Representation & comprehension study G1.2 (review-workbench) | IMPLEMENTED (instrument); NO ANALYZED DATA | - | - | None. Handoff: ethics approval, retention, contact and sample size are researcher decisions; REAL not created; no recruitment; real-browser verification NOT VERIFIED | Any user-study result |

## 혼동 금지 항목과 해당 Evidence

| 혼동 | 관련 ID |
|---|---|
| 분석 시간 ≠ UI 응답 | E02, E03, E05, E06 (analyzer/Node) vs E04 (UI, 구버전) |
| 분석 성능 ≠ 렌더링 성능 | E02-E06 vs E11, E13 |
| 캐시 ON/OFF 결과 일치 ≠ 정확도 | E02 correctness, E08 |
| 가독성 지표 ≠ 이해도 | E13, E14 vs E20 |
| 스크립트 조작 ≠ 실제 사용자 | E07, E11, E13 (Playwright/CDP) |
| 정적 호출 ≠ 실행 순서; stack sample ≠ trace | E16 |
| 합성 fixture ≠ 실제 OSS | E02, E03, E13 (합성) vs E05, E06, E09 |
| 과거 버전 ≠ v0.2.0 | E02-E09 전부 |
| 제품 QA ≠ 학술 실험 | E17-E19 |

## 중복 처리
P13/P1-L/EXP-02·03/P11은 여러 문서에 재인용되므로 각각 한 행(E07/E09/E02·E03/E05)으로만 집계했다. EXP-02/03(고정 용량)과 E05(P11, Adaptive 대 Fixed)는 서로 다른 실험이다.

## 이번에 확인한 사실 (재집계)
- P11(E05): p11-conditions.csv에서 active-edit 중앙값·SF hit 비율·유지 힙을 재집계해 문서와 일치함을 확인했다(1,425건 일치 비교는 raw에서 재현하지 못함).
- EXP-02 Group A cogic active-edit: OFF 795.75 / SF-only 221.37 / Full 218.75 ms, 감소 72.2% / 72.5% (원문과 일치). Group B: OFF 772.11 / SF 223.02 (−71.1%) / Full 218.14 (−71.7%). 도구: `scratchpad/agg.py` 상당(30 표본, type-7 중앙값).
- Group B 표의 감소율 71.1%는 이번 재집계 값이다(원문 표는 이 구간을 읽지 못했다).

## R03-E 추가 행 (E24–E26)

| ID | 주제 | 상태 | 요약 |
|---|---|---|---|
| E24 | Semantic Zoom 표현 불변식 | MEASURED | 4 fixture 위반 0(사후 보정 A1: 프로토콜 기대 오류 1건 보존) — `R04_RESULTS.md` |
| E25 | Compare 분류 계약 충실도 | MEASURED | 17/17 일치, Node 스택 기반(DAP 아님) — `R02_RESULTS.md` |
| E26 | 스크립트 과제 비교 | MEASURED | Cogic Depth 2에서 정답 경로 복원, 사용자 연구 아님 — `R01_TASK_COMPARISON_RESULTS.md` |

## R06-A 추가 행 (E27–E31) — Live UI / DAP 검증 (스크립트 근거 E24–E26과 구분)

| ID | 구분 | 상태 | 요약 |
|---|---|---|---|
| E27 | Live UI | MEASURED | 라이브 표시 간선 17/24/42/42 = R4 투영값 |
| E28 | Live UI | MEASURED | Inspector Relations 15·인자 매핑·소스 이동 |
| E29 | Live UI | MEASURED | Static 경로 2개·관계 3개 |
| E30 | DAP integration | MEASURED | 실제 Node DAP: 1 S+R / 2 Static Only / 0 Runtime Only; Runtime Only·Uncertain 간선 미재현 |
| E31 | Live UI | MEASURED | Multi-Focus 유지, 표시 간선 15/9/5 |

사용자 평가(User evaluation)는 여전히 없음. 설계 원칙 D1–D3 / 기여 C1–C3 매핑: E27→C1·D1, E28→C2·D1·D2, E29→C2·C3·D3, E30→C3·D3, E31→C1·C2·D2.

## R06-B 추가 행 (E32–E35) — 비교 탐색 시나리오 (직접 UI 실행, 단일 실행)
| ID | 항목 | 상태 |
|---|---|---|
| E32 | Comparative S2 relation/argument mapping | MEASURED |
| E33 | Comparative S5 runtime | MEASURED |
| E34 | Comparative procedure | MEASURED |
| E35 | Competitor environment | MEASURED |

E01–E31 변경 없음. 매핑: E32→C2·D1, E33→C3·D3, E34→D2·D1, E35→환경.
