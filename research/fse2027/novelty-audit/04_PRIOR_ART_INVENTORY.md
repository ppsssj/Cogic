# 04. Prior Art Inventory
확인 수준: S = 검색 스니펫만, D = 도구 공식 문서 요약(검색 결과). **DOI·전체 저자·정확한 학회명은 이번 감사에서 확인하지 못해 기재하지 않음(UNVERIFIED).** URL은 검색 결과에 나온 것.
| 항목 | 확인 수준 | 확인된 내용 | Cogic과 겹침 | 차이 |
|---|---|---|---|---|
| REACHER, LaToza & Myers, "Visualizing call graphs" (VL/HCC 2011) people.cs.gmu.edu/~tlatoza/papers/vlhcc2011.pdf | S | IDE 내 정적 호출 그래프에서 제어 흐름 따라 검색, 도달성 질문 자동화, 실험에서 Eclipse 대비 성공↑·시간↓(수치는 스니펫 간 불일치, 미검증) | 호출 경로 탐색(Start/End 도달성) | 런타임·다중 스케일·인자 매핑 없음(문서 기반) |
| LaToza & Myers, "Developers Ask Reachability Questions" (ICSE 2010) | S | 도달성 질문 정의, 현장 연구 | 문제 정의(Cogic Path 기능의 동기와 겹침) | 연구 문제 정립(Cogic은 해당 문제의 도구 구현 쪽) |
| Holmes & Notkin, Inconsistency Inspector (user_2012_holmes.pdf) | S | 정적·동적 호출 그래프를 수집·합성, 간선을 일치/불일치 분할(Venn)로 표시 | **정적 vs 동적 호출 관계 대조** — 가장 직접적 | Cogic은 DAP 스택 샘플로 IDE 내 상호작용, 불확실 범주; 이들은 도구가 다른 시점·언어(Java 추정, 미확인) |
| Lhoták et al., call graph 비교/PROBE (paste07.pdf) | S | 정적·동적 호출 그래프 차이 탐색, 차이 원인 간선 순위, 뷰어 | 정적/동적 간선 차이 개념 | 분석 정밀도 평가 도구; 개발자 탐색 UI 아님 |
| Dbux (domiii.github.io/dbux) | D | VS Code 확장, 실행을 계측해 기록·호출 그래프/트레이스 상세/데이터 흐름 | 런타임 호출 그래프, VS Code 통합, 값/데이터 흐름 | 계측 기반 전수 기록(DAP 샘플링과 다름), 정적 그래프 대비 없음(문서 미확인) |
| SHriMP / Rigi (Storey, Müller; ICSE 2001 URL, Storey 1998) | S | 중첩 그래프, 기하·시맨틱·fisheye 줌, 문서화 | **시맨틱 줌 + 계층 중첩 그래프** | 정적 구조 중심; 런타임·IDE 통합·ID 일관성 계약 미확인 |
| ExplorViz 시맨틱 줌 (arXiv 2510.00003) & 정적+동적 통합 (arXiv 2408.08141) | S | 카메라 거리로 표현 변경·간선 집계; 코드 리뷰에서 정적·동적 시각 통합 | 줌 기반 표현 전환, 정적/동적 통합 | 소프트웨어 시티(3D), 대상 언어/IDE 다름 |
| Debugger Canvas / Code Bubbles (DeLine 등) | S | 디버깅 단계마다 코드 조각을 캔버스에 배치, 호출 화살표 | 디버그 중 호출 맥락 유지 | 소스 조각 중심, 정적 도달성/계층 투영 없음(미확인) |
| Diver (FSE 2010 demo) | S | Eclipse 동적 분석 트레이스 UI | 런타임 트레이스 탐색 | 이벤트 로깅 기반 |
| 다중 수준 호출 행렬 (제목: Using multilevel call matrices in large software projects) | S | 호출을 계층 상위로 집계 | **계층 집계** | 행렬 표현 |
| Kieker Python (arXiv 2507.23425), Featherweight (ISSTA 2018), Hi-C | S | 정적+동적 결과 병합, 동적으로 정적 호출 그래프 보강 | 정적·동적 통합 | 분석 정확도/아키텍처 복원 중심 |
| Sourcetrail, KCachegrind | S(위키) | 정적 호출 그래프 탐색 / 프로파일 호출 그래프 | 기본 호출 그래프 탐색 | - |
| R06-B 경쟁 도구(VS Code, Trace Function Flow, CoGraph, CodeMap, Context Graph) | 직접 실행 | `evaluation/comparative-exploration/` | 기능 일부 | 학술 선행연구와 구분 |
| Graph Buddy, CodEx, Semantic Code Graph, SLICITO, CrossCode, Antal | **미확인(이번 감사에서 재조사 못함)** | - | - | 기존 문헌 목록에만 있음 |
