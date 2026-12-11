# 09. SHriMP · Rigi · ExplorViz 원문 접근 시도 결과

작성 2026-12-12. 목적: 혼합 수준 관계 회계(N2 잔여 일반화)의 신규성 판정. **결론부터: 결정적 원문 세 가지는 얻지 못했고, 따라서 N2의 잔여 신규성은 여전히 미판정이다.**

## 접근 결과
| 대상 | 시도 | 결과 | 읽은 범위 |
|---|---|---|---|
| Storey, Müller, Wong, *Manipulating and Documenting Software Structures* (SHriMP 원 논문; ICSM 1995 / 책 장 1996) | typeset.io 사본 | **403(차단)**. 우회하지 않음 | **원문 미열람.** Rigi 사이트의 **초록만** 확인(1996 World Scientific, ISBN 981-02-2826-0): "multiple levels of abstraction", fisheye 기법으로 문맥 손실 완화, SHriMP이 Rigi에 통합 |
| Rigi 논문(Müller et al., 1993 *A reverse engineering approach to subsystem structure identification*) | rigi.cs.uvic.ca PDF 경로 | **404** | 검색 요약 수준(필터·클러스터링 연산으로 서브시스템 계층 구축). 간선 집계 규칙은 **미확인** |
| ExplorViz VISSOFT 2013 프리프린트(Fittkau et al.), 박사논문 | oceanrep.geomar.de | 응답이 **봇 확인 페이지**(HTML 3.6KB). 우회하지 않음 | **원문 미열람.** 검색 요약뿐 |
| Michaud, Storey, Müller, *Integrating Information Sources for Visualizing Java Programs* (SHriMP 재구현 설명) | webhome.cs.uvic.ca PDF | **성공**(텍스트 42KB). 게재처는 본문에서 확인하지 못함 | 초록·§1–§3 일부(SHriMP 기능 소개 절 포함), 참고문헌 일부 |

## 읽을 수 있었던 것(Michaud et al., 2차 서술)에서 확인한 것
[확인]
- SHriMP는 **중첩 그래프(nested graph)** 뷰: 부모-자식이 포함 관계, 소스·문서를 노드 안에 삽입, "세밀한 연결"은 하이퍼텍스트 링크 따라가기.
- **세 가지 줌:** geometric, semantic, fisheye. 의미적 줌은 확대된 노드가 작업에 따라 다른 뷰(자식, Javadoc, 소스 등)를 보인다.
- 추가 관계(extends, implements, hastype)는 **중첩 그래프 위에 겹친 색 있는 호(arc)**로 표시.
- 이 문서에서 **접힌 부모와 열린 다른 노드 사이 호를 어떻게 집계·회계하는지에 관한 서술은 찾지 못했다**(읽은 범위가 작고 2차 서술이어서 "없다"는 뜻이 아님).

## 판정
- 의미적 줌과 중첩 그래프 + 겹친 호의 **개념은 SHriMP로 ESTABLISHED**(2차 서술로 확인). R08/R09의 "다단계 줌 ESTABLISHED"를 뒷받침한다.
- **혼합 수준 투영의 관계 회계(그려짐/내부/제외+사유, 원본 ID 기반 초점)가 SHriMP·Rigi·ExplorViz에 이미 있는지는 판정 불가.** 근거: 가장 결정적인 1차 자료(SHriMP 원 논문, Rigi 논문, ExplorViz 프리프린트)를 읽지 못했다.
- 따라서 N2는 `08`의 분류(INTEGRATION / ENGINEERING, 일반화는 미검증)를 **유지**한다. 이번 시도는 분류를 바꾸지 않았다.

## 남은 경로 (사용자 결정 필요)
- 위 세 문헌의 **저자 사본 PDF를 직접 제공**해 주시거나, 기관 접근으로 받은 파일 경로를 알려 주시면 읽겠다.
- 접근 차단(403, 봇 확인)을 우회하는 시도는 하지 않았다.
