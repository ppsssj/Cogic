# PIT-01A — Product Integration Readiness

대상: `feat/product-refinement`의 `f12b2f53d23f901c7bbda27ddbdfca7e75db1d74` (시작 시 clean, `github`와 동일), Draft PR #116. 실행일 2026-12-13. 제품 코드와 테스트는 변경하지 않았다.

## 판정: ENVIRONMENT_BLOCKED

의존성 설치, 전체 타입 검사, 확장 lint는 통과했다. webview lint 중 메모리 보호 중단이 발생해 그 지점에서 종료했다. **빌드, 테스트 회귀, VS Code·DAP 검증은 실행하지 않았다.** 제품 결함이 발견되어 중단한 것은 아니다.

## 1. 진입 조건

| 항목 | 확인 |
|---|---|
| 가용 메모리 | 시작 시 2,048–2,069MiB (30초 표본), 전체 8,136MiB. 첫 단계 직전 1,751MiB |
| 사용자 VS Code | 실행 중인 `Code` 프로세스 없음 |
| Node / npm | 24.12.0 / 11.6.2 |
| VS Code | 설치본 1.149.0. 테스트용 다운로드본은 이 checkout에 없음 |
| 디스크 여유 | 26GiB |
| 의존성·빌드 | 시작 시 `node_modules`, `out`, `media` 모두 없음 |

## 2. 실행 결과

각 단계는 `700MiB + 예상 피크` 이상일 때만 시작하고, 300ms 간격으로 가용 메모리를 표본 추출해 750MiB 미만이면 해당 단계의 프로세스 트리만 중단했다. 750MiB는 700MiB 보호선에 둔 여유다.

| 단계 | 결과 | 시작 / 최저 가용 MiB |
|---|---|---|
| `npm ci` (루트) | PASS | 1,751 / 1,451 |
| `npm ci` (`webview-ui`) | PASS | 1,645 / 975 |
| `tsc -p ./ --noEmit` (확장 전체, 테스트 포함) | PASS | 1,499 / 1,092 |
| `tsc -b` (webview) | PASS | 1,512 / 941 |
| `npm run lint` (확장) | PASS, 오류 0 · 경고 91 | 1,504 / 980 |
| `npm run lint` (webview) | **MEMORY_GUARD** | 1,491 / **718** |

webview lint 로그에는 중단 전에 `오류 0 · 경고 7` 요약이 출력됐다. 프로세스가 중단되어 정상 종료 코드가 없으므로 PASS로 기록하지 않는다. 최저 표본은 718MiB로 700MiB 선 아래로 내려가지 않았다. 표본 사이의 값은 알 수 없다.

경고는 해결하거나 이번 변경 이전과 비교하지 않았다.

원본: [stages.jsonl](pit-01a-evidence/stages.jsonl)과 같은 폴더의 단계별 로그.

## 3. 미실행

| 항목 | 상태 |
|---|---|
| webview·확장 빌드, `media` 복사 | NOT_RUN |
| 기존 테스트 회귀 (PRL 합성 테스트 포함) | NOT_RUN. 마지막 결과는 [PRL-01B](PRL-01B.md)의 이전 HEAD 실행 |
| 격리 VS Code 프로필, 소형 fixture | NOT_RUN |
| D1 패널 종료·늦은 응답 | NOT_RUN (합성 검증만 존재) |
| D2 기존 stop 제외·새 stop 수집 | NOT_RUN (합성 검증만 존재) |
| 실제 DAP 수명주기 | NOT_RUN |
| PRL-C1 이벤트 순서 | NOT_RUN, 후보 상태 유지 |

중단 후 가용량은 1,867MiB였고 남은 프로세스는 없었다. 회복했지만 지침에 따라 재시도하지 않았다. 다음 단계인 webview 빌드의 시작 기준은 1,600MiB(예상 피크 900MiB는 추정)였다. VS Code 단계는 과거 작은 스모크에서 약 2.3GiB가 861MiB까지 내려간 기록([PRM-01A](PRM-01A.md) §I)이 있어 더 큰 여유가 필요하다.

## 4. 유지되는 미해결 항목

- **GitGuardian:** 대상 HEAD의 검사는 `fail`이다. 경보 상세는 확인하지 않았고, 우회하거나 성공으로 처리하지 않았다.
- PRL-C1–C4, 사용자 분석 취소 UI.
- W3 대규모 평가. Phase E는 실행하지 않았다.

## 5. 재개 조건

- 시작 시 가용 메모리 약 2.5GiB 이상(VS Code 단계 기준의 추정)을 확보하고 WSL, 브라우저 등 배경 부하를 사용자가 정리한 상태.
- 또는 메모리가 더 큰 별도 장비.
- 의존성은 이 checkout에 설치돼 있다(Git 제외 대상). HEAD와 lockfile이 같으면 webview lint 재실행, 빌드, 회귀, VS Code 순서로 이어간다.
- 테스트 러너 `scripts/run-vscode-tests.mjs`는 VS Code를 `.vscode-test`에 내려받고 그 다운로드본의 `product.json`을 수정한다. 설치본에는 적용하지 않는다.
