# 13. 프레이밍 관련 선행연구 서지 확인 (R13)

작성 2026-12-12. 방법: 웹 검색으로 서지 메타데이터 확인. **원문 전체를 읽은 것은 없다**(초록/목록 페이지 수준). 인용 전 각 원문에서 재확인 필요. 이전 R12(11번)에서 "내 배경 지식, 미검증"으로 둔 항목 중 아래는 이번에 서지가 확인됨.

| # | 문헌 | 확인된 서지 | 읽은 수준 | 우리 프레이밍과의 관계 |
|---|---|---|---|---|
| 1 | McKeeman, "Differential Testing for Software," *Digital Technical Journal* 10(1), 1998, pp. 100–107 | 서지는 Wikipedia 참고문헌에서 확인(원문 미도달) | **2차 출처만** | 차분 테스트의 고전 인용. 원문 DTJ 아카이브 확인 필요 |
| 2 | Chen, Cheung, Yiu, "Metamorphic Testing: A New Approach for Generating Next Test Cases," HKUST-CS98-01, 1998 (arXiv:2002.12543, 2020 게재) | HKUST 기술보고서 PDF와 arXiv 사본 모두 확인. 결론: 테스트 오라클 가정에 의존하지 않음 | 목록/초록 | 오라클 없는 검사. Cogic의 "독립 계산기"와 유사 계열 |
| 3 | Klinger, Christakis, Wüstholz, "Differentially Testing Soundness and Precision of Program Analyzers," ISSTA 2019 (arXiv:1812.05033) | 저자·학회 확인. 6개 분석기, 약 26,000 C 프로그램, 4개에서 건전성/정밀도 문제 | 초록 | **분석기 간** 차분 테스트. 우리 것은 **한 도구의 최적화 경로 간** 비교라 대상이 다름 |
| 4 | Wang 외(난징대), "Incremental Program Analysis in the Wild: An Empirical Study on Real-World Program Changes," ASE 2025 | 학회 페이지 확인. 20개 Java 프로젝트 4,084 커밋; 증분이 95%+ 변경에서 훨씬 빠르나 **부분적 불일치** 관찰 | 학회 페이지 초록 | P11/P12 문제 계열(빠른 경로의 불일치)과 직접 관련. 사용자 도구가 아니라 분석기 수준 |
| 5 | Erhard 외, "Interactive Abstract Interpretation: Reanalyzing Whole Programs for Cheap," arXiv:2209.10445 (v2 2022-11) | from-scratch consistent = 재분석 결과가 수정된 프로그램의 전체 분석 결과 이하(도메인 순서)로 정의. **전체 일관성은 모든 경우에 달성 불가**라고 논문이 밝힘 | arXiv 초록/검색 요약 | "from-scratch consistency"의 정의 출처. 우리 I1에 대응하되 **우리는 격자 순서가 아니라 직렬화 그래프 바이트 동일**이라는 더 단순하고 강한 기준 |
| 6 | demanded abstract interpretation (arXiv:2104.01270), demanded summarization (TOPLAS 2024) | 전통적 전역 고정점과 일관된 결과를 낸다고 주장 | 목록 | from-scratch consistency 보장 계열 |
| 7 | McNutt, Kindlmann, Correll, "Surfacing Visualization Mirages," CHI 2020, DOI 10.1145/3313831.3376420 (arXiv:2001.02316) | 확인. 메타모픽 테스트를 차트 명세·데이터 변형에 적용해 "mirage" 탐지 | 초록 | 시각화 일관성 검사의 직접 선행. 우리는 도구 **산출 화면의 관계 소실**을 검사 |
| 8 | 시각화 라이브러리 버그 실증(arXiv:2506.15084), 정적 버그 탐지기 규칙 버그(arXiv:2109.02245) | 목록에서 확인 | 제목/ID만 | 서지(저자·학회) **미확인** — 인용하려면 추가 확인 |

## 판정
- **방법론(차분 테스트, 메타모픽 테스트, from-scratch consistency)은 확립된 개념**이며 위 1–7이 서지 근거. Cogic의 기여로 주장 가능한 것은 이 방법을 **프로그램 탐색 도구의 분석 경로·화면·증거 시각에 걸쳐 적용하고 실제 발견 사례를 기록한 것**에 한정된다.
- **직접 선행 부재는 증명되지 않음.** 검색은 비체계적(10건 단위). "프로그램 탐색/관계 시각화 도구에 대한 불변식 체계"를 직접 다룬 문헌은 이번에 찾지 못했을 뿐이다.
- 5번이 스스로 "완전한 from-scratch 일관성은 달성 불가"라고 밝힌 점은 우리 문장에 도움: Cogic은 **일관성 보증이 아니라 사례별 동등성 검사 + 불일치 시 폐기**라고 서술해야 정직하다.

## 미해결
1번 원문, 4번 PDF 본문(불일치의 정의·빈도), 8번 서지, 5번의 정확한 정리(Definition) 번호는 원문에서 확인 필요.
