# PRL-C1 — Runtime Debug 세션 전환·종료 순서

- 일자: 2026-12-14
- 결론: **가정했던 결함 순서는 관찰되지 않았습니다.** 제품 코드 변경 없음.
- 방법: `e2e/prl-c1/dap.test.js`. 실제 js-debug(`pwa-node`), 컴파일된 production bridge·lifecycle, webview 없음. 36 passing.

| 상황 (Waiting·Observing 각 3회) | 최종 상태 |
|---|---|
| API stopDebugging / Stop 명령 / DAP disconnect / 디버기 강제 종료 / 프로세스 정상 종료 (30회) | 모두 `Incomplete` (`debug-session-ended-before-end`) |
| 사용자가 세션 선택기로 다른 세션 선택 (6회) | 모두 `Cancelled` (`target-debug-session-is-no-longer-active`), 이후 대상 종료에도 유지 |

- 종료 때는 항상 `state:Incomplete`가 대상의 활성 세션 전환보다 먼저였습니다. PRL-01A가 가정한 "전환이 terminate보다 먼저"는 30회 중 0회입니다.
- 첫 실행의 "다른 세션 시작" 3건은 포커스가 넘어가지 않아 전환 검증으로 세지 않습니다.
- 범위 밖: attach 세션, pwa-node 외 디버거, 여러 thread, 다른 VS Code 버전(1.149.0만), Graph Debugger UI에서 시작한 관찰.
- PRL-01A의 `todo` 테스트는 관찰되지 않은 합성 순서를 기록한 것이라 그대로 두었습니다.
