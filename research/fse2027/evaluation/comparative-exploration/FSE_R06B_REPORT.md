# FSE-R06-B 보고서 — 비교 프로그램 탐색 시나리오 평가
**최종 판정: READY WITH COMPARISON GAPS.** 비교 대상 6개 중 4개는 직접 실행, 1개(Context Graph)는 ENVIRONMENT_BLOCKED, Dbux는 미실행. W2(Hono)와 클린 프로필 반복은 수행하지 못해 **UNVERIFIED**.

1. **도구 집합:** Cogic, VS Code 기본, Context Graph 0.10.9, CoGraph 1.4.4, Trace Function Flow 1.1.1, CodeMap 0.1.3(GitHub 빌드). 프로토콜 커밋 59ac6c5에서 결과 전에 고정, 탈락 없음.
2. **환경:** 동일 VS Code 1.149.0·OS·해상도, 도구별 격리 프로필, 순차 실행(`04_TOOL_ENVIRONMENTS.md`).
3. **Context Graph:** P13과 동일 패키지. 이번에는 UI가 활성화되나 win32-x64 워커 부재로 그래프 생성 불가 → ENVIRONMENT_BLOCKED(P13 결과를 현재 실패로 간주하지 않고 재확인).
4. **CodeMap:** 사전 등록 규칙대로 단일 시도, 28초 만에 빌드·설치 성공. 스모크 수준만 평가.
5. **S2 관측 차이:** Cogic은 Inspector에서 인자→매개변수 매핑 9건을 직접 제공(기대값과 일치). VS Code는 관계는 완전하나 매핑은 수동. CoGraph는 이름 목록, Trace는 priceCart 미회수.
6. **S3:** VS Code(수동 확장), Cogic(경로 패널), Trace(직접 트리)가 모두 두 경로를 회수. 
7. **S5:** VS Code는 호출 스택, Cogic은 정적 대비 Static Only/Uncertain 구분 표시(샘플링 한계 명시). 나머지는 문서상 N/A.
8. **Cogic 부정 결과:** 기본 depth 0에서 메서드 접힘, 행 클릭이 소스 이동 안 함, Uncertain 해석 부담, 렌더 지연.
9. **경쟁 도구 장점:** VS Code의 즉각 이동/스택, Trace의 호출 지점 스니펫과 단순 트리, CoGraph의 폴더 지도.
10. **논문 문구 후보:** "동일 소규모 과제에서 도구가 제공하는 정보·표현·절차가 달랐으며, 인자 대응 정보를 UI에서 직접 제공한 것은 Cogic이었다(단일 실행·미반복)." 우월성·시간·이해도 주장 금지.

## 비교표
`06_COMPARISON_MATRIX.md` 축약표 참조.
## 한계/투명성 기록
- Trace 첫 시도에서 하네스 키 입력으로 편집기 텍스트가 일시 변형됨(디스크 원본 동일 확인, Revert 후 재실행 일치). 
- 클린 프로필 반복·W2·Dbux·CoGraph S3·CodeMap S2–S4 미수행. 전부 UNVERIFIED로 표기, 삭제 없음.
- 자동화 입력(좌표 클릭)이 일부 사용됨. 인간 피험자 없음.
