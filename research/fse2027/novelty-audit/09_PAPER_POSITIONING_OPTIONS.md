# 09. Paper Positioning Options (Phase H, 4페이지 데모 논문 기준)
## P1. 관계 보존 추상화 (그래프 의미 모델 중심) — 추천 후보
- 제목: *Keeping Relations Recoverable: A Relation-Preserving Multi-Scale Code Graph for IDE Exploration*
- 문제: 줌/접힘 추상화가 원본 의미 관계를 잃게 하는가. Gap: 선행 시각화는 집계를 제공하나 환원 가능성을 계약·검사로 보장했는지 불명(미확정).
- 메시지: 모든 분석 관계는 어느 줌 수준에서도 정확히 하나의 표시 범주에 속하고 원본으로 환원된다.
- 기여: K1(+K3 기반). 최근접: 호출 행렬, ExplorViz, SHriMP. 기존 근거: 테스트의 분할 검사, 투영/줌/포커스 테스트, R2 성능 하네스. 필요: 대형 그래프에서 불변식 위반 0건 보고(기존 데이터 재집계로 가능한지 확인), 다른 도구 대비 비교.
- 한계: 사용자 효용 없음. 반론: 위생일 뿐. 4쪽 설명: 가능(도식 1, 불변식 2문장).
## P2. 샘플링 실행 증거의 정적 귀속 (정적-실행 연결 중심)
- 제목: *Honest Overlays: Attributing Sampled Debugger Stacks to Static Call Relations with Explicit Uncertainty*
- Gap: 정적/동적 대조는 선행(Holmes & Notkin); 샘플 귀속 불확실성 모델은 미확정. 메시지: "관찰되지 않음"과 "정적 전용"을 혼동하지 않는다. 기여 K2. 필요: 매핑 정확도(ground truth 실행), ambiguous 빈도, 다수 프로젝트. 한계: 표본 1건. 반론: 선행과 동일. 4쪽: 가능.
## P3. 프로그램 탐색 도구 데모 (탐색 연속성 중심, 기존 방향)
- 제목: *Cogic: Evidence-based, Developer-driven Program Exploration in VS Code*
- 메시지: 한 도구에서 구조→관계→경로→실행 관찰로 이어짐. 기여 C1–C3 통합. 근거: R06-B 단일 실행 비교(우월 주장 불가). 필요: 사용자 연구. 반론: 기능 나열, 신규성 부족, 평가 없음. 가장 약한 포지셔닝.
(보조 관점: 정체성 정합성 중심(K3)은 단독 논문 곤란 → P1에 흡수; 기술 실현성 중심(렌더러 공통 기하·성능)은 엔지니어링이라 보조 절로만.)
**선택: P1을 중심, P2를 한 절로 결합("관계 환원 가능성이 실행 증거 귀속에도 같은 ID로 확장")**. 포기: "통합이 탐색 효율을 높인다", "정적-동적 통합의 신규성", 레이아웃 우수성.
