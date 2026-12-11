# 04. 정확도·Ground Truth 검토 상태

## 1. 결론
**공식 Precision/Recall/F1은 존재하지 않는다.** 독립 사람 검토는 **0건**이다. 어떤 수치도 v0.2.0 analyzer에 대한 것이 아니다.

## 2. 코퍼스와 버전
| 항목 | Corpus A | Corpus B |
|---|---|---|
| 규모 | fixture 44 사례. GT v1: determinate 651 (supported 565, unsupported-by-design 68, ambiguous 18), indeterminate 8, negative 49 | 실제 OSS 20 파일(React·Vue·Express·NestJS 각 5). GT v1: determinate 196 (supported 78, unsupported-by-design 116, ambiguous 2), indeterminate 14, negative 2 |
| 관계 유형 | calls, constructs, references, dataflow, updates, framework owner | 동일 |
| GT 작성 | 생성형 AI, analyzer 구현을 읽은 상태(P14-C §2) | 생성형 AI + 보충 규칙 A1–A10 |
| 위치 | thesis-p1a(`fixtures/exp-01`), manifest 214 + eval r2 227 | branch thesis-p1k/p1l, MANIFEST 601 |
| scorer / runner | scorer `exp01-scorer/1.2`(**사후 개정**), runner `1.2` | `corpus-b-runner/1`, v2 scope 프로토콜(2026-10-30 연구자 승인) |
| 사람 검토 | `not-reviewed` 44/44 | `REVIEW_PENDING` 20/20, `independentReviewerSecured:false` |

## 3. 수치의 지위
| 수치 | 지위 |
|---|---|
| Corpus B, ORIGINAL `43ace0f` vs IMPROVED `bbe4cbf`: P 0.692→0.716, Recall_in 0.923→0.974, F1_in 0.791→0.825, paired ΔF1 +0.034 (CI 0.000–0.071) | **PROVISIONAL** 홀드아웃 진단(과거 analyzer). P14-A가 원시 예측 재채점으로 요약 일치 확인(VERIFIED 무결성). 개선은 Vue 사례 2개에 집중, CI 하한 0 → "개선 확증" 불가 |
| Corpus A 첫 run `exp01-20261029-0651-43ace0f-50587` | **DIAGNOSTIC**: scorer가 BLOCKED, 사후 개정 후 재채점. 사전 등록 확증 결과 아님 |
| Corpus A on `fdaecd4`(현재 main 당시) | **DIAGNOSTIC / 수치 미게시**. runner 게이트 `ANALYZER_NOT_IDENTICAL_TO_BASELINE` 불합격 |
| Corpus A AI 교차검토 144/146, κ 0.940 | AI 일치도(HISTORICAL/DIAGNOSTIC) |
| 파일럿 12 응답 63/63 일치 | AI 12건. **정확도가 아니다** (연구자 결정으로 명시) |

## 4. 진행 이력 (확인한 것)
P0 감사 → P1-A GT/scorer 사전 등록 → P1-B runner → P1-C 검토 준비 → P1-D AI 교차검토 → P1-F 채점 차단 원인(React setter 같은 줄 충돌) → P1-G scorer 1.2 → P1-H runner 1.2 → P1-K Corpus B → P1-L 잠정 평가 → P14-A 재검증 → P14-B call-ownership 수정 → P14-C 프로토콜 초안(BLOCKED, 게이트 6개) → P14-D 의미 계약/데코레이터(S037은 GT 오류가 아니라 미명시 계약) → P14-E C1 고정 + 파일럿 4 사례 + AI 12응답 + web workbench(TEST) → C1 감사 후속 → 제품 PR-1…PR-6 계획.

## 5. Workbench (R01.1 재확인)
- 로컬 `<LOCAL>\review-workbench` HEAD `e1e8582`(2026-11-30), private GitHub `ppsssj/cogic-review-workbench`(PRIVATE, push 2026-11-30), 배포 https://cogic-review-workbench.vercel.app(HTTP 200). 기록상 TEST 환경, REAL 미생성, 실제 응답 0건.
- Supabase는 접근 불가 오류 → 우회하지 않음. 응답 수는 **UNKNOWN**(기록상 0). 응답/참여자 데이터는 이 저장소에 포함하지 않는다.
- **평가 절차 구분:** (1) GT 독립 검토(P14-E, 소스 관계 정답 판정; 검토자 0명 확보), (2) 분석 결과 정확도 판정(P/R/F1; 위 §6 전제 필요, 미수행), (3) 그래프 표현·사용자 평가 → [05](05_USER_EVALUATION_STATUS.md), (4) 프로그램 이해도 평가(과제 수행 정확도·시간) → 설계 발견 못함. 구현 완료 ≠ 연구 승인 ≠ 응답 수집 ≠ 분석 완료.

## 6. 공식 P/R/F1 산출까지 남은 조건 (구체)
1. 독립 사람 검토자 확보 및 REAL 환경 승인(연구자의 3가지 승인, 검토 방식·tutorial 해시 확정).
2. 사람 검토 수행 → GT 정정은 `expected.v2.json`으로 별도 보존(v1 유지), 불일치 판정은 연구자 외 adjudication 기록.
3. 의미 계약 확정(C1 유지 또는 C2) 및 구현-계약 차이 분류(언어 의미/누락/표현 선택).
4. **평가 대상 analyzer 고정**: v0.2.0 SHA + 빌드 해시. runner 1.3 또는 설정으로 "과거 baseline 동일성" 대신 "고정 대상 동일성" 게이트 (승인 필요).
5. 프로토콜 동결(strict primary, lenient 정의 L1–L4 처리, 부정 사례 처리, bootstrap seed·횟수)을 **결과 확인 전에** 해시 고정.
6. Corpus A/B를 v0.2.0에 실행(결정성·캐시 ON/OFF 일치 포함), 결과 보고 시 탐색적/확증 구분.
7. 범위 문제 결정: shim(외부 untyped 패키지) 대상 예측 처리, TS lib 대상(52 GT는 전부 FN) 처리 — 논문에서 Overall Recall이 낮은 이유로 설명 필요.
8. 이 모든 것이 불가능하면, 논문에서는 정확도를 "연구 한계/진단"으로만 기술한다.

## 7. 이번 단계에서 하지 않은 것
GT 수정, scorer 정책 수정, 새 평가 실행, 공식 수치 계산. 하지 않았다.
