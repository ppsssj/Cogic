# Source Provenance verification harness

Windows 또는 Git을 사용할 수 있는 Node 환경에서 저장소 루트 기준으로 실행한다. 기존 webview 의존성의 `esbuild`를 Node가 읽을 수 있어야 한다. 이 스위트는 임시 로컬 repo, 저장된 소스 fixture, 명시적 GraphPayload 모델, 실제 제품 snapshot/JSON/HTML writer를 사용한다. 제품 패널 실행과는 별도다.

```powershell
node --max-old-space-size=128 --test --test-isolation=none e2e/prv-01a/provenance.test.mjs
```

기존 의존성이 workspace에 있다면 `NODE_PATH`에 설치된 `webview-ui/node_modules` 및 `node_modules`를 지정할 수 있다. 선택적인 단일 파일 analyzer 실행에는 기존 `typescript`가 필요하다. 실행 전 1,050MiB 이상의 여유를 확인하고, 별도 프로세스에서 테스트 이름 필터로 해당 사례만 실행한다.

```powershell
$env:COGIC_PRV_ANALYZER = '1'
node --max-old-space-size=128 --test --test-isolation=none --test-name-pattern "one-file analyzer" e2e/prv-01a/provenance.test.mjs
Remove-Item Env:COGIC_PRV_ANALYZER
```

## 향후 VS Code 드라이버 연결

1. 현재 브랜치와 일치하는 준비된 VS Code extension build 및 격리 프로필을 사용한다. 정의/호출자 선택 조건과 기대 상태는 수집한 출력에서 역산하지 않고 fixture에서 작성한다. T7의 .code-workspace는 두 root를 열고 A의 `src/multi.ts`가 B의 `src/shared.ts`를 호출하도록 한다. T8은 로컬 child 초기화, 부모 gitlink, child HEAD를 먼저 검증한다.
2. Generate의 request ID와 `analysisResult`의 `analyzedAt` 및 원본 GraphPayload를 수집한다. 같은 요청의 `analysisResult.applied.active.graph`와 적용 뒤 graph revision을 확인한다. Expand 또는 후속 자동 분석이 그래프를 교체한 경우에는 해당 캡처의 단계와 scope를 다시 확인한다.
3. 기존 Export Inspector helper로 **Include source provenance**가 켜진 Graph Data JSON을 저장한다. `PortableIds`는 실제 Export가 사용한 root 목록과 원본 node/edge ID 순서로 만든다. 화면에 보이는 집계 간선 대신 실제 분석 ID로 `assertProvenance`를 호출한다. HEAD 변경이나 파일 편집 전후에는 각 시점에서 검사한다.
4. 미저장 fixture는 텍스트 편집기와 패널을 다른 그룹에 배치한다. 디스크 hash와 dirty document를 확인하며 버퍼의 고유 함수 및 호출이 payload에 들어갈 때까지 기다린다. save 또는 restore 전후에는 Git API 이벤트와 상태를 관찰하고 기존 분석 시각·revision을 유지했는지 확인한다.
5. T6의 `profile`은 `COGIC_PIPELINE_PROFILE` JSONL에서 두 요청을 완료 시점까지 확보한다. 현재 request와 일치하는 `cache.lookup` 및 Program 생성 이벤트가 있어야 한다. 적용 이벤트는 webview debug 기록에서 받는다. 두 캡처의 `assertProvenance` 반환값과 request metadata, HEAD 관찰 시각을 `assertCacheHit`에 전달한다. 수집 누락, 결과 확인 없는 replay 또는 연결되지 않은 hit는 실제 hit 증거가 아니다.
6. 링크는 동일 snapshot의 `sourceLinkFor` 값이나 실제 HTML에서 노드를 선택해 확인한다. Git fixture는 remote URL과 로컬 remote-tracking ref만 설정하며 외부로 전송하지 않는다.
