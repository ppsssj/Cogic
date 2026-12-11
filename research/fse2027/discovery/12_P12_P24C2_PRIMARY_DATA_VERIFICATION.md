# 12. P12 / P24-C2 원자료 검증 (R13)

작성 2026-12-12. 제품 코드·기존 연구 기록은 수정하지 않았다. 읽은 위치: `docs/thesis-experiments/p12-depth-performance/` (P12-A 원시 JSON 24개 + `summary-runs.csv`, `tools/profile-depth-v2.cjs`, `data/v2/graph-diff/`), `p12b/` (결과 문서, 원시 실행 25개 목록), `P24-C2` 의 `e2e/p24c/run.mjs`(하네스)와 `docs/p24/p24c-evidence`, `p24c2-evidence` JSON.

## A. P12-A (하네스 후보 비교) — 확인된 것
- **측정 방식:** `profile-depth-v2.cjs`가 제품 분석 함수를 Node에서 흉내 냄. 프로세스마다 1회, 조건마다 n=1–3, 순차 실행. 메타에 Node v24.12.0, TypeScript 5.9.3, `cogicRevision cdc3196…`, 대상 저장소 revision, `freeMBAtStart` 기록.
- **그래프 해시 출처:** `crypto.createHash("sha256")`을 **직렬화된 병합 그래프** 전체에 적용(`profile-depth-v2.cjs:140`). 그래프 차분 파일의 `hashA/hashB` 전체 64자가 baseline↔구조 재사용(Hono, Vite), baseline↔oldProgram(Vite)에서 동일. 공유 checker는 해시 불일치(Hono `45c635…`, Vite `e2c949…`)와 별도 차분 파일.
- **반복값(원시 JSON = CSV = 문서 표 일치):**
  | 조건 | 반복(ms) | 해시 |
  |---|---|---|
  | Hono D2 기준(계측) | 7803, 7785, 7743 | 45ea1019 ×3 |
  | Hono D2 기준(비계측) | 7572 (n=1) | 45ea1019 |
  | Hono D2 공유 checker | 4429 (n=1) | **45c635d9** |
  | Hono D2 oldProgram만 | 9762 (n=1) | 45ea1019 |
  | Hono D2 구조 재사용 | 4468, 3741 | 45ea1019 |
  | Vite D2 기준(계측) | 69182, 80039 | 3f9848fc |
  | Vite D2 기준(비계측) | 66756 (n=1) | 3f9848fc |
  | Vite D2 공유 checker | 9561, 9156 | **e2c94974** |
  | Vite D2 oldProgram만 | 90454 (n=1) | 3f9848fc |
  | Vite D2 구조 재사용 | 12597, 12199 | 3f9848fc |

## B. P12-A에서 바로잡을 것·주의할 것
1. **[정정] 내 R12 문서(11번)의 "1b 약 5.4–6.4×"는 부정확.** 원시값으로 Vite 66.8/69.2/80.0 ÷ 12.2–12.6 = **약 5.3–6.6×**(최소 66.76/12.60=5.30, 최대 80.04/12.20=6.56). Hono는 7.57–7.80 ÷ 3.74–4.47 = **약 1.7–2.1×**. 인용 시 원시값에서 다시 계산할 것.
2. **표본이 작다:** 대부분 n=1–3, 추론통계 불가. 기준(계측) Vite는 69→80 s로 반복 간 편차 16%. "5.5×"류 단일 배수가 아니라 범위와 n을 써야 한다.
3. **교란:** `freeMBAtStart`가 970–2,336 MB로 조건마다 다름(OS 파일 캐시·페이징 영향 가능). 같은 조건 안에서도 977→1,082 MB. 순서 교란 가능(문서도 Vite D0>D1 사례를 순서 효과로 추정). 조건 무작위화 기록 없음.
4. **계측 기준:** 계측 ON/OFF 총시간 차 약 2–3%(Hono), Vite는 ±7%+ 변동 내.
5. **pilot 해시 비연속:** pilot Hono `6912d819…`, pilot Vite `63f61735…`는 v2 기준 `45ea1019…`, `3f9848fc…`와 **다르다.** pilot 빌드 리비전 미기록이라 원인 미상 → pilot 해시는 비교 근거로 쓰지 말 것(문서의 UNVERIFIED 판정이 맞음).
6. 해시는 **"그 하네스가 만든 직렬화 그래프가 바이트 동일"** 의미. 동등성의 오라클로 강하지만, 입력 파일 집합이 같다는 가정(측정 중 파일 불변)에 의존. `old-sf`는 하네스 조건에서만 유효하다고 문서가 명시.
7. 공유 checker 기각의 근거는 해시 불일치 + 차분 내용(노드 텍스트 11, 기준 전용 노드 1, 엣지 대상 변경 7↔8; Hono는 노드 1개). 반복에도 같은 결과여서 무작위가 아님.

## C. P12-B (제품 구현) — 하네스 결과와 구분
- **P12-A = 후보 선택용 하네스. P12-B = 제품 함수 `analyzeWorkspaceDepth` 직접 호출**(여전히 Node, VS Code UI 시간 아님). 원시 25회 모두 completed.
- 그래프: base/off/on 세 조건 **정규화 해시 일치**(예: Vite D2 `1772aaa8…`), 원시 해시도 P12-A와 같음(Hono `45ea1019…`, Vite `3f9848fc…`) → **P12-A 증거와 연속**.
- 시간: Vite D2 base 65.64/65.58 s(+off 65.42) → on 11.06/11.24/10.98 s (**중앙값 5.93×**), Hono D2 base 7.08/6.37/6.84 → on 3.87/4.28/3.87 (**1.77×**). D0/D1 n=1(변화 없음 주장은 약함).
- 정확성 테스트: `npm test` 76 passing(기존 52+신규 24).
- 남은 한계(문서 기재): UI 구간 분리 미수행(Node↔VS Code ~300 s 차이 미설명), 8 GB 머신, 단일 기계·단일 운영체제.
- **쓸 때의 규칙:** 속도 수치는 P12-B 값을 주(主)로, P12-A는 "후보 선택 근거"로만. 두 값을 섞어 하나의 배수로 말하지 않는다.

## D. P24-C2 — 관측과 하네스 판정 조건의 구분
관측값은 `p24c2-evidence/fidelity-webgl.json`(77건), 판정 조건은 `e2e/p24c/run.mjs`.

| 케이스 | 하네스 PASS 조건 | 실제 관측 | 판정의 강도 |
|---|---|---|---|
| P-clean-tracked | overall verified **또는** 어떤 파일이든 verified | 5/5 verified | 약한 OR 조건이나 관측은 강함 |
| P-modified-after-analysis | `a.ts !== verified` | a.ts modified, 나머지 verified, 사유 "uncommitted changes" | 양호 |
| P-dirty-then-reverted | `a.ts !== verified` | modified, 사유 "reverted or committed after the analysis ran" | 양호(비검증 상태만 확인, 사유 문구는 판정 밖) |
| P-head-moved-after-analysis | 이전 verified **그리고** 이후 !== verified | 5/5 verified → 5/5 modified | 대조(전/후)가 있는 가장 강한 형태 |
| **P-cache-restored** | **로그에 `cache.lookup=hit` 있을 때만** 판정; 그때 `main.ts` 와 overall 이 !== verified. hit 없으면 SKIP | `cacheLookups:["hit"]`, restored 전부 modified, 사유 "repository commit changed after the analysis ran" | **아래 한계 참조** |
| P-local-only-commit | `b.ts !== verified` | 5/5 local-only | 양호 |
| P-untracked | untracked.ts가 존재하고 !== verified | modified | 양호 |
| P-unsaved-buffer | 항상 SKIP | SKIP | 미구동 |
| P-non-github-remote | `links === 0` | links 0, **상태는 verified** | 링크 억제만 판정 |
| **P-submodule** | `files["lib.ts"] === undefined` **또는** `!== verified` | **`files`에 lib.ts 키가 없음**(6개 파일만: main.ts, a.ts, many.ts, hostile, unicode, untracked.ts) | **공허(vacuous) PASS** |
| P-credentials-removed | **무조건 PASS를 기록**(`record(...,"PASS")` 하드코딩) 후 leaks 개수는 detail에만 | leaks 0 | 판정 아님(관측값 0만 의미) |

### D.1 P-submodule: 검증 범위 과대평가 금지
- 하네스 조건 `lib.ts === undefined || !== verified`는 **파일이 출력에 없으면 통과**한다. 실제로 관측에서 `lib.ts`는 provenance 출력에 **전혀 나타나지 않았다.** 즉 "서브모듈 파일을 verified로 오보하지 않는다"가 확인된 것이 아니라 **"서브모듈 파일이 provenance에 포함되지 않았다"** 만 관측됐다. 포함되지 않은 이유(분석 범위·depth·제외)는 이 증거로 모른다.
- 관측된 나머지 파일 상태(local-only, modified)는 **서브모듈 추가 커밋이 상위 저장소 HEAD를 앞서게 했기 때문**이며 서브모듈 판정과 무관하다.
- 결론: 서브모듈은 **"실제 앱에서 검증되지 않음(조건 미행사)"** 으로 분류. 단위 계약 테스트만 근거. 본문에 "검증함"으로 쓰지 말 것. 이전 R12(11번)와 채팅에서 "multi-root·서브모듈은 단위 계약만"이라 쓴 것은 방향은 맞으나, 이번에 **실제 앱 케이스가 PASS 표기이므로 더 명시적으로 vacuous 라고 써야** 한다.

### D.2 P-cache-restored: 한계
- **기저(base) 자체가 이미 전부 modified**였다(`base`: 5/5 modified, 사유 같음). 기저를 만드는 `generate()` 도 캐시 적중이었을 가능성이 높다(앞 단계 clean-2 이후 소스 불변). 따라서 **이 실행에서는 "신선한 분석 = verified" 대 "캐시 복원 = modified" 대조가 관측되지 않았다.** 관측된 것은 "캐시 적중 + HEAD 이동 후 상태가 verified가 아님" 하나다.
- **수정 전 코드로 같은 하네스를 돌린 음성 대조(negative control)가 증거에 없다.** pre-fix 증거(`p24c-evidence`, 75건)에는 이 케이스 자체가 없고(77건에서 추가), 수정 전 코드가 이 케이스에서 FAIL(오보 verified)하는지는 기록으로 확인되지 않는다. 결함 서술(캐시 적중이 "지금"으로 타임스탬프)은 코드·문서 설명에 근거하며, **재현 실험은 미수행**.
- 로그 `pipeline.jsonl`의 `cache.lookup=hit` 조건은 정직한 설계(적중이 없으면 SKIP)이며 이번 증거에서는 적중이 있었다.

### D.3 환경
GitHub Actions ubuntu-24.04, Chromium/SwiftShader(WebGL은 소프트웨어 렌더). 검증 커밋 `4d41116`, CI run 48344129936. 소규모 합성 fixture 저장소(가짜 원격 `github.com/example/sample`) — 실제 GitHub 원격 permalink 해석은 이 증거 범위 밖.

## E. 다음 행동(제안, 미수행)
1. **P-cache-restored 음성 대조:** 수정 직전 커밋(`dea31bd`의 부모)에서 같은 시나리오를 실행해 FAIL이 나는지 기록 → 결함의 실재성이 증거로 닫힘. (제품 코드는 수정하지 않고 별도 worktree에서)
2. **P-submodule:** 서브모듈 파일이 그래프에 실제로 포함되는 fixture(예: 서브모듈 파일을 분석 활성 파일로 선택)로 하네스를 보강하는 것은 제품 측 작업 → 필요 시 사용자 판단.
3. P12: 조건 무작위 순서·n 확대는 확장 원고 단계에서 선택.
