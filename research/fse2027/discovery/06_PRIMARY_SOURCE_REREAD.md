# 06. 사용자 제공 원문 3편 정독 결과와 R07/R08 정정

작성 2026-12-12. 원문은 `curl`로 내려받아 `pdftotext`로 읽었다(저장소 밖 `C:\dev\p13\r08b-papers\`, 저작권 문서이므로 저장소에 넣지 않음). 모두 **PDF 헤더 확인, 텍스트 추출 성공**. 읽은 범위를 항목마다 적는다.

## 1. CodEx — Alanazi, Gharibi, Lee, *Facilitating program comprehension with call graph multilevel hierarchical abstractions*, JSS 176:110945 (2021), DOI 10.1016/j.jss.2021.110945, CC BY
**읽은 범위:** 초록, §1, §3.7(Algorithm 3), §4의 시각화 기능 목록, §6.1–6.5 일부(참가자·과제·Q1–Q10 요지). §3.1–3.6(클러스터링 세부), §5 사례연구, §7 관련연구는 **훑기만 함**.

[확인]
- 정적 호출 그래프를 함수→클래스→패키지로 **coarsening**하고, 계층적 응집 클러스터링(머신러닝)으로 실행 경로를 군집화. 최상위(패키지 그래프)에서 시작해 선택한 클러스터를 하위 그래프로 **투영**(refinement).
- 하위 수준 매핑은 노드의 **`namespace` 속성**으로 한다(Algorithm 3). 알고리즘은 원본 간선 중 양 끝이 선택 클러스터에 속하고 클러스터 간선에 해당하는 것만 R에 넣는다. **상·하위 수준 간 간선 보존 성질을 명시한 문장은 읽은 범위에서 찾지 못했다**(Algorithm 3은 투영 절차이며 불변식이 아님).
- 동적 정보: "동적 측면은 이 논문의 범위 밖"(§6 과제 설계 문단).
- 구현: Python(PyCG)/Java(java-callgraph) 입력, 브라우저 기반 웹 도구, Azure 배포. **IDE 통합 아님.**
- 평가: **사용자 연구 18명**, 5개 과제, 12개 설문(SUS 포함), 16/18이 시간·노력 절약에 동의 등. 단 참가자 자기보고.

[비교]
- **겹침:** 다단계 호출 그래프, 상향 탐색 + 하위 투영, 노드 선택 시 이웃 강조, 측면 패널 메타데이터. 이 부분은 Cogic과 **개념적으로 겹친다.**
- **CodEx가 앞섬:** 사용자 연구(n=18)와 SUS, 군집화 기반 자동 추상화(디렉터리 구조가 없어도 계층을 만듦).
- **차이:** CodEx의 계층은 클러스터링과 namespace 속성에서 오고, Cogic의 계층은 폴더/파일/클래스 구조에서 온다. CodEx는 정적 전용·웹 도구, Cogic은 IDE·디버거·내보내기 포함.
- 판정: 호출 그래프 다단계 추상화는 **ESTABLISHED**. R08이 "가장 위험한 미확인 선행"이라 한 점은 **원문으로 확인됐고, 간선 보존 성질 면에서는 위협이 작다**(명시 없음).

## 2. van Ham, *Using Multilevel Call Matrices in Large Software Projects*, IEEE InfoVis 2003, DOI 10.1109/INFVIS.2003.1249030
**읽은 범위:** 초록, §1–§4(모델 정의·시각화 속성·다단계 줌 일부)와 관련연구. 사례(Philips, 25,000 클래스) 세부와 결론은 일부만.

[확인]
- 모델: 엄격한 계층(`A(P(x)) = A(x) − 1`), 같은 수준끼리만 호출(`C(x,y) ⇒ A(x)=A(y)`), **호출 집계**: `C(x,y) ⇒ C(P(x), P(y))` ("Call aggregation. Calls are aggregated upward through the hierarchy. For every call between two components, there exists a call between their respective parent components.").
- 매트릭스 셀의 **재귀 구조**: 호출 `C(i,j)`의 시각 표현은 `C(P(i),P(j))`의 표현에 포함됨. 연속 **의미적 줌**으로 수준 사이 이동, SHriMP와 유사하게 "하나의 일관된 정보 공간"의 인상을 줌.
- 저자가 직접 node-link의 한계를 지적: 노드-링크에서 두 컴포넌트 A·B 사이 호출을 보려면 **A와 B를 모두 하위 수준으로 보여 줘야** 해서 다단계 보기가 어렵다.
- 정적 호출 구조 중심. 동적 정보는 관련연구에서 "동적 속성을 표시하는 다른 연구" 언급 수준.

[비교]
- **R08/R07의 N2("계층 집계에서도 관계가 보존됨")의 핵심 아이디어는 2003년에 모델 속성으로 명시돼 있다.** 따라서 "관계 일관성"만으로는 신규성 주장 불가.
- **van Ham의 모델이 요구하는 것:** 엄격한 트리, 같은 수준 호출만. **Cogic이 다루는 것:** 임의 수준 간 간선이 섞인 화면(예: 접힌 파일 ↔ 열린 다른 파일의 심볼), 사용자 접기 상태, 클래스 카드·외부 노드·자기 루프·숨은 멤버 같은 예외 → 이를 `drawn / internal / excluded(사유)`로 **회계**한다. 이는 van Ham 모델에는 없는 일반화이지만, **새롭다고 말하려면 다른 문헌에서도 같은 일반화가 없음을 확인해야 한다(미확인).**
- van Ham은 node-link의 다단계 문제를 매트릭스로 우회했고, Cogic은 node-link를 유지하며 집계 간선으로 푼다. 이 차이는 **설계 선택**이지 우열이 아니다.

## 3. Holmes & Notkin, *Identifying Program, Test, and Environmental Changes That Affect Behaviour*, ICSE 2011, DOI 10.1145/1985793.1985844 (+ ICSE 2011 demo *Identifying Opaque Behavioural Changes*; + USER 2012 *Industrially Validating Longitudinal Static and Dynamic Analyses*)
**읽은 범위:** ICSE 본문 §1–§2 전부, §3의 "Reconciling analyses", §4 평가 앞부분(도입·정량 일부), 관련 연구 일부. 데모·USER 논문은 앞부분(초록·접근).

[확인]
- **R07/R08에서 "static/dynamic call graph partition의 가장 가까운 선행"이라 했던 평가를 정정한다.** 이 연구의 파티션은 **두 버전 × (정적, 동적) 4개 호출 그래프의 집합 교차**(최대 15개 파티션)로, 목적은 **변경이 행동에 미친 예상 밖 영향 식별**이다. 단일 버전의 정적 그래프와 관찰을 겹쳐 보는 것이 아니다.
- 정적-동적 매칭: "caller/callee **signature 비교**"이며 저자 스스로 **"타입 계층에 대해 brittle"**하다고 밝힘(`new Vector(Collection)` 대 `new Vector(ArrayList)` 예). 구현: 정적 JayFX, 동적 AspectJ, 테스트 스위트 실행.
- 평가: 오픈소스 3개 시스템의 10개 버전, 산업 코드 1 스프린트; 관심 쌍 비율 <1%; 산업 파트너가 야간 빌드 통합 요청(USER 2012: 8개월 데이터 분석 계획).
- 도구 형태: CI 통합 보고, **인터랙티브 탐색·시각 줌 아님**(읽은 범위).

[비교]
- **Cogic과의 관계:** "정적 관계와 동적 관찰을 같은 관계 집합 위에서 구분해 개발자에게 보인다"는 아이디어의 계보에 있다. 그러나 **버전 차이(진화)가 핵심 축**이라 Cogic과 문제 설정이 다르다. Cogic에는 버전 비교가 **없다.**
- **Lhoták 2007(전문 확인)이 "정적 vs 동적 호출 그래프 차이"에는 더 가깝다.**
- **Cogic에 유리한 점(좁게):** Holmes·Notkin의 signature 매칭이 brittle하다는 자기 보고는, **이름/시그니처 대신 소스 범위 포함으로 프레임을 심볼에 대응**시키는 Cogic 방식의 동기로 인용할 수 있다. 단, 대상(정적 call graph 간선 대 디버거 스택 프레임)이 달라 **직접 개선이라고 주장할 수 없고**, Cogic의 매핑 정확도는 미측정이다.
- **Holmes·Notkin이 앞섬:** 대규모 정량 평가, 산업 적용, 진화 관점.

## 4. R07/R08 정정 목록
| 이전 기록 | 정정 |
|---|---|
| Holmes & Notkin = 정적/동적 간선 분할의 가장 가까운 선행(R07 `05`) | **변경 차분(버전×정적/동적) 기법**. 가장 가까운 정적-동적 비교 선행은 Lhoták 2007(전문 확인). R07의 "가장 가깝다"는 근거 없는 판단이었다 |
| CodEx는 위험한 미확인 선행(R08 `01`) | 원문 확인: 간선 보존 성질 명시는 읽은 범위에서 없음. 사용자 연구 n=18은 Cogic에 없는 강점 |
| call matrices: 롤업 일관성이 있을 "가능성"(R08) | **확인:** 2003년 모델 속성으로 명시. N2 신규성은 크게 약화 |
| Marketplace 게시 상태 미확인(R08 `00`,`02`) | **확인:** 게시되어 있음(`07` 참조) |
| R08 probe 대상이 `346bcc6` 기준 | 최신(`7d9ec5c`)으로 재실행(`07`) |
