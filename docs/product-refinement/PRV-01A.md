# PRV-01A — Source Provenance Verification

작업 경로는 `C:\dev\p13\cogic-refinement`, 브랜치는 `feat/product-refinement`다. 기준 HEAD는 `8636fa87206b0577e7a8d682365207c01addd790`이며 대상은 [Draft PR #116](https://github.com/ppsssj/Cogic/pull/116)이다. [PRA-02](PRA-02.md)의 I09 검증 계약을 적용했다.

## A. 기존 검증의 문제

| 대상 | 확인한 제약 |
|---|---|
| `e2e/p24c/run.mjs`의 `states()` | basename으로 행을 축약한다. 동일 basename이 덮어써질 수 있고 repo commit은 7자리로 줄인다. `x.link`는 Graph Data 파일 행의 필드가 아니어서 링크가 실제로 없는지를 입증하지 않는다. |
| P-submodule | 대상 `lib.ts`가 `undefined`인 경우도 PASS 조건에 포함했다. 저장된 `fidelity-webgl.json`의 PASS 행에는 `lib.ts`와 child repo가 없다. 실제 child 정의/관계/출처는 이 기록으로 확인할 수 없다. |
| P-cache-restored | 저장 증거에 hit와 HEAD 변경 사유가 있다. 판정은 hit 목록과 대표 파일의 비검증 상태를 검사했다. 요청별 Program 생략, 전체 대상의 상태, 새 graph 적용 및 Export `identity.analysisAt`의 보존을 한 번에 검증하지는 않았다. |
| P-unsaved-buffer / multi-root | 미저장 버퍼는 기존 하네스가 패널과 편집기를 함께 구동하지 못해 SKIP이었다. multi-root의 기존 snapshot 단위 테스트는 portable ID의 충돌 여부를 다뤘다. 실제 분석 관계와 각 Git repo를 잇는 검증은 남아 있었다. |
| Export helper 및 기존 단위 테스트 | `e2e/lib/exportInspector.mjs`는 패널·출력·저장 구동용이다. `exportProvenance.test.ts`의 상태/링크 규칙과 `exportSnapshot.test.ts`의 직렬화·링크 검증은 유효하다. 디스크·소유 repo·원본 관계의 증거는 별도 선행 검사가 필요하다. |

`P24-C2_RELEASE_GATE.md`와 저장된 P24 결과는 변경하지 않았다. 기존 cache 수정은 분석 요청이 시작된 `analyzedAt`을 결과 캐시에 보존한다. Export의 `identity.analysisAt`은 분석 시각이고 `exportedAt`은 저장 작업의 별도 시각이다.

## B. 새로운 선행 assertion

1. 대상은 절대 경로의 실재 파일이어야 한다. Git이 반환하는 실제 repo root, repo-relative path, 전체 HEAD SHA를 대조한다.
2. 원본 GraphPayload에서 경로·이름·종류·range가 맞는 정의와 호출자를 각각 하나 찾는다. `external` 및 file placeholder를 제외한다. 기대 kind, 실제 source/target 및 ID에 맞는 관계가 한 개여야 한다.
3. 같은 정의와 관계를 Graph Data의 portable 경로와 ID로 대조한다. Export가 사용한 root 목록과 원본 ID 순서로 portable mapping을 만든다. 정의만 있거나 관계가 별도 파일을 가리키면 실패한다.
4. `provenance.files`에 해당 portable 경로의 행이 정확히 하나 있어야 한다. 파일 행 및 연결 repo의 full commit, repo-relative path, repo의 remote identity와 상태, 파일의 state/reason을 검사한다. 전체 provenance 상태를 개별 판정과 별도로 검사한다.
5. 링크는 같은 snapshot의 `sourceLinkFor` 값 또는 HTML의 node-link 데이터로 검사한다. Submodule은 별도로 superproject의 mode 160000 gitlink와 child HEAD를 대조한다.

실패 코드는 `DISK_FILE`, `DISK_REPO`, `GRAPH_DEFINITION`, `GRAPH_RELATION`, `EXPORT_DEFINITION`, `EXPORT_RELATION`, `EXPORT_FILE_CARDINALITY`, `EXPORT_REPOSITORY`, `EXPORT_COMMIT`, `EXPORT_STATE`, `EXPORT_REASON` 등으로 구분한다. 선행 증거가 누락되면 상태 검사에서 통과할 수 없다.

## C. 변경 파일과 구현

- `e2e/prv-01a/assertProvenance.mjs`의 `assertProvenance`, `assertGitlink`, `assertCacheHit`를 후속 Capture 검증에 재사용할 수 있다.
- `e2e/prv-01a/fixture.json`과 `provenance.test.mjs`는 소스, 로컬 Git fixture, 양성/음성 변형, 상태 및 Export 단언을 제공한다. 기본 suite의 그래프는 고정 모델이다. 선택적 단일 파일 사례는 현재 analyzer가 만든 payload를 직접 검사한다.
- [PRV 하네스 실행 및 실제 드라이버 연결](../../e2e/prv-01a/README.md)에 실행 방법과 실제 캡처 지점을 정리했다.
- [PRI-01C fixture 보존 기록](../../e2e/pri-01c/README.md)과 `browser-fixture.original.cjs`에 복구한 원본 소스를 별도로 보존했다. 기존 실행 로그 파일은 발견되지 않았다. README의 결과는 당시 도구 출력의 기록이며, PRV에서 Chromium을 다시 실행하지 않았다.

## D. 정상·음성 대조 결과

새 기본 suite 8개와 현재 analyzer의 선택적 단일 파일 사례 1개가 통과했다. 기존 provenance/snapshot 단위 테스트 10개도 통과했다. 모든 음성 변형이 기대한 단계에서 거부됐다. 대상 파일 누락, 정의 및 호출 누락, placeholder, Export 정의/관계/파일 항목 누락, 같은 basename의 다른 경로, 중복 파일 행, 잘못된 repo/path/commit/state/reason/link/전체 상태를 포함한다. cache 증거의 다른 요청 hit, miss, Program 재생성, 그래프 적용 누락, t0 덮어쓰기, 간선 변경, 두 번째 대상 상태 사유 오류도 거부됐다.

## E. 시나리오별 검증 상태

| 사례 | 이번 실행 결과 | 실제 VS Code |
|---|---|---|
| T1 clean tracked | PASS. 로컬 Git과 고정 모델을 검사했고, 별도 실행에서 현재 analyzer의 실제 `callA → sourceA` 그래프와 verified Graph Data까지 확인했다. 코드가 직접 반환한 snapshot이며 Git facts는 테스트가 공급했다. | NOT_RUN |
| T2 미저장 | PASS, 입력 모델. 디스크에는 원래 함수가 남고 버퍼용 고유 정의·호출 모델은 실제 snapshot writer를 거쳐 `modified` 및 unsaved 사유가 된다. | NOT_RUN · 실제 편집기 버퍼 분석 미검증 |
| T3 분석 후 저장 | PASS, 로컬 파일 저장과 같은 graph/identity 재사용. dirty 및 uncommitted 사유 확인. | NOT_RUN |
| T4 수정 및 되돌림 | PASS, 로컬 Git dirty→clean. 실제 `GitTracker` 및 `collectExportProvenance`를 Git API test double에 연결해 이벤트 수신과 `cleanedAt` 기록을 확인했다. 상태/Export fixture는 revert 사유를 대조했다. | NOT_RUN · built-in Git API의 실제 이벤트 전달 미검증 |
| T5 HEAD 이동 | PASS, empty commit 후 두 파일의 바이트와 mtime 동일. 변경된 full HEAD와 기존 분석 시각에서 해당 파일 모두 HEAD-changed 사유로 modified. | NOT_RUN |
| T6 cache hit | PASS, 저장된 요청 증거 형식의 합성 trace와 음성 대조. | UNVERIFIED · 실제 현재 브랜치 cache hit 미실행 |
| T7 Multi-root | PASS, 실제 별도 repo 두 개와 동일 basename, 서로 다른 commit, B만 dirty인 대조. 고정 그래프와 JSON을 각 repo로 연결했다. | NOT_RUN · 실제 workspace 로드 및 교차 분석 미검증 |
| T8 Submodule | PASS, 로컬 submodule의 실재와 gitlink/child HEAD, 고정 그래프와 JSON의 child repo 귀속. upstream 유무에 따른 unverified/verified 대조도 확인했다. | NOT_RUN · 내장 Git API의 child repo 발견과 실제 분석 미검증 |
| T9 링크/개인정보 | PASS, 실제 `sourceLinkFor` 및 HTML의 node-link 일치, 절대 경로/fixture credential 미노출, modified 링크 없음. | NOT_RUN · 실제 저장/열기 E2E 미검증 |

## F. 제품 결함 발견 여부

이번 실행에서 신규 제품 판정 결함은 확인되지 않았다. 확인된 문제는 기존 하네스가 대상 부재나 느슨한 조건으로 통과할 수 있다는 점이다. 제품 소스 및 Provenance 정책에는 변경이 없다.

## G. Cache hit 범위

초기 miss와 Program 생성, 후속 hit 및 Program/재분석 시작 이벤트 부재를 요청 ID별로 확인한다. `t0 < HEAD 변경 ≤ hit` 및 `exportedAt`과의 순서를 대조하고, 두 요청에 각각 실제 적용 이벤트와 다른 graph revision을 요구한다. 두 원본/portable 그래프의 정의 및 관계 ID 집합은 동일해야 한다. 새 Export의 `identity.analysisAt`은 t0여야 하며 모든 대상이 새 HEAD와 정확한 HEAD 변경 사유를 갖는 modified 상태여야 한다. fixture trace로 이 계약을 검증했다. 현재 빌드의 host 캐시 동작을 실행한 증거는 없다.

## H. Multi-root 및 Submodule 범위

T7은 `src/shared.ts` 두 파일을 서로 다른 root와 full HEAD로 확인했다. 두 root를 알려준 portable mapping과 하나만 알려준 mapping을 각각 검사했다. T8은 로컬 child를 초기화하고 실제 부모 gitlink의 값과 child HEAD를 대조했다. 부모 커밋과 child 커밋을 구별했고 `lib.ts`가 child repo의 경로임을 검사했다. child가 Git API 또는 실제 분석에서 누락되는 경우를 성공으로 분류할 수 없다.

## I. Git 출처 해석

`collectExportProvenance`는 로컬 Git API, 편집기 상태와 파일 mtime을 읽는다. `sourceStateFor`의 verified는 추적 중인 clean 파일과 관찰 가능한 변경 이력, 로컬 upstream 정보에 따른 상태다. `sourceLinkFor`의 URL은 로컬 사실로 구성한 커밋 링크다. 원격 파일 존재, 콘텐츠의 암호학적 동일성, 접속 가능성, 모든 Git 작업에 대한 관찰 완전성은 별도 문제다. 테스트에서 설정한 remote-tracking ref는 모두 로컬 fixture의 상태이며 외부 전송은 없었다.

## J. Phase E 인계

P24의 basename 기반 판정과 대표 파일 비교는 새 하네스에 이식하지 않는다. 정확한 파일/정의/호출 원본 ID, portable ID 및 child repo를 요구한다. Graph Data에서 링크 속성의 부재를 검증 근거로 사용하지 않는다. 호환 빌드에서 실제 GraphPayload/Export/요청 로그를 확보할 때 [캡처 연결 절차](../../e2e/prv-01a/README.md)를 사용한다. P24 및 PRI-01A/B/C의 검증 기록을 유지했다. Phase E는 실행하지 않았다.

## K. 누적 미실행 및 환경

700MiB 보호 기준을 유지했다. 작업 시작 가용량은 936MiB, 선택적 단일 파일 analyzer 실행 시작 1,053MiB, 샘플 기준 최저 1,019MiB였다. 격리된 Git fixture와 작은 analyzer 실행을 순차 수행했다. 현재 브랜치와 일치하는 실행용 VS Code 빌드 및 통합 실행 준비는 확인되지 않았다. 기존 설치본이나 과거 P24 산출물을 현재 브랜치 실행 결과로 재사용하지 않았다.

실제 VS Code UI/Export E2E, 수정 전후 분석 전체 비교, 실제 DAP 수명주기, 두 렌더러 통합 표현, 전체 빌드 및 타입 검사는 **NOT_RUN**이다. 이전 `runtimeObservationLifecycle.test.ts`의 VS Code API 환경 차단 상태도 유지한다.
