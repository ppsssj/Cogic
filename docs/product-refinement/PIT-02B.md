# PIT-02B — Type Resolution Context Correction

- 일자: 2026-12-14
- 기준: `feat/product-refinement` @ `28db3d1cd51406ab2709b30707a7574f8a40a10b` (Draft PR #116)
- 환경: Windows 11, VS Code 1.149.0, Node 24.12.0, TypeScript 5.9.3

## 1. 결론

PIT-02A의 결함 D를 고쳤습니다. 분석 결과의 타입 탐색은 이제 `process.cwd()`(Extension Host에서는 VS Code 설치 폴더)가 아니라 **분석 대상 프로젝트**를 기준으로 합니다.
T01–T10이 통과했고, 같은 테스트가 수정 전 소스에서는 10/12 실패합니다. 실제 VS Code 전체 단위 테스트 506건이 통과했습니다.

## 2. 원인과 코드 차이 (`src/analyzer/analyze.ts`, +22 −2)

`parseJsonConfigFileContent`에 설정 파일 이름이 없어 `options.configFilePath`가 비었고, TypeScript가 자동 `@types`와 `types` 항목을 cwd에서 찾았습니다.

| 위치 | 변경 |
|---|---|
| `readParsedTsConfig` | `tsconfigPath`를 `configFileName`으로 전달 |
| `buildWorkspaceRoots` | "설정이 있는가" 판정에서 `configFilePath`를 제외(`hasCompilerSettings`). 참조 설정을 병합한 옵션의 `configFilePath`는 루트 tsconfig로 고정 |
| workspace 분석 host | `getCurrentDirectory`를 워크스페이스 루트로 지정(tsconfig가 없는 경우에 쓰임) |
| 단일 파일 분석 | `getCurrentDirectory`를 파일 폴더로 지정. 경로 없는 untitled 버퍼는 `types: []` |

두 번째 행은 필수입니다. 설정 파일 이름만 전달하면 `options`가 더 이상 비어 있지 않아, `files: []` + `references` 형식의 tsconfig에서 참조 병합이 조용히 생략됩니다. 이 변이를 넣으면 T07b만 실패합니다.

`@types`를 일괄 제외하지 않았습니다. 외부 모듈 해석과 프로젝트의 `@types`는 그대로 포함됩니다. 상위 폴더의 `node_modules/@types`를 포함하는 것은 `tsc`와 같은 동작이라 유지했습니다.

## 3. 검증 (`e2e/pit-02b/types.test.mjs`)

cwd를 고정한 자식 프로세스에서 번들한 분석기를 실행합니다(`ts.sys`가 cwd를 메모화하기 때문). 비교 대상은 Program에 들어간 선언 파일, 활성 파일의 전체 semantic 진단, 제품 진단, **노드와 간선의 전체 내용**(시그니처와 대상 포함), 호출 목록입니다.

| ID | 내용 | 수정 전 | 수정 후 |
|---|---|---|---|
| T01 | 프로젝트·무관한 폴더·설치 폴더 흉내·빈 폴더 cwd에서 workspace와 depth 결과 전체 일치 | 실패 | 통과 |
| T02·T03 | 프로젝트 타입과 외부 모듈 포함, 무관한 타입 없음 | 실패 | 통과 |
| T04 | 명시적 `types` | 실패 | 통과 |
| T05 | `types: []` | 통과 | 통과 |
| T06 | 명시적 `typeRoots` | 통과 | 통과 |
| T07a | 상속한 `types`·`typeRoots` | 실패 | 통과 |
| T07b | solution 설정의 참조 병합 | 실패 | 통과 |
| T07c | 설정 없는 참조 | 실패 | 통과 |
| T08 | tsconfig 없음 | 실패 | 통과 |
| T09 | 단일 파일, untitled | 실패 | 통과 |
| T09 | multi-root | 실패 | 통과 |
| T10 | 캐시 OFF/ON, Program 세션, 타입 추가·수정 반영 | 실패 | 통과 |

T05·T06은 원래 cwd에 의존하지 않는 경우라 수정 전에도 통과합니다.

그 밖의 검증:
- `src/test/analyzerTypeResolution.test.ts`(npm test에 포함): 실제 VS Code에서 수정 전 0/2, 수정 후 2/2.
- 전체 단위 테스트 506 pass, lint 오류 0(경고 91, 기존과 같음), PRN·PRV Node 테스트 15 pass.
- 실제 제품(prn fixture): 설치본과 `.vscode-test` VS Code 모두 10노드.
- aggregate fixture(`.vscode-test`): 그래프에 `node_modules` 노드 없음. 수정 전에는 `node_modules/@types/node` 폴더가 나타났습니다(`pit-01b-evidence/aggregate-branch.json`).

### 수정 전후 그래프 차이 (`e2e/pit-02b/compare.mjs`)

| 대상 | cwd가 프로젝트 안일 때 | 설치본 상당 cwd일 때 | 수정 후 cwd 간 차이 |
|---|---|---|---|
| Cogic `depth.ts` (depth 3) | 차이 없음 | 선언 +108, 진단 −1, 노드 4개 제자리 변경·12개 추가, 간선 +50, 호출 1건 대상 교체 | 없음 |
| Cogic `runtimeDebug.ts` | 차이 없음 | 선언 +108, 진단 −4, 노드 1개 제자리 변경·6개 추가, 간선 +19, 호출 4건 교체 | 없음 |
| aggregate fixture(임시 복사본) | 저장소 타입 노드 1개·간선 5개 제거 | 차이 없음 | 없음 |

- **의도한 타입 해석 수정:** 프로젝트 `@types`가 들어오면서 `any`가 실제 타입이 되고(`(raw: string): any` → `string`), `Cannot find name 'setTimeout'` 같은 진단이 사라지고, `any.normalize`가 `PlatformPath.normalize`로 해석됩니다. fixture에서 사라진 것은 다른 저장소의 `console` 타입입니다.
- **회귀:** 이 비교에서는 발견하지 못했습니다. 사라진 노드는 모두 같은 ID의 시그니처 변경이거나 외부 저장소 노드입니다. 이 세 대상 밖은 확인하지 않았습니다.

### WebGL export 시간 초과 (PIT-02A 미확인 항목)

같은 `.vscode-test` VS Code, 같은 스크립트와 fixture에서 분석기만 바꾸자 `p24c` WebGL export가 61 PASS(72초)로 끝났습니다. 수정 전에는 2회 모두 시간 초과였습니다. 타입 혼입이 원인이었다는 것을 지지하지만, 수정 후 실행은 1회이고 초과 지점의 내부 원인은 분석하지 않았습니다.

## 4. 정정

PIT-01B §5-1·3과 PIT-02A §5의 **"같은 fixture가 5개 대신 10개 노드가 된 것은 `@types` 때문"이라는 설명은 틀렸습니다.**
그 fixture(`e2e/prn-01a/fixture`)는 `"types": []`를 지정하고, 새·옛 분석기 모두 어느 cwd에서나 10노드·8간선입니다. 10노드는 폴더 3, 파일 2, 심볼 5의 정상 그래프입니다. PIT-01B `export-probe-webgl.json`의 5노드는 **원인 미확인**입니다.
`node_modules/@types/node` 혼입 자체(aggregate fixture)와 결함 D의 원인(최소 재현)은 이 정정의 영향을 받지 않습니다.

## 5. 캐시와 Program 재사용

- **세션 `structureKey`:** `options`에 `configFilePath`가 들어가 키가 더 정확해집니다. 세션은 depth 실행 한 번 안에서만 살아 있습니다.
- **디스크 SourceFile 캐시:** 경로·mtime·크기 기준이라 영향 없습니다. T10에서 타입 추가·수정이 다음 분석에 반영됩니다.
- **패널 결과 캐시(기존 한계, 이번에 중요해짐):** 키에 `node_modules`의 상태가 없고, VS Code 파일 감시는 기본 설정에서 `node_modules`를 제외하는 것으로 알려져 있습니다. `@types`를 설치한 뒤 소스나 tsconfig를 바꾸기 전까지 이전 결과가 나올 수 있습니다. **재현하지 않았습니다.** 수정하지 않았습니다.

## 6. 기존 연구와의 관계

- **P11 ScriptKind 문제와는 별개**입니다. 그것은 디스크 파일을 어떤 문법으로 파싱하는가이고, 이번 것은 어떤 선언 파일이 Program에 들어오는가입니다.
- **확인된 사실:** P12-A는 cwd 의존 `@types`를 기록했습니다(Vite 그래프 1,078노드 중 114, Hono 85 중 2가 Cogic 저장소의 `@types/node`). EXP-03은 같은 이유로 측정 cwd를 고정했고, `W = N + 159`의 159에는 cwd의 `@types`가 포함됩니다. 이 수치들은 당시 리비전의 측정값으로 유효하며 원자료와 문서를 바꾸지 않았습니다.
- **미확인 가능성:** 새 코드에서는 cwd 고정이 `@types`를 더 이상 정하지 않으므로 같은 절차로 L·W·그래프 해시를 재현하면 값이 다를 수 있습니다. Vite는 루트 tsconfig가 없어 워크스페이스 루트 기준이 됩니다. 다시 측정하지 않았고, P14 정확도 자료에 대한 영향도 확인하지 않았습니다. 별도 연구 저장소는 열지 않았습니다.

## 7. 남은 한계와 미확인 사항

- 설치본에서 프로젝트 `@types`를 실제로 읽게 되므로 큰 프로젝트의 분석 시간과 메모리가 늘 수 있습니다. 측정하지 않았습니다.
- multi-root에서 패널은 첫 번째 폴더를 루트로 씁니다. 다른 폴더의 파일도 첫 폴더의 설정과 타입으로 해석됩니다(기존 동작, T09에 고정).
- solution 설정은 루트 tsconfig 위치에서만 타입을 찾습니다. 하위 폴더 참조 프로젝트만의 `node_modules/@types`는 들어오지 않습니다(monorepo 미시험).
- untitled 버퍼에는 자동 `@types`가 없습니다.
- React Flow 결함(PIT-02A B·C), PRL-C1, GitGuardian은 그대로입니다.

## 8. 실행 기록과 증거

순차 실행했고 중단 기준(750 MiB)에 닿은 단계는 없습니다. 전체 단위 테스트에서 최저 898 MiB로 1 GiB 경고선 아래였습니다.
`pit-02b-evidence/`는 새 도구로 만든 비식별화 사본(15개 파일, `manifest.json`에 전후 해시)이고, 원본은 git에서 제외한 `e2e/pit-02b/raw/`에 로컬 보존합니다.
대규모 W3, Phase E, React Flow 수정, `main` 병합, 릴리스는 하지 않았습니다.
