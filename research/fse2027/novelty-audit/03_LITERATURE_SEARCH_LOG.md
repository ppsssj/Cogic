# 03. Literature Search Log (Phase C)
**범위 한계(중요):** 이번 감사에서 WebSearch 7회(standard)만 수행했고, 얻은 것은 **검색 결과 요약/스니펫과 URL**이다. 논문 전문·DOI·정확한 출판 정보를 직접 확인하지 못했다. ACM DL/IEEE Xplore/DBLP/Scholar/Semantic Scholar를 직접 조회하지 않았다(접근 도구 없음). 인용 관계 추적, 연구자 페이지·공개 저장소 조사는 수행하지 못했다. 따라서 아래 선행연구 목록은 **불완전**하며, "Cogic과 동일한 기여가 없다"는 어떤 결론도 이 검색으로는 뒷받침되지 않는다.

| # | 질의(요약) | 얻은 것 |
|---|---|---|
| 1 | static/dynamic call graph comparison + IDE + trace mapped to static graph | Holmes & Notkin Inconsistency Inspector(UBC PDF URL), Lhoták PROBE 비교 도구(UWaterloo PDF URL), REACHER, ExplorViz 정적+동적 통합(arXiv 2408.08141), DyPyBench, KCachegrind, Sourcetrail(위키 호출 그래프 문서) |
| 2 | semantic zoom + hierarchical aggregation + preserved relations | 다중 수준 호출 행렬(Using multilevel call matrices…), Balzer 2005 관계 탐색(Konstanz), ExplorViz 소프트웨어 시티 시맨틱 줌(arXiv 2510.00003), 호출 그래프 coarsening/refinement 관련 결과(arXiv 1906.05996 후보; 제목 미확인), meta-edge 토폴로지 비판(De Luca 등; 정확한 서지 미확인) |
| 3 | REACHER / LaToza & Myers | VL/HCC 2011 "Visualizing Call Graphs", ICSE 2010 "Developers Ask Reachability Questions", GetMeHere(MSR TR) |
| 4 | Dbux | 공식 문서(domiii.github.io/dbux): 호출 그래프 뷰(런타임 실행 지도), Trace Details, 데이터 흐름. 연구 프로젝트/학위논문 배경(문서 기반) |
| 5 | Diver / Code Bubbles / Debugger Canvas | Diver FSE 2010 데모(스니펫 설명), Debugger Canvas(DeLine 등; MSR PDF), Code Bubbles |
| 6 | SHriMP/Rigi; CrossCode | SHriMP(Storey·Müller; ICSE 2001 PDF URL, Storey 1998 PDF) 확인. **CrossCode는 결과 없음 → 미확인** |
| 7 | 런타임을 정적 그래프에 겹쳐 observed/unobserved 구분 | Holmes & Notkin(정적·동적 간선을 Venn 분할로 표시), 하이브리드 동적-정적 분석 시각화(Hi-C), 실패 위치 추정 하이브리드 모델, Kieker Python(arXiv 2507.23425), Featherweight 분석(ISSTA 2018) |

**미검색/미확인 항목:** Graph Buddy, CodEx, Semantic Code Graph, SLICITO, Antal, Lhoták 개별 논문, CodeCrawler/CodeCity/Sourcetrail 상세, VISSOFT/ICPC 최근 연보, "근거 상태(evidence status) 분리"를 다른 용어(provenance, uncertainty visualization)로 다룬 연구, WebGL 대규모 그래프 렌더링 문헌.
