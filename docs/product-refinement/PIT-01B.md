# PIT-01B — Integration Validation Resume

- 일자: 2026-12-13
- 대상: `feat/product-refinement` @ `e8154a94a53dc626636e8659365cce30525aaae0` (Draft PR #116)
- 환경: Windows 11, RAM 8136 MiB, Node 24.12.0, npm 11.6.2, VS Code 1.149.0
- 의존성: PIT-01A의 `npm ci` 결과 재사용. `f12b2f5..HEAD`의 lockfile·`src`·`webview-ui/src` 차이 없음.
- 제품 코드 변경: **없음**. 추가한 것은 `e2e/pit-01b/`, 이 문서, 증거 파일뿐입니다.

## 1. 결론

통합 검증 1–10단계를 모두 실행했습니다. PRL-D1·D2 수정은 실제 VS Code에서 확인됐고, 두 건 모두 수정 전 코드에서는 실패합니다.
남은 실패는 기존 aggregate E2E 1건이며 `main`(7d9ec5c)에서도 같은 지점에서 실패합니다. 원인은 특정하지 못했습니다.
GitGuardian 검사는 계속 실패 상태이므로 PR은 병합 가능한 상태가 아닙니다.

## 2. 프로세스 정리

가용 메모리: 조사 시 2269 MiB, 종료 직전 2309 MiB, 종료 후 **3262 MiB** (`cleanup.json`).

| 프로세스 | 개수 | 작업 집합(MiB) | 사유 |
|---|---:|---:|---|
| Notion | 8 | 522 | 창 없음, CPU 유휴 |
| ChatGPT Classic | 6 | 322 | 창 없음, CPU 유휴 |
| msedge | 8 | 308 | 창 없음, 사용 중 아님 |
| copilotapp | 9 | 108 | 창 없음, CPU 유휴 |
| Widgets | 1 | 37 | 창 없음 |

창이 없는 프로세스만 `Stop-Process -Force`로 종료했습니다(PID는 `cleanup.json`). 창 없는 상태의 미저장 내용까지는 확인할 수 없었습니다.
`ChatGPT.exe`(OpenAI Codex 앱)는 실행 중인 에이전트일 수 있어 남겼습니다. OS, 보안 프로그램, 원격 데스크톱, 작업 에이전트도 남겼습니다.
WSL은 이미 중지 상태였고 Docker·Code·chrome 프로세스는 없었습니다.

## 3. 단계별 결과

"최저"는 단계 중 시스템 가용 메모리의 최저값, "피크"는 시작 대비 감소량입니다(시스템 전체 기준, 300 ms 표본). 원자료는 `pit-01b-evidence/stages.jsonl`.

| # | 단계 | 결과 | 최저 / 피크 (MiB) |
|---|---|---|---|
| 1 | Webview lint | PASS (오류 0, 경고 7) | 2192 / 1075 |
| 2 | Webview 빌드, 복사, Extension 컴파일 | PASS | 2136 / 1099 |
| 3 | PRL 테스트 45 | 44 pass, 1 todo(C1) | 3061 / 99 |
| 3 | PRN·PRV 테스트 15 + analyzer 사례 | 15 pass (SKIP 1건은 별도 실행으로 통과) | 2903 / 252 |
| 3 | Webview 스크립트 테스트 31 | 31 pass | 2931 / 66 |
| 3–4 | Extension Host 단위 테스트 (61 파일) | 503 pass | 1246 / 1847 |
| 4, 8 | 기존 실제 DAP 테스트 | 1 pass | 1325 / 1859 |
| 5 | 실제 제품, 소형 fixture (WebGL, React Flow) | PASS | 1648 / 1327 |
| 6 | PRL-D1 (§4) | PASS | 1452 / 1467 |
| 7–9 | PRL-D2, C1 (§4) | 7 pass (3번째 시도) | 1135 / 1802 |
| 10 | Export 정확성 E2E, WebGL | 61 PASS, 1 관찰 | 1608 / 1262 |
| 10 | Export 정확성 E2E, React Flow | 6 PASS, 2 관찰 | 1565 / 1304 |
| 10 | Aggregate E2E, React Flow | **FAIL** (§6) | 1592 / 1288 |

Host lint는 다시 실행하지 않았고 PIT-01A의 PASS(오류 0, 경고 91)를 재사용했습니다. `src`가 같습니다.
전 단계 최저 가용 메모리는 1058 MiB(D2 대조 실행)입니다. 1 GiB 경고, 750 MiB 중단, 700 MiB 보호선에 닿은 단계는 없습니다. 단계는 순차 실행했습니다.

### 중단 및 재시도

메모리 때문에 중단된 단계는 없습니다. 재시도는 모두 하네스·환경 문제였습니다.

| 단계 | 시도 | 원인 | 분류 |
|---|---|---|---|
| DAP(PIT) 1 | FAIL | js-debug의 자식 세션을 기다리지 않음 | 하네스 |
| DAP(PIT) 2 | FAIL (D2 통과) | VS Code 포커스가 두 번째 세션으로 옮겨간다고 가정 | 하네스 |
| DAP(PIT) 3 | PASS | DAP `stackTrace`로 정지 확인 | |
| Export WebGL 1, 2 | TIMEOUT (280초, 420초) | 저장소 안 `.vscode-test`의 VS Code 사용 (§5-1) | 환경 |
| Export WebGL 3 | PASS | 설치본 VS Code | |
| Aggregate 1, 2 | FAIL | 분석 결과에 저장소의 `@types/node` 혼입 | 환경 |
| Aggregate 3 | FAIL | 폴더 헤더 클릭 30초 초과 | 미확정 (§6) |

지시의 "최대 2회 재시도"는 메모리 중단에 대한 것이며, 위 재시도는 원인을 바꾼 뒤 실행한 것입니다.

## 4. 실제 VS Code·DAP 검증

### PRL-D1: 패널 종료와 늦은 응답

`e2e/pit-01b/dispose.test.js`. 실제 webview 패널을 만들고, 작업이 대기 중일 때 `dispose()`합니다. 타이밍을 고정하려고 private 메서드를 직접 호출합니다.

| 사례 | 수정 전 (`f975a07`의 패널) | 현재 |
|---|---|---|
| `postAnalysisForFile` 대기 중 종료 | `Webview is disposed` 예외 | 예외 없음 |
| `openLocation` 대기 중 종료 | 예외 없음, 편집기 열림 | 동일 |

`openLocation` 사례는 두 코드를 구별하지 못합니다. 종료 전에 이미 요청한 편집기 열기는 취소 대상이 아니고, 이후 reveal 생략은 실제 환경에서 관찰하지 못했습니다(합성 테스트만 있음).

UI로 Generate 직후 패널을 닫고 다시 여는 시나리오(`product.mjs`, 3회)는 두 렌더러에서 통과했지만 **수정 전 코드도 통과합니다.** 회귀 확인용일 뿐 D1의 증거가 아닙니다.

### PRL-D2: 관찰 시작 경계

`e2e/pit-01b/dap.test.js`. 실제 pwa-node 세션이 정지한 상태에서 관찰을 시작하고 호출 스택 프레임을 옮깁니다.

- 현재: 같은 `stopEventId: 1`이 두 번 다시 읽혀도 `Waiting for Start`, 표본 0. 이후 새 Stop(3, 4)만 수집되어 `Completed`. 사용자 breakpoint 유지, 소유 breakpoint 제거.
- 수정 전: 첫 프레임 이동에서 `Observing`, 표본 1 (실패).

### PRL-C1: 종료 시 이벤트 순서

다른 디버그 세션이 있는 상태에서 관찰 대상을 종료했습니다. `stopDebugging` 3회, 실행 완료 3회(breakpoint를 모두 제거해 End에 도달하지 않음). 6회 모두 순서가 같았습니다.

```
state:Incomplete → terminate:target → active:other → terminate:child
```

`target`은 관찰한 디버기(js-debug 자식) 세션이고, 기록의 `child` 라벨은 실제로는 그 **부모**(launch) 세션입니다.
PRL-01A가 가정한 "종료 전에 활성 세션이 전환되는" 순서는 관찰되지 않았고 최종 상태는 항상 `Incomplete`(`debug-session-ended-before-end`)였습니다.
이 장비, js-debug, API 호출 방식의 종료에 한한 관찰입니다. C1의 todo 테스트는 그대로 두었습니다.

### 제품 실행

소형 fixture에서 두 렌더러 모두 그래프 생성, 렌더러 확인, 패널 재생성, 확장 호스트 로그·webview 오류·CSP 위반 0건. 설치본 VS Code의 WebGL에서 SVG·JPG·HTML·JSON 저장을 확인했습니다.

## 5. 관찰 사항 (결함으로 확정하지 않음)

> **정정 (PIT-02B, 2026-12-14):** 아래 1·3번의 "5개 대신 10개 노드"는 `@types` 때문이 아닙니다(해당 fixture는 `types: []`이며 10노드가 정상). `node_modules/@types/node` 혼입 관찰은 aggregate fixture에 대해 유효합니다. 근거는 [PIT-02B.md](PIT-02B.md) §4입니다.

1. **분석기가 VS Code 프로세스 위치의 `@types`를 읽는 것으로 보입니다.** VS Code 실행 파일이 저장소의 `.vscode-test` 안에 있으면 같은 fixture가 5개 대신 10개 노드가 되고 저장소의 `node_modules/@types/node`가 그래프에 나타났습니다. 설치본에서는 나타나지 않습니다. TypeScript가 현재 디렉터리를 기준으로 `@types`를 찾기 때문이라는 것은 추정이며 코드로 확인하지 않았습니다. 사실이라면 일반 설치에서 워크스페이스의 `@types` 해석에도 영향이 있을 수 있어 별도 조사가 필요합니다.
2. 위 환경에서 WebGL의 SVG·HTML export가 파일을 만들지 못하고 E2E가 시간 초과됐습니다. 설치본에서는 재현되지 않았고, 같은 환경의 React Flow는 통과했습니다. 원인 미확정입니다.
3. 5단계의 `product-webgl.json`·`product-reactflow.json`(10개 노드)은 `.vscode-test` VS Code에서 얻은 것이라 `@types` 노드가 섞였을 수 있습니다.

새로 **확정한** 제품 결함은 없습니다.

## 6. 미해결 실패

`e2e/aggregate-inspector`(설치본 VS Code, React Flow): `src/app` 폴더 헤더 클릭이 30초를 넘깁니다. `main`의 `src`·`webview-ui/src`로 빌드한 대조 실행도 동일합니다(`aggregate-main.json`). 따라서 이 브랜치의 회귀는 아닙니다. 하네스가 현재 UI에 맞지 않는 것인지 제품 문제인지는 확인하지 않았습니다. 이 때문에 aggregate 배지·멤버 drill-down의 UI 상호작용은 **미검증**입니다(export의 aggregate 멤버 수 일치는 통과).

## 7. 남은 미검증 항목

- Graph Debugger UI 버튼으로 시작하는 관찰 흐름 (D2는 production bridge·lifecycle 클래스를 실제 DAP에 연결해 검증)
- D1의 `openLocation` 이후 reveal 생략, 사이드바 호스트의 종료
- C1의 다른 종료 경로(UI의 Stop 버튼, attach, 디버기 강제 종료)
- aggregate 상호작용(§6), 대형(650 노드) 워크스페이스, 성능 측정, VSIX 패키지 실행
- PRL-C2–C4, 취소 UI
- **GitGuardian 검사 실패**: 이번에도 건드리거나 우회하지 않았습니다. 별도 작업이 필요합니다.

## 8. 증거 관리

`pit-01b-evidence/`의 경로와 사용자 이름은 `<repo>`, `<scratch>`, `<home>`으로 치환했습니다.
정리 스크립트의 버그로 JSON·JSONL 파일이 한 번 비워졌습니다. `result.json` 복사본은 원본에서 다시 만들었고, `stages.jsonl`, `cleanup.json`, `dap-*.jsonl`, `d1-*.jsonl`은 당시 콘솔 출력이 남은 세션 기록에서 복원했습니다.
따라서 복원한 `stages.jsonl`에는 `utc`·`command` 필드가 없습니다. `dap-before-fix.jsonl`은 당시 출력한 앞 3줄만 있습니다.

W3 대규모 분석, Phase E, `main` 병합, 릴리스는 실행하지 않았습니다. 연구 저장소와 기존 원자료는 변경하지 않았습니다.
