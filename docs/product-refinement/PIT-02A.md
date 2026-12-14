# PIT-02A — Integration Failure Root Cause Investigation

- 일자: 2026-12-13
- 대상: `feat/product-refinement` @ `457f905d7e41561e63d39171b4b0e62a3360189c` (Draft PR #116)
- 환경: Windows 11, 설치본 VS Code 1.149.0(별도 표기가 없으면), Node 24.12.0, TypeScript 5.9.3
- 제품 코드(`src`, `webview-ui/src`) 변경: **없음**. 대조 실행 때 잠시 `main`(7d9ec5c) 소스로 바꿨다가 복원하고 다시 빌드했습니다.

## 1. 결론

| # | 발견 | 분류 | 브랜치 회귀 |
|---|---|---|---|
| A | aggregate E2E가 낡은 전제와 선택자를 사용 | 하네스 (수정함) | 아님 |
| B | React Flow에서 Fit Graph가 두 상태를 번갈아 오감 | **제품 결함**, 재현 6/6 | 해당 코드 변경 없음 |
| C | React Flow에서 관계 끝 버튼을 누르면 캔버스가 비고 Fit으로도 복구되지 않음 | **제품 결함**, 간헐 | 아님 (`main`에서도 2/5) |
| D | 분석기가 워크스페이스가 아닌 VS Code 설치 폴더 기준으로 `@types`를 찾음 | **제품 결함**, 원인 확정 | 아님 |
| E | 증거 파일 손실 | 도구 결함 (대체 도구와 음성 대조 추가) | — |

PRL-C1은 이번에 다루지 않았으며 **해결로 처리하지 않습니다.**

## 2. Aggregate E2E

### 2.1 원인

`run.mjs:191`의 "모든 그룹 펼치기"에서 `toggle()`이 `fit()` 뒤 폴더 헤더를 찾지 못했습니다. 클릭이 가려진 것이 아니라 DOM에 대상이 없었습니다.

| 시점 (React Flow) | zoom | LOD | 접힘 |
|---|---:|---|---|
| Fit 전 | 0.48 | symbol | 폴더 펼침 |
| Fit 1회 | 0.196 | folder | `src/app`, `src/svc` 접힘 |
| Fit 2회 | 0.737 | symbol | 두 폴더가 화면 밖(DOM에 없음) |

1. **Auto Semantic Zoom(기본 켜짐).** 스위트는 Fit이 접힘 상태를 바꾸지 않는다고 가정합니다. SZ를 끄면 "all groups expanded"가 통과합니다.
2. **낡은 선택자.** `.kvRow .kvVal`은 P18-E 패널 개편 이후 없습니다. 지금은 `.inspectorRelationIdentity .inspectorRelationKind`입니다.

`run.mjs`에서 두 가지(렌더러 고정과 SZ 끄기, 선택자)만 고쳤습니다. timeout 증가나 강제 클릭은 하지 않았습니다. SZ 관련 동작은 B로 따로 남깁니다.

### 2.2 React Flow drill-down

| 실행 | 결과 |
|---|---|
| 1 | 6/7. 관계 끝 버튼 클릭 뒤 캔버스가 비어 중단 (C) |
| 2 | **32/33.** 접기·펼치기 후 관계 보존, `calls ×25` 열기, Show more 20→25, 구성원 25개 일치, 양 끝 파일 열기, 필터·접힘·root 변경 시 해제 확인. 마지막은 root 전환 뒤 `calls ×25` 배지를 찾지 못함(`run.mjs:289`) |
| 3 | **미완료.** 시스템 메모리 부족으로 실행 도구가 백그라운드 작업을 중단했고 재실행하지 않음 |

2회차의 마지막 실패는 원인을 조사하지 않았습니다. 그 뒤의 검사(pan, zoom, 낮은 zoom 등)는 **미검증**입니다.

### 2.3 WebGL drill-down — 통과

`e2e/pit-02a/webgl-drill.mjs`(SZ 기본값, 마우스 클릭). 전체 보기에서는 배지를 그리지 않으므로(설계) 배지 위에서 휠로 확대해 클릭합니다.
File 보기의 배지 6개(`×4, ×4, ×6, ×6, calls ×25, dataflow ×25`)와 Symbol 보기의 1개(`×2`) 모두 표시된 수만큼 구성원이 열렸고, ×25의 구성원은 `many.ts → d.ts` 관계였으며, 양 끝 버튼이 파일을 열고 캔버스가 유지됐습니다. 15/15.

## 3. 결함 B — React Flow의 Fit Graph 진동

- **재현:** `cogic.experimental.renderer=reactflow`, SZ 기본값, fixture `e2e/aggregate-inspector/fixture`, depth 2, 창 1900×1040에서 Fit Graph를 반복 클릭.
  `FIT_LOOP=1 RENDERER=reactflow node e2e/pit-02a/diagnose-aggregate.mjs <dir>`
- **관찰:** 6회 모두 zoom 0.737(그래프 대부분이 화면 밖) ↔ 0.196(folder 수준)을 교대. WebGL은 6회 모두 같은 상태.
- **원인:** Fit이 zoom을 바꿔 LOD가 바뀌면 배치가 다시 계산됩니다. 최종 배치에 다시 맞추는 보정(`CanvasPane.tsx:4315`, `reframe = activeWebgl && …`)은 WebGL에만 적용됩니다. `CanvasPane.tsx:2909`의 "Fit은 전체 그래프를 보여준다" 계약이 React Flow에서 깨집니다.
- **수정 필요성:** 중간. React Flow는 대체 렌더러지만 WebGL 실패 시 사용자가 자동으로 만납니다.
- **수정 제안:** 보정을 React Flow에 그대로 확장하는 것만으로는 부족할 수 있습니다(두 상태가 서로를 만들면 2회 제한 안에 수렴하지 않음). Framing 동안 LOD를 고정하거나, View 버튼이 이미 비활성인 React Flow에서는 Auto SZ를 중단하는 쪽을 권합니다.
- **증거:** `fitloop-reactflow.json`, `fitloop-webgl.json`, `fit-press-1.png`, `fit-press-2.png`

## 4. 결함 C — React Flow의 빈 캔버스

- **재현:** SZ 끔, 모든 그룹 펼침, `dataflow ×2` 배지를 키보드로 열고 0.5초 뒤 두 번째 구성원의 source 버튼 클릭.
  `node e2e/pit-02a/probe-member-click.mjs <dir>`
- **관찰:** 실패하면 카메라는 대상으로 이동했는데 노드 33개가 전부 `visibility:hidden`이고 배지는 0개입니다. 6초 뒤에도, Fit Graph를 눌러도 그대로입니다.
- **빈도** (클릭 전 관찰을 하지 않은 시행): 브랜치 3/7, `main` 2/5. 클릭 전에 스크린샷을 찍은 3회는 모두 정상이어서 타이밍에 민감합니다. 시행 수가 적어 비율 비교에는 쓸 수 없습니다.
- **원인:** **미확정.** 측정되지 않은 노드를 React Flow가 숨긴 채 유지하는 모양과 일치하지만, 노드 크기 상태는 확인하지 않았습니다. SZ를 켠 상태와 마우스로 패널을 연 경우는 시험하지 않았습니다.
- **수정 필요성:** 높음. 발생하면 패널 안에서 복구할 방법을 확인하지 못했습니다(패널 재열기는 시험하지 않음).
- **수정 제안:** 먼저 실패 시점의 노드 `width/height`와 React Flow의 측정 상태를 기록해 원인을 확정합니다. 확정 전에는 재마운트 같은 우회를 넣지 않습니다.
- **증거:** `member-click-trials.jsonl`, `probe-member.json`, `suite-rf-1.json`

## 5. 결함 D — `@types` 탐색 기준

> **정정 (PIT-02B, 2026-12-14):** 아래의 "PIT-01B의 5개↔10개 노드 차이가 이것입니다"는 틀렸습니다. 결함 원인과 최소 재현은 유효합니다. 근거는 [PIT-02B.md](PIT-02B.md) §4입니다.

### 원인

`src/analyzer/analyze.ts:696`의 `ts.parseJsonConfigFileContent(cfg.config, ts.sys, configDir)`가 설정 파일 이름을 넘기지 않습니다. 그래서 `options.configFilePath`가 비고, TypeScript는 자동 `@types` 탐색을 `process.cwd()`에서 시작합니다.
Extension Host의 cwd는 **VS Code 설치 폴더**입니다(`cwd-installed.json`, `cwd-vscodetest.json`).

- 일반 설치: 워크스페이스의 `node_modules/@types`가 자동으로 포함되지 않습니다.
- 저장소 안의 `.vscode-test`: 상위로 올라가며 이 저장소의 `@types/node`를 찾아 분석에 섞습니다. PIT-01B의 5개↔10개 노드 차이가 이것입니다.

### 최소 재현 (VS Code 불필요)

`node e2e/pit-02a/types-resolution.mjs` — 수정하지 않은 분석기를 번들해 임시 프로젝트를 분석합니다.

| cwd / 설정 | 현재 | 설정 파일 이름 전달 시 |
|---|---|---|
| 프로젝트 / 기본 | 프로젝트 타입 | 프로젝트 타입 |
| 무관한 폴더 / 기본 | **무관한 타입, 프로젝트 타입 누락(미해결 이름)** | 프로젝트 타입 |
| 무관한 폴더 / `types: ["projectdep"]` | **아무것도 없음(미해결)** | 프로젝트 타입 |
| 무관한 폴더 / `types: []` | 없음(정상) | 없음(정상) |
| 무관한 폴더 / `typeRoots` 지정 | 프로젝트 타입 | 프로젝트 타입 |

"설정 파일 이름 전달 시" 열은 메모리의 번들에만 수정을 적용한 결과입니다(`FIX_PROBE=1`).

### 수정 제안

`readParsedTsConfig`에서 `parseJsonConfigFileContent(cfg.config, ts.sys, configDir, undefined, tsconfigPath)`를 사용합니다.
함께 확인할 것: 참조 tsconfig를 병합하는 경로의 `configFilePath`, tsconfig가 없는 분석과 단일 파일 분석의 `host.getCurrentDirectory`(워크스페이스 루트로 지정), 세션 `structureKey` 영향. `@types`를 일괄 제외하는 방식은 정상 의존성을 잃으므로 권하지 않습니다.

- **미확인:** 실제 워크스페이스에서 그래프·진단이 얼마나 달라지는지(최소 재현의 노드 수는 같음).

### WebGL export 시간 초과와의 관계

**인과는 확인하지 못했습니다.** 초과는 타입이 섞이는 `.vscode-test` 환경에서 2/2, 설치본에서는 0/1이었지만, 두 환경은 VS Code 사본도 다릅니다. `.vscode-test`에서 fixture에 `types: []`만 추가해 비교하는 실험을 계획했으나 메모리 부족 중단 뒤 VS Code를 더 띄우지 않아 **실행하지 않았습니다.**

## 6. 증거 관리

- **손실 원인:** `io.open(dest, "w").write(clean(io.open(src).read()))`에서 `dest == src`였습니다. Python은 `write`의 인자보다 `open(…, "w")`를 먼저 평가해, 읽기 전에 파일이 비워졌습니다.
- **대체 도구:** `e2e/pit-02a/sanitize_evidence.py`. 새 폴더에 사본만 만들고, 원본과 겹치는 출력·기존 출력을 거부합니다. 전부 읽고 검증한 뒤에 쓰며 JSON·JSONL 파싱, 레코드 수, 구조 동일성, 식별자 잔존, 원본 SHA-256 불변을 검사합니다.
- **테스트:** `python -m unittest` 7/7 통과. 옛 방식이 실제로 파일을 비우는 음성 대조를 포함합니다.
- **이번 증거:** `pit-02a-evidence/`는 18개 파일, 72 레코드의 비식별화 사본이며 `manifest.json`에 전후 해시가 있습니다. 원본은 `e2e/pit-02a/raw/`(git 제외, 로컬에만 있음)에 보존했습니다. PNG 2장은 화면에 경로가 없는 것만 그대로 복사했습니다.
- `member-click-trials.jsonl`은 각 시행의 원본 `result.json`을 한 줄씩 모은 것입니다.
- **PIT-01B 기록:** `pit-01b-evidence/PROVENANCE.md`에 복원 파일과 원본 유래 파일을 구분했습니다. 기존 파일은 바꾸지 않았습니다.

## 7. 실행 제한 준수

각 단계는 순차 실행했고 보호 스크립트 기준(시작 요건, 750 MiB 중단)을 유지했습니다. 마지막 백그라운드 작업은 세션이 유휴인 동안 시스템 메모리 부족으로 실행 도구가 중단했습니다(해당 작업이 기록한 최저 가용량은 1428 MiB). 확인 시 가용 2640 MiB였고 남은 프로세스는 없었습니다.
GitGuardian 검사는 건드리지 않았고 계속 실패 상태입니다. 전체 테스트 재실행, `main` 병합, 릴리스, Phase E, W3는 하지 않았습니다.

## 8. 미확인 사항

- C의 원인, SZ 켜짐 상태에서의 발생 여부
- aggregate 스위트 3회차, root 전환 뒤 배지 실패, 289행 이후 검사
- WebGL export 시간 초과의 원인
- D가 실제 워크스페이스 그래프에 주는 영향, 참조 tsconfig·tsconfig 없는 경로
- 초기 진단에서 관찰한 펼치기 실패 1회(`nobs-branch-1500`: SZ 끔, `src/app` 헤더 없음)
- PRL-C1(변화 없음), GitGuardian
