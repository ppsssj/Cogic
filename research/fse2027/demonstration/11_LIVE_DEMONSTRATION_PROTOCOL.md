# 11. Live Demonstration Protocol (FSE-R06-A; 측정 전 고정)
- 제품: Cogic v0.2.0 (`ef26a8a`)을 `fse-r01` 워크트리에서 `build:all`+`package:vsix`로 재빌드한 VSIX(`cogic-0.2.0.vsix`, 5,235,942 B)를 격리된 user-data/extensions 디렉터리에 설치해 실행. 제품 소스·main·태그 변경 없음. Marketplace 설치본 아님(재배포 금지).
- 환경: Windows 11, 로컬 VS Code, 격리 프로필, CDP(포트 9334)로 실제 입력 구동, 화면은 CDP screenshot(원본 PNG). `COGIC_E2E_OBSERVABILITY=1`(제품 내장 관찰용 훅; 지오메트리·상태 읽기 전용)을 사용한다 — 화면 판독과 함께 사용하며, 훅 값만으로 화면 표시를 단정하지 않는다.
- 대상: `docs/demo-workspace`(작업 복사본, 소스 무수정). Hono 라이브 사례는 8GB 제약으로 **시도하지 않으며** 시도 전 UNVERIFIED로 둔다(스크립트 근거는 R01).
## 단계와 사전 기대 (모두 "수행 가능하면 PASS, 아니면 FAIL/UNVERIFIED")
- S1 Graph Generate 후 Folder/File/Symbol/Detail 전환: 레벨별 노드·선 수 변화, 동일 심볼 소속 확인.
- S2 심볼 선택 → Inspector에 관계·인자-매개변수 매핑 표시, 소스 이동(에디터가 대상 위치로 이동).
- S3 Graph Debugger Static: START=`checkoutCart`, END=`addVat` 대표 경로 표시.
- S4 실제 VS Code Node 디버그 세션에서 정지 → Runtime Observation → Compare 분류 화면.
- S5(선택) Architecture Health, HTML Report Export.
## Semantic Zoom 라이브 검증 (R4 연계)
레벨 왕복 시 표현 일관성, 선택 심볼 유지 여부, Focus/Multi-Focus 변화, 집계 간선↔Inspector 접근. **상태 유지를 제품이 지원하지 않으면 제한사항으로 기록**(성공으로 포장하지 않음). 모든 관계가 모든 레벨에 보인다고 가정하지 않는다. R4 보정 A1 유지.
## DAP 검증
실제 프로그램 실행 → DAP stop → 스택 프레임 → 프레임-심볼 매핑 → Compare 투영 → 화면 분류를 분리 기록. Runtime Only/Uncertain은 자연스럽게 재현될 때만 기록; 만들기 위해 코드·데이터를 바꾸지 않는다.
## 기록·제외
각 단계 결과 PASS/FAIL/UNVERIFIED/ENV_BLOCKED, 원본 PNG, 실패 보존. 합성·편집 금지. 로컬 경로·사용자명 노출 시 해당 PNG는 폐기(또는 재촬영)하고 폐기 사실 기록.
## 한계
단일 환경·1회 실행(반복 불가 사유: 8GB), 사용자 연구 아님, 시간·이해도 주장 없음.
