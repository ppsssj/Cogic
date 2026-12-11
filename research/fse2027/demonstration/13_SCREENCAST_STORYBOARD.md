# 13. Screencast Storyboard (초안; 내레이션·영상 미제작)
CFP 요건(`FSE_CFP_REQUIREMENTS.md`, 공식 페이지 기준): screencast 필수, 워크스루 부록, 4쪽+참고문헌. **영상 길이·형식 세부는 이 저장소에 기록된 범위에 없으므로 제출 전 공식 페이지에서 재확인**(임의 수치를 적지 않는다). 아래 길이는 제안값이다.
중심 질문: 낯선 TypeScript 프로그램의 구조를 파악하고, 함수 관계·호출 경로를 탐색한 뒤, 디버깅 중 관찰된 정보를 비교할 수 있는가?
| # | 장면 | 개발자 질문 | 조작 | 화면에서 확인할 것 | D | C | 길이(제안) | 소재/추가 필요 | 제한 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 구조 개관 | 이 코드는 어떤 구성인가? | Generate → Folder→File→Symbol→Detail | 레벨별 노드/간선 변화(17/24/42/42) | D1 | C1 | 25s | `f2-multiscale/*` 확보. 실사용 녹화는 P25 GIF 재사용 가능/새 녹화 필요 | 모든 관계가 모든 레벨에 보이지 않음(집계·내부) |
| 2 | 관계 탐색 | priceCart는 무엇을 부르고 무엇이 인자로 가나? | 심볼 선택→Focus→Inspector Relations→Parameter mapping→소스 이동 | Relations 15(3 in/12 out), `subtotal <- subtotal`, 30–35행 이동 | D1 D2 | C2 | 35s | `f3-relation/*` 확보 | PARAM FLOW 패널 미확인 |
| 3 | 다중 포커스 | 두 심볼의 관계만 보고 싶다 | Ctrl+클릭 estimateShipping, 레벨 전환 | Focus 2 nodes, 표시 간선 감소·복귀 | D2 | C1 C2 | 15s | `multifocus/*` 확보 | 선택은 상위 그룹으로 대체 표시 |
| 4 | 정적 경로 | checkoutCart에서 addVat까지 가능한 경로는? | Graph Debugger→Static→START/END→Explore | 대표 경로 2개, 관계 3개, "possible static relations only" | D2 D3 | C2 C3 | 20s | `f4-compare/1-static.png` | 실행 증명 아님 |
| 5 | 실제 관측 | 실행 중 실제로 어떤 경로를 거치나? | F5→Observe→스텝→완료 | stop 샘플 4개 mapped, 프레임 카드 | D3 | C3 | 30s | `f4-compare/3..8` | 샘플링; 중간 실행 미관측 |
| 6 | Compare | 정적 가능성과 관측은 어떻게 다른가? | Compare 탭 | 녹색 1(관측), 파랑 2(관측 안 됨), 문구 "does not mean not executed" | D3 | C3 | 25s | `6-compare.png` | Runtime Only/Uncertain 간선 사례 없음 |
| 7 | (선택) 공유 | 결과를 동료에게? | Architecture Health, HTML Export | — | D2 | (보조) | 10s | Export 새 근거 없음(P25 GIF) | 핵심 기여로 승격 금지 |
합계 제안 ≈ 160s. 내레이션 포인트는 "개발자가 판단하도록 근거를 구분해 보여준다"(D2/D3)로 통일하며 독창성 주장은 하지 않는다. 필요 추가 자료: 장면 1·5의 연속 녹화(P23-C `gdigrab`+CDP 파이프라인 재사용), 장면 6의 Runtime Only 사례(자연 재현 시에만).
