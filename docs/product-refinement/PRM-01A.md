# PRM-01A — Process-Level Memory Profiling

작업 경로는 `C:\dev\p13\cogic-refinement`, 브랜치는 `feat/product-refinement`다. 기준 HEAD는 `e6ede70c99e4b97d7a7fc6db37420e12680fc5b4`이고 기존 [Draft PR #116](https://github.com/ppsssj/Cogic/pull/116)에 후속 커밋으로 기록한다.

## A. 기존 계측과 한계

| 자산 | 확인 결과 |
|---|---|
| EXP-03 `exp03-paging-monitor.ps1` | 기본 5초 간격의 시스템 가용 메모리와 paging, commit 비율 CSV. VS Code 역할별 PID와 요청의 귀속 정보는 없다. |
| `pipelineProfile.ts`, `CodeGraphPanel.ts`, `analyze.ts` | `COGIC_PIPELINE_PROFILE`로 opt-in JSONL을 남긴다. 요청 ID, wall time, 프로세스 내 monotonic time, Program/Depth 경계, cache 결과 및 IPC 상태가 있다. Active 결과의 `payload.ready`는 host의 `process.memoryUsage()`를 포함한다. |
| `App.tsx`, `CanvasPane.tsx` | Webview 수신·준비·state 예약, debug의 graph 적용, canvas commit과 animation frame 콜백 두 번을 구분한다. 일정한 UI나 물리적 paint를 입증하려면 별도 관찰이 필요하다. |
| P12-C/C2 및 P12-D | P12-C Vite D2 시도가 약 392MiB 가용 표본에서 중단됐고 완료 그래프가 없다. P12-D의 과거 isolated smoke는 1초 표본과 요청 연결을 남겼지만 일부는 실행 시작을 관측하지 못했다. 당시 400MiB guard 결과는 이번 700MiB 기준과 구분한다. |
| P18 렌더 계측 | renderer ledger, JS heap, process/GPU 요약과 시스템 가용량을 일부 기록했다. 예를 들어 P18-G expanded stress의 45–194MiB JS heap은 forced GC 없이 샘플링했다. post-dispose retained memory나 누수 판정의 근거로 쓰지 않는다. |
| PRA-01/02 | PRA-01 원본은 확보하지 못했다. PRA-02의 역할 분리, 작은 fixture, 700MiB, 종료 후 회복 계획을 계측기에 반영했다. PRI-01A의 615MiB 기록은 안전 여유 판단 자료다. |

P12의 Vite 중단은 시스템 메모리 압박과 요청 미완료의 관측이다. 해당 기록만으로 비용을 한 프로세스에 귀속하거나 누수를 확정할 수 없다.

## B. 프로세스별 계측 설계

`measure-memory.ps1`은 Windows PowerShell에서 새 JSONL을 만든다. `Win32_Process`에서 PID·parent PID·생성 시각과 역할 판단 재료를 읽고, 선택한 트리 및 sampler에만 .NET 프로세스 메모리 카운터를 조회한다. CPU는 sampler 자신의 누적 프로세스 시간만 기록한다. root는 시험 인스턴스의 PID와 시작 UTC 시각으로 고정한다. 같은 PID의 새 프로세스는 새 identity다. 관측된 자손은 root가 먼저 종료해도 같은 identity인 동안 추적한다. 부모보다 먼저 시작된 프로세스를 재사용된 parent PID에 연결하지 않는다.

| 대상 | 역할 판정과 한계 |
|---|---|
| Extension Host | 명시적인 extension host 실행 서명 또는 Process Explorer로 확인한 PID·시작 시각 매핑. 일반 Node utility 프로세스는 Unknown. Host에는 Cogic 외 비용도 포함된다. |
| TypeScript Server | `tsserver.js`와 syntax/partialSemantic 모드를 대조하고, 기본 semantic 모드와 구분한다. 명령줄 확인이 불가능한 경우 역할을 직접 확인한 뒤 identity 매핑에 등록한다. Cogic의 자체 Program과 별개다. |
| Webview Renderer | 일반 Chromium renderer 표식은 `Unknown` 및 `renderer-unattributed`로 저장한다. 별도 근거로 확인한 renderer만 `WebviewRenderer`로 지정한다. 해당 프로세스가 다른 Webview를 함께 호스트할 수 있다. |
| GPU | gpu-process 서명 또는 확인한 identity. 기록된 것은 시스템에 잡힌 GPU 지원 프로세스의 Working Set/Private Bytes다. VRAM 및 장치 할당은 미계측이다. |
| 전체 인스턴스 | 지정 root와 알려진 자손. 다른 VS Code 인스턴스는 포함하지 않는다. 폴링 사이에 생성·종료된 프로세스는 누락될 수 있다. |
| 시스템과 sampler | 시스템 가용 물리 바이트를 수집 전후 기록한다. sampler의 Working Set, Private Bytes, 누적 CPU, 수집 elapsed time은 인스턴스 합계 밖에 둔다. |

CIM 전체 조회가 실패하면 수집 공백으로 표시하고 마지막 identity 목록을 보존한다. 개별 프로세스 조회가 실패하면 값을 null로 두며 coverage를 별도로 기록한다. 정상 스냅샷에서 직전 PID가 사라지면 `not-present`, 같은 PID의 새 생성 시각이 있으면 `pid-reused`, 같은 identity 역할이 달라지면 `role-changed`를 기록한다. 누락 감지는 표본 사이의 정확한 종료 시각을 제공하지 않는다.

## C. 지표와 단위

OS 카운터와 Node 카운터는 원시 바이트로 저장하고 요약에서 1MiB = 1,048,576 bytes를 사용한다. 시스템 `availableBytes`는 `GlobalMemoryStatusEx`의 `ullAvailPhys`, 즉 Windows의 standby/free/zero 메모리 합계다. paging commit이나 특정 프로세스의 작업 집합은 포함하지 않는다. [Microsoft MEMORYSTATUSEX](https://learn.microsoft.com/windows/win32/api/sysinfoapi/ns-sysinfoapi-memorystatusex)

Working Set은 프로세스의 현재 resident 메모리이고 여러 PID의 합에는 공유 페이지 중복이 있을 수 있다. Private Bytes는 프로세스의 private 메모리 카운터로 resident 물리 메모리와 동일한 양으로 해석할 수 없다. Node RSS, heapUsed, heapTotal, external, arrayBuffers는 원래 필드를 분리해 보존한다. 특히 arrayBuffers는 external과 겹칠 수 있으며 Node RSS와 OS Working Set도 합산하지 않는다. [Process.WorkingSet64](https://learn.microsoft.com/dotnet/api/system.diagnostics.process.workingset64) · [Process.PrivateMemorySize64](https://learn.microsoft.com/dotnet/api/system.diagnostics.process.privatememorysize64)

## D. 구현·자체 검증

- `measure-memory.ps1`은 순번, UTC, monotonic elapsed, 샘플 수집 시간과 역할별 카운터를 JSONL로 기록한다. 기존 파일은 덮어쓰지 않는다.
- `join-memory-profile.ps1`은 종료된 sampler/pipeline/Webview/관찰 로그를 읽어 이벤트의 직전·직후 sample 순번과 UTC 차이를 기록한다. Webview 전달 이벤트는 발신 wall time과 host가 받은 wall time을 분리한다. 기존 요청 ID를 보존하며 이벤트를 생성하거나 샘플 간 메모리를 보간하지 않는다. 누락/문법 오류/비정상 순번은 gap으로 출력한다.
- `measure-memory.test.ps1`로 JSONL 생성·시간 순서, PID와 시작 시각, 종료·재사용·역할 변경, 계측 실패 및 coverage, 수치 단위, 초기 및 수집 종료 시점의 보호선, 로그 누락·손상, 이벤트 조인과 개인정보 필드 제외를 검증했다. 700MiB 이하 테스트는 입력값으로 주입했다.
- 독립 PowerShell 프로세스를 생성하고 자연 종료까지 샘플링했다. sampler와 시험 인스턴스 카운터 및 종료를 관측했다. 제품을 띄우지 않고 별도의 2초 CLI baseline도 확인했다.

## E. 실행 환경

시작 시 가용 메모리는 988MiB였다. 현재 checkout에서 기준 HEAD와 동일한 실행 빌드, webview 배포물 또는 VSIX를 확인하지 못했다. 사용자 기본 프로필에 확인된 Cogic 설치 디렉터리는 v0.1.0이다. 기준 v0.2.0 또는 현재 브랜치의 확인 가능한 격리 실행 환경과 추가 메모리 여유를 확보하지 못했다. 따라서 VS Code 제품 계측은 **ENVIRONMENT_BLOCKED**다. 빌드, 설치, Vite/Hono 실행, 상주 프로세스 종료는 수행하지 않았다.

후속 제품 계측용 [고정 fixture](prm-01a-fixture/tsconfig.json)는 `src/entry.ts`, `src/worker.ts` 두 파일, 정의 `entry`, `transform`, `increment` 세 개, 직접 호출 `entry → transform`, `transform → increment` 두 개를 기대한다. 실제 payload는 세 정의와 두 관계를 원본 ID로 검사한다. 파일 노드·placeholder·dataflow 등의 전체 수치는 실제 실행에서 따로 기록한다. 진입 파일 `src/entry.ts`, Depth 2, WebGL, 격리 VS Code 프로필을 고정한다. renderer fallback은 별도 조건으로 기록한다.

## F. 단계별 연결 및 제품 실행 상태

아래 제품 단계는 모두 **NOT_RUN**이다. 실제 측정은 §H의 독립 프로세스뿐이다.

| 단계 | 제품 실행 시 사용할 근거 |
|---|---|
| 1. 실행 전 baseline | root 파일을 두지 않고 30초 시스템/sampler 표본. baseline 시작은 측정자 mark로 기록. |
| 2. workspace 및 idle | 새 인스턴스 PID와 시작 시각을 등록한 뒤 workspace open 시각과 idle 판정 근거를 별도 기록. 자동 분석은 별개 request ID로 저장. |
| 3. Generate 입력 | 하네스 실제 클릭 직후 UTC. `pipeline.request.sent`는 전송 시점. |
| 4. 분석 시작 | host `request.begin`. 눌렀으나 억제된 요청은 `request.suppressed`로 구분. |
| 5. Program 생성 | `analyzer.program.created`와 `createProgramMs`. 이벤트가 계측되는 경로인지 cold miss에서 먼저 확인. |
| 6. 분석·관계 | `depth.begin/end`와 해당 analyzer 로그. 후속 graph 계산 비용도 단계 간격으로만 해석. |
| 7. Payload 준비 | `payload.ready`의 수·host Node 메모리. 크기나 IPC 복사 바이트로 해석하지 않는다. |
| 8. IPC | `postMessage.call/resolved` 및 `pipeline.result.received`. 전송 수락은 적용 또는 화면 안정화와 구분. |
| 9. 적용 | `analysisResult.applied.active.graph` 및 새 revision 확인. `pipeline.state.queued`만으로 확인하지 않는다. |
| 10. 안정화 | Canvas commit 및 두 animation frame은 보조 증거. 동일 request/revision에서 renderer·노드/간선·layout이 연속 관측에서 안정되는 시각을 `renderer-stable`로 기록. |
| 11. 실제 cache hit | 동일 조건에서 `cache.lookup=hit`, Program/분석 경로 미실행, 실제 적용 및 최초 분석 시각 보존을 PRV-01A 방식으로 대조. |
| 12. 별도 cache miss | 준비한 cold 조건에서 `cache.lookup=miss`와 Program 생성/적용을 확인. `disabled`는 별개 상태. |
| 13. 취소 | 취소 입력과 request ID, 기존 취소 경로, host의 `request.cancelled/dropped`, Webview의 늦은 결과 적용 여부를 각각 확인. 취소 입력 전에 끝난 측정의 취소는 미검증. |
| 14. 패널 종료 | 하네스에서 실제 닫힘을 확인해 UTC를 기록. 제품의 일반 dispose 경로가 독립 pipeline 이벤트를 내는 것으로 가정하지 않는다. |
| 15. 회복 | 닫기 직전 및 30초·60초 뒤 동일 카운터를 비교. 같은 인스턴스·역할의 identity와 잔존 프로세스를 기록. |

## G. 증가 원인과 회복 해석

이번 자료에는 Cogic Program, GraphPayload IPC, Webview 렌더링 또는 GPU를 관측한 값이 없다. 향후 런에서는 cold/warm, 탭을 닫기 전후, 동일 renderer에서 같은 지표의 관측 최대값·idle 유지량·반복별 회복을 비교한다. 성능 로그의 큰 구간과 메모리 증가의 동시 발생만으로 인과를 판정하지 않는다. 단발 피크, allocator 회수 지연, 의도된 캐시 보존, 반복되는 retained memory 증가를 구분한다. 한 번의 잔존량으로 누수를 확정하지 않는다. SourceFile의 24,000,000 문자와 분석 결과 캐시 40개 제한은 바이트 상한이 아니다.

## H. 원시 기록, 오버헤드 및 안전성

[독립 프로세스 원본 JSONL](prm-01a-evidence/isolated-process.jsonl)은 제품 런에 해당하지 않는다. 같은 로컬 Windows 환경의 1초 목표 간격에서 약 8.23초 동안 9개 표본을 기록했다. 마지막 수집을 포함해 설정 시간보다 조금 더 걸렸다.

| 요약 | 관측값 |
|---|---:|
| 시스템 최저 가용 표본 | 904.83MiB |
| 시험 root Working Set / Private Bytes 최대 | 72.48 / 59.48MiB |
| sampler Working Set / Private Bytes 최대 | 133.60 / 102.74MiB |
| sampler 누적 CPU 차이 | 1,359.375ms |
| 수집 wall time | 최초 482ms, 이후 237–258ms |

샘플러 CPU와 메모리는 sampler 프로세스 자체의 관측값이다. WMI provider의 별도 비용과 sampler가 없는 대조 실행은 측정하지 않았다. 이 수치를 제품 delta에서 일괄 차감하지 않는다. 원본은 UTC, PID, 역할, 수치 및 고정 상태 코드만 포함한다. 사용자명, 계정, 절대 경로, 명령행과 자격 증명 노출을 확인했다. 수집 시작과 끝 사이에 순간적인 하락이 생길 수 있으며, 동기 Program 생성은 취소 반영이 늦을 수 있다.

700MiB(734,003,200 bytes) 이하 또는 필수 시스템 카운터 누락이면 sampler는 이후 수집을 중단하고 종료 원인과 선택적 `-SafetySignal`을 남긴다. 하네스나 운영자는 신호를 보면 새 Generate를 금지하고 현재 요청에서 지원하는 취소를 시도한다. 이 스크립트는 프로세스를 종료하거나 취소 입력을 전송하지 않는다. 자동 종료가 추가로 필요할 경우 실행 주체가 이번 실험에서 만든 테스트 인스턴스의 핸들과 시작 시각을 확인해야 한다.

## I. W3와 장비

현재 장비에서 입증된 범위는 독립 sampler와 작은 독립 프로세스의 계측이다. 이전 작은 VS Code 스모크에서도 시작 가용량 약 2.3GiB에서 1초 표본이 861MiB까지 내려갔다. 이번 시작 가용량으로는 700MiB 선을 넘는 사실만으로 제품을 실행할 근거가 부족하다. W3는 **환경 차단 유지**로 판정한다. 대형 프로젝트 재개에는 일치하는 제품 빌드와 배경 부하를 통제할 수 있는 별도 실행 환경, 작은 제품 fixture의 종료·회복까지 재현할 수 있는 여유가 필요하다. 현 장비에서 그 조건을 확보할 수 없다면 더 많은 물리 메모리 또는 별도 장비가 필요하다. 기존 W3 계획 및 237개 계획 슬롯은 변경하지 않았다. 제품 메모리 자료로 사람의 이해도나 작업 효율을 판정하지 않는다.

## J. 후속 계측과 최적화 후보

Host에서 cold Program과 GraphPayload 준비 사이의 증가가 반복 확인되면 Program/AST와 결과 보존의 생존 기간을 분리해 본다. Host 전송 시점과 renderer 수신 이후의 증가가 반복해서 나뉘면 직렬화와 renderer 객체 유지에서 추가 계측점을 검토한다. GPU 프로세스 Private Bytes만 증가하면 별도의 장치 메모리 근거가 필요하다. 역할별 관측이 쌓이기 전에는 캐시 축소/제거, Program 재설계 또는 렌더러 교체를 선택하지 않는다.

## K. 실행 방법 및 누적 공백

Windows PowerShell에서 새 출력 경로를 지정한다. `root.json`은 실험에서 생성한 루트의 `{"pid":123,"startedUtc":"…Z"}` 형식이다. 시작 시 없으면 baseline부터 기록하고, 확인 후 임시 파일을 같은 디렉터리에서 이름 변경해 게시한다. root identity는 한 번만 고정된다. `roles.json`은 PID·startedUtc·role 객체 배열이며 확인 근거는 로그 외부에 별도로 보관한다. 실측 전 실행 헤드룸을 별도로 평가한다.

```powershell
powershell -NoProfile -File docs/product-refinement/measure-memory.test.ps1 -OutputDirectory <new-dir> -Live
powershell -NoProfile -File docs/product-refinement/measure-memory.ps1 -Out memory.jsonl -RootFile root.json -RoleMap roles.json -StopFile stop.flag -SafetySignal safety.jsonl
powershell -NoProfile -File docs/product-refinement/join-memory-profile.ps1 -Samples memory.jsonl -Pipeline pipeline.jsonl -Webview webview.jsonl -Observations observations.jsonl -Out joined.jsonl
```

원본 pipeline은 fixture 경로와 기타 세부값이 있을 수 있어 외부 공유 전에 검토한다. 조인 결과에는 허용된 지표만 기록한다. `observations.jsonl`에는 실제 관측 후 `event`, `timestampUtc`, 해당하는 `requestId`를 기록한다. 벽시계 변화나 PC 간 오차가 있으면 표본 연결에 제약이 있다.

현재 제품 브랜치의 VS Code UI, 실제 cache hit/miss와 취소/회복, 이전/이후 전체 분석 결과 비교, 실제 DAP 수명주기, 두 renderer의 표현, 전체 빌드·타입 검사, Export E2E는 미실행 또는 환경 차단 상태다. 기존 `runtimeObservationLifecycle.test.ts` 차단은 그대로다. Phase E는 실행하지 않았다.
