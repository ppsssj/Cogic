# 제품 동결 보고서

- 일자: 2026-12-14
- 상태: **Cogic 0.3.0을 연구용 기준 버전으로 동결했습니다.** `main` 병합, `v0.3.0` 태그, GitHub Release, Marketplace 배포를 마쳤습니다.

## 1. 동결 대상

| 항목 | 값 |
|---|---|
| 제품 커밋 | `bdfedafe505d3759ec9b37a2bd7493898528d7aa` (PR #116 병합 커밋, 태그 `v0.3.0`) |
| 버전 / 확장 ID | 0.3.0 / `ppsssj.cogic` |
| VSIX | `cogic-0.3.0.vsix`, 5,244,525 bytes |
| SHA-256 | `b59a1f8bce6f66c7eb2120c8c10ab6dad7872ae052c98f05de31b706388ea025` |

**배포본과 연구 평가용 VSIX는 같은 파일입니다.** 병합된 `main`에서 한 번만 만들었고 다시 빌드하지 않았습니다.

| 확인 | 결과 |
|---|---|
| GitHub Release `v0.3.0` 첨부 파일의 digest | 위 SHA-256과 일치 |
| Marketplace 공개 버전 | 0.3.0 `validated` (2026-12-14T11:34:03Z) |
| Marketplace에서 내려받은 VSIX의 SHA-256 | 일치 |
| 격리된 위치에 `ppsssj.cogic`으로 설치 | 0.3.0, `out`·`media` 92개 파일이 VSIX와 동일 |

- 이 커밋 뒤의 `main` 커밋은 문서·증거만 담습니다.
- 동결 전에 만든 `0.2.0-research-*` VSIX 두 개는 **사용하지 않습니다.**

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

**0.2.0 영향:** 태그 `v0.2.0`의 코드에 같은 비교문이 있습니다(`v0.1.0`에는 없습니다). **0.2.0을 직접 실행해 재현하지는 않았습니다.** 0.2.0에서 만든 export의 `verified` 표시는 신뢰하지 마십시오. 0.3.0에서 수정했고 CHANGELOG와 릴리스 노트에 적었습니다. 언제부터 생긴 문제인지는 조사하지 않았습니다.

## 4. 검증 결과

| 검증 (버전 0.3.0) | 결과 |
|---|---|
| Build, Type Check(extension·webview), Lint | 통과, lint 오류 0 |
| VS Code 단위 테스트 | 527 통과, 0 실패 |
| Node 테스트(navigation, provenance, measured nodes, types) | 32/32 |
| PRL-01A/B harness | 44 통과, 0 실패, 1 TODO(PRL-C1 가정 순서) |
| 통합 / Graph Debugger 경로·Runtime follow 중 Fit | 렌더러별 16/16, 8/8 |
| Aggregate Inspector / WebGL drill-down | 46/46, 15/15 |
| **릴리스 VSIX 설치**: export·출처 | WebGL 76/76, React Flow 18/18 |
| **릴리스 VSIX 설치**: 패널·그래프·닫기/재열기 | WebGL 12/12. React Flow는 아래 참조 |

설치 검증은 격리된 `--user-data-dir`/`--extensions-dir`에 VSIX를 설치하고 `--extensionDevelopmentPath` 없이 실행했습니다.

**React Flow 설치 점검의 간헐적 실패**

- 릴리스 VSIX의 첫 실행은 9 통과, 1 실패였습니다. 패널을 닫고 다시 여는 반복 중 명령 팔레트가 30초 동안 보이지 않았습니다. `b995beb` 빌드에서도 같은 증상이 한 번 있었습니다.
- 진단용 harness(실패 시 상태 기록 후 키 재입력)로 6회 실행했습니다. 5회는 12/12였고, 1회는 첫 `Ctrl+Shift+P`에 반응이 없었으나 **두 번째 입력에 바로 열렸습니다.** 당시 포커스는 코드 편집기, Cogic 탭은 열린 상태였고 확장 로그·webview 오류는 없었습니다.
- UI 정지가 아닌 키 입력 1회 유실로 보고 배포를 진행했습니다. **유실 원인은 확인하지 못했고**, 사람이 직접 조작할 때도 생기는지는 확인하지 않았습니다. Backlog에 넣습니다.

## 5. GitGuardian

- 탐지: 커밋 `e6ede70`, `e2e/prv-01a/provenance.test.mjs`의 Git remote URL. 인증 정보 누출을 검사하는 **테스트용 가짜 값**이며 실제 토큰 형식이 아니고 네트워크에 쓰이지 않습니다. 폐기·교체 대상이 없습니다.
- 처리: 사용자가 incident 43144461을 Ignored(Test credential)로 처리했습니다. PR을 닫았다가 다시 열어 재검사했고 `77af000`과 `fa9df8f`가 `success`였습니다.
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
5. React Flow에서 관찰한 키 입력 유실의 원인 확인(§4).
6. PR에서 빌드·테스트를 실행하는 CI 구성(현재는 작업 PC 결과만 있음).

## 8. 증거

`release-0.3.0-evidence/` (0.3.0 최종 검증), `freeze-evidence/` (동결 전 검증과 결함 재현). (경로·사용자 이름 익명화). 메모리 보호 기준을 지켜 순차 실행했고 `stages.jsonl`에 단계별 기록이 있습니다.
