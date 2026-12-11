# 07. 최신 제품(v0.2.0, main 7d9ec5c) 조사: 릴리스, Export, Provenance

## 1. 기준 정정
- R08 제품 기준은 `346bcc6`(`feat/p18g-integration`)였다. 실제 최신: **v0.2.0 = `ef26a8a`(PR #115 merge, 태그 `v0.2.0`)**, main은 **`7d9ec5c`**(릴리스 보고서 커밋). 이번 읽기는 읽기 전용 worktree `C:\dev\p13\p21a-stability`(= `7d9ec5c`, 상태 clean)에서 했다. 제품 코드 수정 없음.
- `346bcc6..7d9ec5c`: 커밋 282개, `src`·`webview-ui/src`에서 99개 파일 +8,896/−1,234. 신규 영역: 아키텍처(`src/architecture/*`), 그래프 디버거(`src/graphDebugger/*`), 런타임 관찰(`src/runtime/*`), Export(`src/shared/export*.ts`, `webview-ui/src/export/*`).
- **R08의 probe와 일부 서술은 구 기준 코드로 만들어졌다**(R07의 런타임·Export 모듈 읽기는 최신 쪽이었을 가능성이 높으나 이번에 재확인하지 않았다).

## 2. P25 릴리스 보고서 (`docs/p25/P25_RELEASE_REPORT.md`, 27줄 전체 읽음)
[확인 — 문서 기록. 본인이 재실행하지는 않음]
- 0.2.0, 2026-12-10, `ppsssj.cogic`. VSIX 5,235,923 바이트, SHA-256 `05361d40…a0ba57`, 233개 파일.
- CI: package/fidelity/closure/ux 다수 성공, **레거시 진단 잡 8개 실패("수리하지도 숨기지도 않음")**, 전체 run은 Failure.
- 설치형 스모크(Windows 11): fidelity 61 PASS/0 FAIL, smoke-vsix 7 PASS, CSP 위반 0. Marketplace 설치 확인 7 PASS.
- **수용된 잔여 위험:** 8개 실패 하네스(미검증), React Flow F6 상호작용 확인, 미저장 버퍼·multi-root·서브모듈은 **단위 테스트만**, macOS 미검증, Windows 1대 스모크, **대형 실프로젝트·장시간 세션 미측정**.
- **기능 동결:** 0.2.0 이후 새 기능 없음. "웹사이트, SEO, FSE 연구는 별도 프로젝트".
- 평가 [추론]: 릴리스 문서가 실패와 미검증을 그대로 드러내는 방식은 이 저장소의 일관된 태도다. 연구 신뢰성의 보조 근거이지 기여는 아니다.

## 3. Marketplace 상태 [확인: 공개 API 조회, 2026-12-12]
`ppsssj.cogic` 확장 1건, 버전 `0.2.0`만 존재. 통계(조회 시점): install 35, downloadCount 437, ratingcount 1(평균 4.0), updateCount 31. **해석 주의:** 이 수치가 외부 사용자 규모인지, 개발자 본인 설치·업데이트·VSIX 직접 다운로드를 포함하는지 **알 수 없다.** 채택·유용성 증거로 쓸 수 없고 "공개 배포 사실"만 주장 가능. (R08에서 "게시 여부 미확인"이라 한 것은 이로써 해소.)

## 4. Export 구조 (읽은 파일: `exportSnapshot.ts` 앞 70줄, `exportProvenance.ts` 전체 92줄, `exportReport.ts` 앞부분, `exportPortable.ts` 앞 40줄, `exportProvenance.test.ts` 전체)
[확인]
- **하나의 공통 `ExportSnapshot`(스키마 `cogic.export.v2`)** 를 한 번 만들고, 독립 writer(Graph Data JSON, Analysis Report HTML, SVG 메타데이터)가 이를 쓴다. 불변 입력: 그래프 정체성(revision, depth, analysisAt, runtimeSessionId), 뷰 상태(모드: explorer/static/runtime/compare/architecture, 의미 수준, 필터, 접힘 상태), 선택적 분석 요약(정적 경로, 관찰 비교, 아키텍처 지표), 출처 사실.
- **포터블 ID와 경로 제거:** `PortableIds`가 절대 경로를 루트 상대 ID로 바꾸고 자유 텍스트의 절대 경로 토큰을 스크럽한다. 스냅샷에 `privacy: { absolutePathsRemoved, sourceTextIncluded: false, runtimeValuesIncluded: false }`를 싣는다. 원격 URL의 자격증명·쿼리는 제거(테스트로 확인).
- **모드별 한계문(`MODE_LIMITATIONS`)이 산출물에 포함된다.** 예: compare 모드 "'Static Only' means no observation matched it; it does not mean the relation is not executable.", "Relation counts and observation counts are reported separately and must not be added together."; runtime 모드 "Absent observations do not mean a relation never executes."
- **HTML 보고서:** 단일 파일, 네트워크 없음·외부 자산 없음, 동적 문자열 이스케이프, 내장 JSON을 `textContent`로만 읽는 뷰어 스크립트(주석·코드 확인).

## 5. Provenance 규칙 (`exportProvenance.ts`)
[확인 — 소스와 단위 테스트]
- 상태 5종: `verified | unverified | local-only | modified | unavailable`. `sourceStateFor(repo, file, analysisAt)`는 **VS Code git API로 수집한 사실만** 사용(셸·네트워크 없음, 주석 명시).
- 보수적 규칙(테스트가 하나씩 단언):
  - Git 저장소가 아니거나 커밋이 없으면 `unavailable`.
  - 편집기에 저장 안 된 변경, 미추적 파일, 커밋 안 된 변경, 분석 후 변경, 분석 후 HEAD 변경 → `modified`.
  - **호스트가 Git 변경을 관찰하기 전에 분석이 시작됐으면 `unverified`**(그 이전의 변경을 배제할 수 없기 때문). 분석 후 변경이 되돌려지거나 커밋된 경우도 "일치"로 보고하지 않음(`cleanedAt >= analysisAt` → `modified`).
  - 원격 없음/미푸시 → `local-only`. 원격 추적 브랜치에 포함됨 → `verified`(**원격에 접속하지 않았음을 문구에 명시**). 업스트림 없음 → `unverified`.
- **GitHub 퍼머링크는 상태가 허용할 때만** 만든다(`modified`·`unavailable`이면 링크 없음; 지원 안 하는 호스트·커밋 형식 검증 실패 시 사유와 함께 null). URL이 독자에게 도달 가능함을 증명하지 않는다고 주석에 명시.
- **한계 [추론]:** `verified`는 "분석 시점의 소스가 마지막으로 가져온 원격 추적 브랜치의 커밋과 같다고 *관찰 가능한 범위에서* 판단"이라는 뜻이지 내용 해시 비교가 아니다(분석 시점 파일 내용의 해시를 기록·비교하는 코드는 읽은 범위에서 보지 못했다). 호스트 활성화 이후의 관찰에만 의존한다.

## 6. 선행연구 확인 (한 번의 검색, 비체계적)
"분석 결과의 소스 상태(최신성) + 퍼머링크 + 내보내기" 조합의 **직접 선행은 이 검색에서 나오지 않았다.** 근접 계열: 시각화 provenance 시스템(VisTrails, Trrack: 상호작용 이력 재현), 도표 메타데이터와 앱 버전 기록 권고(Cellucid 문서). 이들은 **상호작용·데이터 provenance**이며 "코드 분석 결과가 현재 소스와 일치하는가"를 상태로 판정하는 것은 아니다. **한 번의 검색이므로 "없다"가 아니라 "찾지 못했다"이다.** Visual Studio Code Map의 "오래된 맵" 경고 문구(R08 검색)는 가장 가까운 상용 사례(버전 불일치 경고, 이분법 수준으로 추정, 내부 규칙 미확인).

## 7. probe 재실행 (최신 `7d9ec5c`의 `out/`, 갱신 시각 2026-12-10)
`probe/partition_probe_v2.js`, 출력 `probe/partition_probe_v020_output.txt`.
- Cogic `src`(138파일·관계 815), `webview-ui/src`(43파일·1632), 데모(16파일·42) × 6개 상태: **분할 위반 0, 그려진 간선 종류 위반 0.** 접으면 실제로 집계됨(예: src 815개 → 파일 수준 간선 10 + 그룹 내부 731).
- **새로 확인한 점(중요한 뉘앙스):** 기본 구조 수준에서도 `excluded`가 있다(src 65개 ≈ 8%). 사유 분포(src): self-loop 24(calls 5, dataflow 19), hidden-member-endpoint 41; (webview) file-endpoint 40, self-loop 6, hidden-member-endpoint 7. 즉 "정확히 한 범주"는 **일부 관계를 의도적으로 그리지 않는 정책을 포함**하며 이유가 기록된다. 이 정책이 사용자에게 어떻게 보이는지(제외 수·사유가 화면에 있는지)는 이번에 확인하지 않았다.
- 한계(재차): 같은 개발자의 검사기, 자기 코드·소규모 데모만, 외부 프로젝트·반례 탐색 없음.
