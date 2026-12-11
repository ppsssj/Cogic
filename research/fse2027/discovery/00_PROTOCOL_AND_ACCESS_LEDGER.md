# R08 Discovery — 프로토콜과 자료 접근 기록

작성: 2026-12-11. 브랜치 `research/fse2027-r01`. 제품 코드·기존 연구 파일은 수정하지 않았다(새 폴더 `discovery/`만 추가).
제품 기준: `feat/p18g-integration` @ `346bcc6` (읽기 전용). 이전 R07(`novelty-audit/`)은 참고만 했고 결론을 전제하지 않았다.

## 방법
1. 이전에 읽지 않은 저장소 영역(졸업논문 실험 기록 `docs/thesis-experiments/*`, P14-D 의미 계약 감사, 기각된 최적화, P18-G 통합 감사)을 읽었다.
2. 새 선행연구·도구를 찾았다(웹 검색 + 하위 에이전트 3개로 원문 읽기 시도 + `gh api`로 공개 저장소 README).
3. 불변식을 실제 그래프에서 한 번 실행했다(`probe/`).
4. 후보를 만들고 반증을 시도한 뒤 중심 기여를 판단했다.

## 근거 라벨
- **[확인]** 이 세션에서 원문/소스/실행으로 직접 확인
- **[스니펫]** 검색 결과 요약 문장만 확인(원문 미확인)
- **[추론]** 위 근거에서 내가 해석한 것
- **[미검증]** 가설. 실험·원문 확인이 필요

## 자료 접근 기록 (정직하게)
| 자료 | 접근 수준 | 비고 |
|---|---|---|
| Lhoták, *Comparing Call Graphs*, PASTE 2007 (ACM ©2007) | **[확인] 전문 읽음**(PDF→pdftotext, 6쪽) | URL https://plg.uwaterloo.ca/~olhotak/pubs/paste07.pdf. DOI 미확인 |
| Borowski, Baliś, Orzechowski, *Semantic Code Graph*, arXiv:2310.02128v2 | **[확인] 부분 전문**(서론·§3.1–3.2·§6.4–8 원문; §3.3–5, 6.1–6.3은 요약만). PDF는 로컬에서 앞부분 확인 | 관련 DOI 10.1109/ACCESS.2024.3351845는 arXiv 페이지의 표기이며 게재처는 **미확인** |
| Wong & Chen, *ExecWeave*, arXiv:2610.21146 (2026-10-15, cs.CR, 프리프린트) | **[확인] 초록·§I–III·§IV-A–C 원문; §IV-D 이후는 모델 요약** | 코드: github.com/Irish-kw/ExecWeave (미열람) |
| Alanazi et al., *CodEx*, JSS 176:110945 (2021) | **원문 접근 실패**. 서지는 SCG 논문 참고문헌에서만 확인. 내용은 검색 **[스니펫]** | 이 항목의 주장은 모두 잠정 |
| *Using multilevel call matrices in large software projects* | **접근 실패**(호스트 연결 거부). 검색 **[스니펫]** 만 | |
| Murphy, Notkin, Lan, ICSE 1996 / TOSEM 1998 | **[스니펫]**(UW 서지·초록 링크) | 원문 미열람 |
| Holmes & Notkin Inconsistency Inspector | **접근 실패**(검색 오류). 내용은 R07 스니펫 수준 | 이번에는 "가장 가깝다"는 판단을 **확인하지 못했다** |
| Static JavaScript Call Graphs: a Comparative Study (arXiv:2405.07206) | **[스니펫]** | |
| DyPyBench, Android call graph soundness 등 | **[스니펫]** | |
| Visual Studio Code Map + 디버거 호출 스택 | **[스니펫]**(Microsoft Learn 문서 제목·요약) | |
| CoGraph, CodeGraphy V2, GraphLens, codegraph-vscode, typescript-graph, Graph Buddy | **[확인] README 첫 부분만**(`gh api`). 실제 설치·실행 안 함 | 별 수·라이선스·최근 push는 API 값 |
| Nogic (Marketplace) | **[스니펫]** 한 줄 | |
| ACM DL / IEEE Xplore / DBLP / Scholar 직접 검색 | **불가**(웹 검색 도구만) | 체계적 문헌 조사 **아님** |
| FSE·ICSE·ASE 등 12개 학회·저널 전수 검토 | **수행하지 못함** | |
| Marketplace에 `ppsssj.cogic` 게시 여부 | **확인 못함**(검색에서 안 나옴. 게시 여부가 아니라 검색 한계일 수 있음) | README는 링크를 적고 있음 |

→ 이번 조사도 **"독창성 없음/있음"을 확정할 수준의 문헌 조사가 아니다.** 근접 선행연구를 더 찾았고 일부는 원문까지 읽었다는 것이 달라진 점이다.
