# 07. 추가 실험 후보 (계획만; 이번 단계에서 실행하지 않음)

| ID | 후보 | 우선순위 |
|---|---|---|
| R1 | v0.2.0 대표 탐색 시나리오 과제 비교(스크립트 기반 정성/조작 수, 사용자 연구 아님) | REQUIRED FOR CURRENT CLAIM (비교 주장을 한다면) |
| R2 | Static/Runtime Compare 검증(알려진 호출 경로 fixture에서 분류 정합성) | REQUIRED FOR CURRENT CLAIM (Compare를 기여로 쓴다면) |
| R3 | v0.2.0 분석·렌더링 성능 재측정(분석 / WebGL 프레임 분리) | RECOMMENDED |
| R4 | Semantic Zoom 구조 정보 보존(레벨 간 노드·엣지 집계 보존 검사) | RECOMMENDED |
| R5 | v0.2.0 analyzer Corpus A/B 정확도 | OPTIONAL (사람 검토 완료 시에만) → 아니면 FUTURE WORK |
| R6 | 실제 OSS 데모(hono, 시나리오 녹화) | RECOMMENDED |
| R7 | 사용자 연구(이해도) | FUTURE WORK (IRB 필요) |

## 상세
**R1** · RQ: 구체 프로그램 이해 과제(인자 전달 추적, 두 함수 간 경로)를 Cogic이 어떤 단계로 해결하는가. 재사용 불가 이유: E07은 구버전. 최소 범위: P13 과제 정의(task-definitions.md)를 재사용해 Cogic v0.2.0만 재실행 + VS Code 기본 기능 대조(도구 재설치 가능 시 TFF). 데이터: `docs/demo-workspace`, hono H1(`src/helper/cookie/index.ts`)·H2. 지표: 과제 성공 판정(verified/partial/fail), 스크립트 조작 수. 하네스: P13 harness 재사용 여부는 현 의존성 확인 필요(UNVERIFIED). 사람 리소스: 없음(연구자 판독). 부담: 8GB 장비에서 vite D2는 4–6분·메모리 위험 → hono/demo 한정. 윤리: 사람 대상 아님. 필요 이유: 비교 문장을 쓰려면 현재 버전 근거 필요.

**R2** · RQ: Compare 분류가 알려진 정답 경로에서 올바른가. 재사용 불가: P23 CI는 pass/fail E2E이지 분류 정확도 측정이 아님. 범위: 합성 fixture 5–10개(직접 호출, 비동기, 콜백, 미매핑, 경로 밖 호출)에서 기대 분류 표와 일치율. 하네스: `e2e/p22-runtime-observation`, `e2e/p20-graph-debugger-fixture`. 지표: 기대 분류 일치 수, 미매핑·ambiguous 수. 한계: 샘플은 trace가 아니므로 "recall" 주장 금지. 부담: 중간(실제 VS Code 디버그 세션 필요).

**R3** · 분석(Node)과 렌더링(실제 VS Code, E13 harness) 분리, v0.2.0 VSIX 사용, 반복≥3, 환경 기록. 재사용 불가: E02–E06은 구 analyzer. 대상: demo, hono, excalidraw. 부담: 큰 프로젝트는 메모리 가드 필요.

**R4** · 레벨 전환 전후로 `edgeAggregation` 멤버 ID 합집합이 원 엣지와 같은지 단위 검증 + 대표 그래프. 코드 단위 테스트로 가능(저비용).

**R5** · 04의 조건 1–7 선행. 선행 미충족 시 수행하지 않는다. 사람 검토자 필요.

**R6** · 08의 시나리오를 hono에서 녹화. P23-C 캡처 파이프라인 재사용 가능.

**R7** · IRB 승인 후 별도 승인으로만. 이번 범위 밖.

## 이번 단계 허용 범위
기존 결과 무결성 확인과 경량 재집계만(EXP-02 재집계 완료). 무거운 벤치마크·대규모 재분석·사용자 연구는 별도 승인 필요.
