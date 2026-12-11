# R04 프로토콜 — Semantic Zoom 표현 불변식 (측정 전 고정)

- 상태: **PRE-REGISTERED (측정 전)**. 이 문서는 결과 확인 전에 커밋한다. 결과 후 규칙을 바꾸면 "사후 개정" 절에 별도 기록하고 원 결과를 보존한다.
- 대상: Cogic `v0.2.0` (`ef26a8a`)의 `src/shared/semanticProjection.ts`, `semanticZoom.ts`, `edgeAggregation.ts`, `groupToggle.ts`, `protocol.ts`. 비교 기준(baseline) 없음: 이것은 구현이 **정의된 투영 정책**을 지키는지의 검증이다.

## 1. 연구 질문
동일한 분석 그래프를 Folder/File/Symbol/Detail로 표현할 때, 구조적 소속과 관계 집계가 정의된 투영 정책과 일치하는가?

## 2. 정의된 투영 정책 (코드 감사에서 도출; 측정 대상)
- 레벨 → 접힘 집합: `levelGroupState(level, visibleFiles, user, opened, root)`. Symbol/Detail은 사용자 집합 그대로. File은 모든 파일 그룹을 접음. Folder는 모든 *leaf 폴더*를 접고(`folderLevelCollapsedFolders`) 파일도 접음. 사용자가 접은 그룹은 어떤 레벨에서도 열리지 않음("never less").
- 노드: `projectNodes`가 모든 분석 노드를 정확히 하나의 대표(visibleId, reason: visible/file-node/class-member/file-collapsed/folder-collapsed)로 사상.
- 관계: `projectEdges`가 모든 분석 관계 ID를 **정확히 하나**의 분류로: drawn(멤버) / internal(접힌 같은 그룹 내부) / excluded(missing-endpoint, self-loop, file-endpoint, hidden-member-endpoint). 같은 kind·방향·끝점·핸들(접힘 bridge이면 라벨 무시)은 한 drawn edge로 집계. count = 고유 관계 ID 수(반복 ID 1회).
- **의도적으로 모든 관계가 모든 레벨에서 그려지지 않는다**: internal·excluded는 생략이며 이는 위반이 아니다. 생략된 관계의 분류와 개수를 기록한다.

## 3. Fixture
| ID | 내용 | 용도 |
|---|---|---|
| F1 | `src/test/semanticProjection.test.ts`의 합성 그래프를 **그대로 재현**한 11노드/11엣지(중첩 폴더, 클래스 멤버, self-loop, 중복 ID, 누락 끝점, 모듈 top-level 소스) | 의도적 생략 사례 |
| F2 | `docs/demo-workspace` (checkout.ts, Depth 1·2) — 실제 v0.2.0 analyzer 출력 | 소규모 대표 그래프 |
| F3 | hono `cd50668` (`src/helper/cookie/index.ts`, Depth 1) — 실제 analyzer 출력 | 실제 OSS. 분석은 Node에서 `analyzeWorkspaceDepth`/`analyzeWorkspaceActive` 1회만 |
레벨 4개 × fixture 3개. 사용자 접힘 상태는 (a) 없음, (b) F1/F2에서 파일 1개와 폴더 1개를 사용자가 접은 상태 두 가지.

## 4. 검증 항목과 기대 결과 (모두 "위반 0건"이 기대)
| ID | 불변식 |
|---|---|
| I1 | 입력 GraphPayload 깊은 해시가 모든 레벨 계산 전후 동일(불변). |
| I2 | node ID 유일, `projectNodes` 크기 = 노드 수, 모든 대표 ID는 (노드 ID) 또는 (`file:`/`folder:` 그룹 ID) |
| I3 | `checkEdgePartition` 문제 0건 (모든 관계 ID가 drawn/internal/excluded 중 정확히 하나) |
| I4 | `checkDrawnEdgeKinds` 문제 0건 (drawn edge가 다른 kind를 합치지 않음, 멤버 끝점 보존) |
| I5 | 모든 drawn edge: `aggregated == (members.length>1)`, 멤버 ID 중복 없음; 레벨별 Σ멤버 + internal + excluded = 고유 관계 ID 수 |
| I6 | 멤버십: drawn edge의 source/target = 멤버의 원 끝점을 `projectNodes` 대표로 사상한 값(단 file 노드 끝점 예외는 사유 기록) |
| I7 | 소속 계층: 파일 → 폴더 접힘 포함. 파일 레벨 internal 관계는 폴더 레벨에서도 internal 또는 더 큰 그룹 내부. Folder 레벨에서 같은 대표를 공유하는 두 노드는 File 레벨에서 같은 폴더에 속함 |
| I8 | 결정성/복귀: symbol→file→folder→file→symbol 순서로 각 레벨 결과를 계산해 처음 계산과 깊은 동일. 입력 edge 순서를 섞어도 drawn id·멤버 집합 동일 |
| I9 | 사용자 접힘 유지: 사용자가 접은 파일/폴더는 모든 레벨의 접힘 집합에 포함 |
| I10 | 그룹 토글(`applyGroupToggle`) 전후로 그래프 불변(I1)이며, 토글 후 레벨 계산이 I3–I5를 만족 |
| 기록 | 레벨별 drawn/internal/excluded(사유별) 개수, 가장 큰 aggregate의 멤버 수 |

## 5. Inspector·Focus 범위
- Inspector에서 집계된 원 관계 확인 가능성은 I3/I5의 `members`(원 ID·끝점 보존)로 **데이터 수준**만 검증한다. UI 렌더는 검증하지 않는다(UNVERIFIED).
- Focus/Multi-Focus(`focusNeighborhood.ts`): 코드 감사만 수행하고 기존 단위 테스트(`focusNeighborhood.test.ts`) 존재를 인용한다. 이번에 새 검증을 하지 않는다(NOT TESTED). 필터 적용 시 표시 정책도 NOT TESTED.

## 6. 성공/실패 기준
- **PASS**: 모든 fixture×레벨×사용자상태에서 I1–I10 위반 0건.
- **FAIL**: 한 건이라도 위반. 위반은 사례·레벨과 함께 보존하고 제품을 고치지 않는다.
- **제외 기준**: 없음(분석 실패 시 해당 fixture는 BLOCKED로 기록, 다른 fixture에서 대체하지 않음).
- 반복: 순수 함수 검증이므로 반복 3회로 결정성 확인(I8과 별도).

## 7. 한계
- 투영 정책의 *올바름*(사용자에게 유용한가)이 아니라 *정의와의 일치*만 본다. 가독성·이해도는 주장하지 않는다.
- WebGL/React Flow 렌더 결과와 레이아웃은 검증하지 않는다(렌더러는 같은 투영을 소비하나 이번엔 미측정).
- 불변식 I6의 기대 규칙은 코드 감사에서 도출했으므로, 구현과 같은 가정을 공유할 위험이 있다(독립 오라클이 아님). 이를 위해 F1은 기존 테스트의 손으로 쓴 기대(2 aggregate 등)와도 대조한다.
