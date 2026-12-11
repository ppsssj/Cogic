# FSE-R03-E 최종 보고 — Targeted Evaluation
제품 v0.2.0 `ef26a8a`; 연구 브랜치 `research/fse2027-r01`; 프로토콜(측정 전 고정) 커밋 `871e8ff`. 순서 R4 → R2 → R1 실행; R3·R5·R7 미실행. 제품 코드·main·릴리스 태그 변경 없음. 사용자 연구 없음.

| 실험 | 결과 | 비고 |
|---|---|---|
| R4 Semantic Zoom 불변식 | 제품 위반 0 / 4 fixture. 프로토콜 기대 오류 1건(사후 보정 A1, 원본 보존) | 렌더링·Inspector UI·Focus UI 미검증 |
| R2 Compare 분류 | 17/17 일치, 3회 동일 | Node 스택(DAP 아님); C10 사전 시나리오는 설계 결함(정적 경로 없음) → 사후 비채점 보충 |
| R1 과제 비교 | Cogic Depth 2에서 T1·T3 경로, T1 인자 3구간, T4 복원; V(language service API)는 T1·T4 수동 복원, T3 미도달 | V는 UI 아님, 외부 도구 미실행, T3 V 실패 원인 미규명, 하네스 결함 실행 2회 보존 |

## 기여 후보 판정 (독창성 주장 없음)
- **C1 다중 추상화 수준 탐색(Semantic Zoom): PARTIALLY SUPPORTED** — 표현 불변식은 지지되나 이해·탐색 효용은 근거 없음.
- **C2 정적+런타임 의미 관계(Compare): PARTIALLY SUPPORTED** — 분류 계약 충실도만(Node 스택). DAP·정확도는 미검증.
- **C3 구조 맥락 유지 환경 전반: PARTIALLY SUPPORTED** — 과제 정답 복원 가능성(스크립트)만; 사용자 이득은 UNSUPPORTED(미측정).
정확도(P14-C/D)는 인간 검토 대기로 **BLOCKED**.

## 정정·부수
R01 보고서 정정(커밋 상태, QA-001/002, P24-C2 검증 범위), 06 문서 R4 참조 및 EXP-02 cold 문구, `FSE_CFP_REQUIREMENTS.md`. 증거 행 E24–E26 추가. 주의: EXP-02 문구 정정은 수치를 재집계하지 않고 해석 주의만 추가했다.

## 미검증/남은 일
DAP 실세션 Compare, VS Code UI 대비 과제 비교, 시각 레이어·Focus, 독립 인간 검토, 사용자 연구. 하네스 경로는 `<REPO>`/`<HONO>` 자리표시자로 치환되어 재현 시 설정 필요.
