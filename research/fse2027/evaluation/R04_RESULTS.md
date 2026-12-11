# R04 결과 — Semantic Zoom 표현 불변식

- 프로토콜: `R04_PROTOCOL.md` (커밋 871e8ff, 측정 전 고정). 제품 v0.2.0 = `ef26a8a`. 실행: Node v24, v0.2.0 `src/shared/*`를 out-of-tree tsc로 컴파일해 호출(제품 빌드·VS Code 미사용).
- 하네스: `raw/r04/run-r04.cjs`, 보정 보충: `raw/r04/run-r04-amend.cjs`. 원본 출력: `raw/r04/out/r04-results.json`(+ `.ORIGINAL.json` 보존). 경로는 `<REPO>`/`<HONO>`로 치환(재현 시 환경에 맞게 설정).
- 재현: `EVAL_OUT=<tsc 출력> EVAL_NODE_MODULES=<typescript 위치> node raw/r04/run-r04.cjs raw/r04/out`

## 결과 요약
| Fixture | 노드 | 관계 ID | 레벨×상태 | I1–I10 위반 |
|---|---|---|---|---|
| F1 synthetic(자기루프·누락끝점·중복ID 포함) | 11 | 10 | 8 | 0 |
| F2 demo Depth1 | 18 | 42 | 8 | 0 |
| F2 demo Depth2 | 48 | 60 | 8 | 0 |
| F3 hono(cookie) Depth1 | 21 | 64 | 8 | 0 |

(상태 = 사용자 접힘 없음/있음; 3회 반복 결과 동일; 96 행.) 모든 레벨에서 관계 ID가 drawn/internal/excluded 중 정확히 하나로 분할됨(I3·I5), 집계 멤버 ID 중복 0, 입력 그래프 해시 불변(I1), 레벨 왕복·입력 순서 셔플 후 동일(I8), 사용자 접힘 유지(I9), 토글 후에도 분할 유지(I10). 레벨별 관계 수(예: hono Depth1 file/folder: 64 관계 → drawn 6개 선(멤버 48) + internal 16; 최대 집계 20)는 `r04-results.json`.

## 사전 기대와 다른 점 (사후 보정 A1 — 원 결과 보존)
원 실행에서 **1건 위반(ORACLE selfLoopExcluded)**: F1의 자기루프 e9(fa1→fa1)를 File 레벨에서 `excluded:self-loop`로 기대했으나 실제는 `internal`.
- 원인: 내 기대 규칙이 틀림. `projectEdges`는 양끝이 같은 접힌 그룹이면 internal을 우선 분류(Symbol 레벨에서는 `excluded:self-loop`).
- 조치: 원 결과 보존, 보정 A1 기대(Symbol=self-loop, File=internal)를 보충 스크립트로 확인 → 일치. **제품 결함이 아니라 프로토콜 기대 오류**이며 분할(I3) 자체는 위반 아님. 엄격히는 프로토콜의 "위반 0건" 기준은 원 규칙상 FAIL 1건이고, 보정 후 PASS로 **사후 판정**한다.

## 의도적 생략(기록)
internal(접힌 그룹 내부) · self-loop · missing-endpoint(분석 그래프 밖) · 같은 종류만 집계(kind 혼합 없음, I4)가 정책대로 나옴. 모든 관계가 모든 레벨에 선으로 나타나지 않으며(예: hono 64→6) 이는 설계이며 정보 손실이 아니라 internal/집계로 추적 가능.

## 주장 가능 / 불가
- 가능: "v0.2.0의 Semantic Zoom 투영은 3개 실제 그래프·1개 합성 그래프에서 관계 분할·집계 멤버십·종류/방향·레벨 왕복 일관성·원본 불변 불변식을 위반하지 않았다(결정론 확인 3회)."
- 불가: 가독성·이해 향상, 모든 코드베이스 일반화, 렌더링(WebGL/RF) 정합, Inspector UI 도달성(I6은 구현과 가정 공유 — F1은 기존 테스트의 손작성 기대와 대조).

## 위협 타당성
불변식 일부가 구현 가정을 공유(I6), fixture 4개, 시각 레이어·Focus/Multi-Focus 미검증(Inspector/Focus는 미실행 → UNVERIFIED), Windows 단일 환경.
