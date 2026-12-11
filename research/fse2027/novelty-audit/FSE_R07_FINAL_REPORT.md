# FSE-R07 최종 보고서 — 독립 기여 발견 및 신규성 감사

**먼저 밝히는 한계:** 문헌 조사는 WebSearch 7회, 스니펫 수준이다. 논문 전문·DOI를 확인하지 못했고 Graph Buddy, CodEx, Semantic Code Graph, SLICITO, CrossCode, Antal은 이번에 재조사하지 못했다. 따라서 "선행연구에 없다"는 결론은 낼 수 없고, 아래 차별화 후보는 모두 **잠정**이다. 구현 감사도 WebGL 레이아웃·Inspector UI·Export 본문은 깊게 읽지 않았다.

1. **새로 발견한 특징:** 기능 자체보다 구조 — (a) 하나의 불변 분석 그래프의 ID가 투영·줌·포커스·경로·런타임·지표 전체에서 공유됨, (b) 집계 후에도 모든 관계가 drawn/internal/excluded 중 정확히 하나에 속함을 검사하는 불변식(checkEdgePartition), (c) 실행 증거를 이름이 아닌 소스 범위로 매핑하며 mapped/ambiguous/unmapped와 uncertain 범주를 유지, (d) 외부 중복을 증명 가능할 때만 병합.
2. **기존과 중복:** 시맨틱 줌·계층 집계(SHriMP, ExplorViz, 호출 행렬), 정적/동적 호출 대조(Holmes & Notkin, Lhoták), 호출 경로 탐색(REACHER), 런타임 호출 그래프(Dbux), Architecture 지표(Martin/Tarjan).
3. **최근접 선행:** Holmes & Notkin Inconsistency Inspector(정적·동적 간선 분할), SHriMP/Rigi, REACHER, Dbux, ExplorViz.
4. **가장 설득력 있는 차별화 후보:** K1 관계 보존 투영 계약, K2 샘플링 증거의 귀속 불확실성 모델링. 둘 다 PROMISING BUT UNDER-VALIDATED.
5. **기존 C1–C3:** C1은 단독 신규성 주장 곤란(K1로 재정의), C2는 K3(통합)로 흡수, C3는 선행이 직접적이라 K2로 범위 축소.
6. **새 핵심 후보:** K1(+K2). K3는 기반, K4는 엔지니어링.
7. **기각/축소할 주장:** "시맨틱 줌 신규", "정적-동적 통합 신규", "탐색 효율/우월", 레이아웃 우수성, Architecture Health 신규성.
8. **근거 충분성:** 부족. 사용자 평가 없음, 정확도 사람 검토 BLOCKED, R06-B는 단일 소규모 실행, 문헌 조사 불완전. 판정: **기존 연구 방향 수정 + 현재 근거로 독창성 주장 곤란.**
9. **제목/문제:** *Keeping Relations Recoverable: A Relation-Preserving Multi-Scale Code Graph with Evidence-Attributed Runtime Overlays* — 추상화와 실행 증거 귀속에서 원본 관계의 환원 가능성과 불확실성을 어떻게 유지하는가.
10. **추천 포지셔닝:** 09의 P1 중심 + P2 한 절. P3(기능 통합 데모)는 가장 약해 비추천.
11. **가장 치명적 반론:** "정적-동적 통합과 시맨틱 줌은 선행이 있고, 차별성·효용·정확도 평가가 없다."
12. **제출 전 최소 작업:** 체계적 문헌 조사 완료(전문 확인, 미재조사 항목 포함), 불변식·매핑 정확도에 대한 소규모 정량 보고, 주장 범위를 속성으로 한정, 효용 주장 삭제. (이번 단계에서는 실행하지 않음.)

산출물: `research/fse2027/novelty-audit/00–11`. 제품 코드·기존 연구 자료 무변경.
