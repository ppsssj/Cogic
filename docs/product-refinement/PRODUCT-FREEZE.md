# 제품 동결 보고서

- 일자: 2026-12-14
- 브랜치: `feat/product-refinement` (Draft PR #116)
- 상태: **제품 검증 완료. PR의 GitGuardian 검사는 실패 상태입니다(§5).** `main` 병합과 Marketplace 배포는 하지 않았습니다(별도 승인 필요).

## 1. 동결 대상

| 항목 | 값 |
|---|---|
| 제품 커밋 (VSIX 빌드 기준) | `76b25f5` (이후 커밋은 문서·증거만) |
| 연구용 VSIX | `cogic-0.2.0-research-76b25f5.vsix`, 5,244,006 bytes |
| SHA-256 | `75c401e3b681c3cebbfc6f994851277bf645889b42f2a5ba8f1cde7fa4246ea2` |
| 확장 ID / 버전 | `ppsssj.cogic` 0.2.0 |

- VSIX는 저장소에 넣지 않았습니다. 생성 위치는 작업 PC의 `cogic-releases` 폴더입니다.
- 버전 문자열이 배포 태그 `v0.2.0`과 같습니다. **파일 이름과 SHA-256으로 구분해야 합니다.**
- 이전 산출물 `…-b995beb.vsix`(SHA-256 `5883791939377c7be03044c2438e184fcf098660065b61c079d408bcb6bfd4c7`)는 §3 결함을 포함하므로 **사용하지 않습니다.**

## 2. 실행 환경과 설정

| 구분 | 값 |
|---|---|
| OS / 메모리 | Windows 11 Pro 10.0.26100, 8 GiB |
| VS Code | 1.149.0 (`engines`: `^1.108.1`) |
| Node / npm | 24.12.0 / 11.6.2 |
| 분석 | `cogic.analysisCache.enabled` = `true`. Graph Depth 초기값 0(이후 webview에 저장된 값). TypeScript 5.9.3 동봉 |
| 렌더러 | `cogic.experimental.renderer` = `webgl` (실패 시 React Flow). `reactflow`도 검증 |
| 표시 | `cogic.experimental.semanticZoom` = `true`, `cogic.experimental.edgeFocus` = `true` |
| 간선 경로 | `edgeRouting` = `canonical` (설정 화면에 없는 숨은 설정) |

## 3. 동결 중 발견해 수정한 결함: export 출처의 잘못된 `verified`

- **증상:** 커밋하지 않은 수정이 있는 파일을 분석해 export하면 `verified`(커밋과 일치)로 기록됐습니다. 설치본에서 5회 실행 모두 재현됐습니다.
- **원인:** `src/panel/exportProvenanceHost.ts`가 분석기 경로(`/`)와 `uri.fsPath`(Windows는 `\`)를 문자열 그대로 비교했습니다. 그래서 **수정됨, 미저장, 분석 후 되돌림** 판정이 모두 일치하지 않았습니다. 분석 뒤의 수정은 파일 수정 시각 비교로만 걸렸습니다.
- **수정:** 경로를 `uri.fsPath`로 정규화하고 Windows에서는 대소문자를 무시합니다. 같은 오판의 다른 경로를 막기 위해 export 때 `status()`로 Git 상태를 다시 읽고, 읽지 못하면 `unverified`로 둡니다.
- **테스트:** `src/test/exportProvenanceHost.test.ts` 7건. 수정 후 7/7 통과, 수정 전 코드에서는 6건 실패.
- **실제 앱:** 커밋·수정·미저장·되돌림 상태를 판정 사유까지 확인했습니다. `git.autorefresh`를 켠 실행과 끈 실행 모두 12/12.
- **기존 테스트의 허점:** 이전 시나리오는 "`verified`가 아니면 통과"여서 수정 시각만으로 통과할 수 있었고, 미저장 상태는 SKIP이었습니다. 이번에 보강했습니다.

**배포본 영향:** `main`과 태그 `v0.2.0`의 코드에 같은 비교문이 있습니다(`v0.1.0`에는 해당 비교문이 없습니다). **`v0.2.0`을 직접 실행해 재현하지는 않았고**, Marketplace 배포본과 태그의 일치 여부도 확인하지 않았습니다. 배포본의 export `verified` 표시는 신뢰하지 않는 것이 안전합니다. 언제부터 생긴 문제인지는 조사하지 않았습니다.

## 4. 검증 결과

| 검증 | 결과 |
|---|---|
| Build, Type Check(extension·webview) | 통과 |
| Lint | 오류 0 (경고는 기존 항목) |
| VS Code 단위 테스트 | 527 통과, 0 실패 |
| Node 테스트(navigation, provenance, measured nodes, types) | 32/32 |
| PRL-01A/B harness | 44 통과, 0 실패, 1 TODO(PRL-C1 가정 순서) |
| 통합(Fit·렌더러 전환·관계·Alt zoom·Graph Debugger·정지 세션) | 렌더러별 16/16 |
| Graph Debugger 경로 탐색·Runtime follow 중 Fit | 렌더러별 8/8 |
| Aggregate Inspector | 46/46 |
| WebGL drill-down | 15/15 |
| **설치한 VSIX**: 패널·그래프·닫기/재열기 | 렌더러별 12/12 |
| **설치한 VSIX**: export·출처 | WebGL 76/76, React Flow 18/18 |

설치 검증은 격리된 `--user-data-dir`/`--extensions-dir`에 VSIX를 설치하고 `--extensionDevelopmentPath` 없이 실행했습니다. 사용 중인 VS Code에는 설치하지 않았습니다.

**실패와 재실행 기록**

- `b995beb` 설치본의 React Flow 첫 실행이 2회차 반복에서 명령 팔레트를 열지 못해 중단됐습니다. 같은 조건의 재실행 2회와 최종 VSIX 실행은 통과했습니다. 원인은 확인하지 않았습니다(`vsix-reactflow-first-run-failure.log`).
- PRL-01A harness 첫 실행은 `NODE_PATH` 누락으로 전부 실패했고, 설정 후 통과했습니다.
- Fit 검증 harness는 작성 중 4회 실패했습니다(접힌 카드, View 버튼 선택자, root 고정). 제품 코드는 바꾸지 않았습니다.

## 5. GitGuardian

- 탐지: 커밋 `e6ede70`, `e2e/prv-01a/provenance.test.mjs`의 Git remote URL. 인증 정보 누출을 검사하는 **테스트용 가짜 값**이며 실제 토큰 형식이 아니고 네트워크에 쓰이지 않습니다. 폐기·교체 대상이 없습니다.
- 처리: 사용자가 GitGuardian에서 test credential로 분류했고, `63e9cf3`의 검사 결과가 `skipped`임을 GitHub API로 확인했습니다.
- **재발생:** 이후 push한 `4f127e7`의 검사는 다시 `failure`입니다. 같은 incident(43144461, 커밋 `e6ede70`)가 `Triggered`로 표시됩니다. `skipped`는 그 검사 1회에만 적용된 것으로 보입니다(추정). **PR 검사는 현재 통과 상태가 아닙니다.**
- 남은 조치: GitGuardian 대시보드에서 **incident 자체**를 test credential로 ignore 처리한 뒤 검사를 다시 실행해야 합니다.
- 이력 재작성, 문자열 난독화, 검사 비활성화는 하지 않았습니다.

## 6. 미검증 범위

- Windows 한 대에서만 검증했습니다. **macOS·Linux, 다른 VS Code 버전**은 실행하지 않았습니다.
- export 출처: multi-root workspace, 심볼릭 링크, 네트워크·WSL 경로, submodule 내부 파일의 상태별 판정, `status()` 실패의 실제 앱 재현(단위 테스트만).
- 디버거: attach 세션, Node 이외 디버거. Fit 검증은 작은 fixture 2종입니다.
- 분석 캐시: pnpm, 심볼릭 링크 의존성, `npm uninstall`.
- 대형 그래프의 깜박임은 눈으로 확인하지 않았습니다. 650-node 성능은 PIT-02F 측정 이후 다시 재지 않았습니다.
- 접근성, 다크 이외 테마의 전체 점검은 이번 동결에서 하지 않았습니다.

## 7. Backlog

1. Fit 카메라 애니메이션 중 배치 계산 약 100회 호출(PIT-02F).
2. 대형 그래프 성능 추가 개선.
3. 지원 환경 확장 검증(§6의 OS·디버거·패키지 관리자·workspace 형태).
4. webview lint 경고 정리.
5. `v0.2.0` 배포본의 §3 결함 대응(패치 배포 여부 결정).

## 8. 증거

`freeze-evidence/` (경로·사용자 이름 익명화). 메모리 보호 기준을 지켜 순차 실행했고 `stages.jsonl`에 단계별 기록이 있습니다.
