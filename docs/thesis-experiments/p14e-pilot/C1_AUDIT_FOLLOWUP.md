# C1 감사 후속 — 재분류, 구현 누락 재현, 수정 계획, JSX Props 최소 확장 설계

- **작성일:** 2026-11-29
- **선행:** [C1_RELATION_AUDIT.md](C1_RELATION_AUDIT.md)(이하 "감사")
- **연구자 지시(요지):**
  - Cogic의 최상위 목적은 사람이 코드를 더 잘 이해하도록 돕는 것이다. 관계 정의는 수단이다.
  - 다음 세 가지를 분리한다: 명확한 언어 의미, 분석기의 구현 누락, 그래프 표현 방식의 논쟁.
  - 모든 개선을 사람 대상 연구에 의존시키지 않는다.
- **이번 단계에서 바꾸지 않은 것:**
  - C1, GT v1, scorer, 기존 AI 검토 결과
  - Cogic 제품 코드, Workbench 자료, 배포 웹
- **산출물:** 재현과 계획만 만들었다. 제품 수정은 연구자 승인 후 별도 브랜치·PR로 한다.
- **연구 상태:** 공식 정확도 BLOCKED. PR #62 병합하지 않음. 참여자 모집 보류.
- **기준 커밋 구분:**
  - **기존 평가:** analyzer 커밋 `6ee7784`(tree `175409d`·`5698ec4`, [p14c-protocol/evaluation-protocol.md](../p14c-protocol/evaluation-protocol.md))
  - **재현에 쓴 코드:** 이 브랜치 base `main` `573d484`의 `src/analyzer`, `webview-ui`
  - **제품 개선:** `main`에서 새 브랜치로 시작한다. 결과는 "개선 커밋 X 기준"으로 따로 표기하고, v1 평가 결과와 섞지 않는다.

## 1. 감사 결과 재분류

**분류 기준:**
- **A** — 기존 정의(C1)에도 포함되지만 구현에서 누락된 관계
- **B** — 언어 의미가 명확하지만 기존 정의에서 제외된 관계
- **C** — 실제 의미는 확인되지만 그래프 표현 방식에 논쟁이 있는 관계

C1과 어긋난다는 사실만으로 제품 관점에서 잘못이라고 판단하지 않는다.

| ID | 항목 | 분류 | 판단 근거 | 제품 조치 | 연구 조치 |
|---|---|---|---|---|---|
| D-1 | 다른 파일 선언으로의 references | **A** | C1-8·정의 §4.3이 포함한다. 구현은 같은 파일만 만든다(재현 R1) | 수정(PR-1) | 없음 |
| D-2 | 익명 콜백 안의 references | **A** | C1-3 투명 규칙은 모든 관계에 적용된다. 호출은 되는데 참조만 빠진다(R2) | 수정(PR-1) | 없음 |
| D-3 | 모듈 최상위 references | **A** | C1-3 "모듈 최상위는 `<file>`"(R3) | 수정(PR-1) | 없음 |
| D-6 | 메서드·메서드 파라미터 데코레이터 팩토리 호출과 인자 | **A** | C1-4 규칙 2–3이 모든 데코레이터 위치에 같다고 정한다(R4) | 수정(PR-2) | owner(평가 문맥 vs 구조)는 C로 유지(Q4) |
| D-11 | 기본 매개변수 초기화식 안의 호출 | **A**(신규) | 정의 §4.1의 "owner 코드 안의 호출식"이다. 함수·메서드·화살표 세 경우 모두 관계가 없다(R5) | 수정(PR-3) | owner는 그 함수(초기화식은 호출 시 그 함수의 파라미터 스코프에서 평가됨). C1에 문장으로 명시하는 것을 권함 |
| R-1 | **모듈 최상위 관계가 화면에 그려지지 않음** | **A**(렌더링) | 분석 결과에는 있다. 파일이 그룹 컨테이너로만 그려지고, 파일이 출발점인 edge가 사라진다(R11, R4) | 수정(PR-4) | 없음 |
| D-4 | JSX 태그에 `calls`와 함께 생기는 `references` | **A**(C1이 제외) | 같은 정보가 중복된다. 제품 관점에서도 근거 없는 중복 edge다(R7) | JSX PR에서 정리(PR-6) | 없음 |
| D-7 | TS lib 대상 관계 | **A** | C1-8은 lib 대상도 관계로 본다. 다만 표시하면 그래프가 커진다 | 보류(표시 정책과 함께 결정) | 없음 |
| D-8 | `super(...)` | **B** | 언어 의미는 명확하다: 상위 생성자를 실행한다(감사 S-ECMA-3). C1은 OPEN-2. 구현은 같은 파일이면 없음, 다른 파일이면 이름이 `super`인 외부 노드로 `calls`가 생겨 일관되지 않다(R10) | 최소 수정: 같은 파일·다른 파일 동작 통일(PR-5). 대상은 상위 클래스로 | 생성자 노드 논의(C)와 함께 C2 후보 |
| D-9a | `f.call(thisArg, ...args)` | **A** | 즉시 호출. C1이 calls(determinate)로 포함한다. 인자는 한 칸씩 밀린다(args[i+1] → 파라미터 i). 구현은 references만 만든다(R9) | 수정(PR-5): calls + 밀린 위치의 dataflow | 없음 |
| D-9b | `f.apply(thisArg, array)` | **A**(calls) / **C**(dataflow) | 즉시 호출. 배열 인자의 위치별 dataflow는 배열 리터럴·튜플일 때만 정할 수 있다 | calls만 수정(PR-5). dataflow는 C1-5의 spread 규칙에 준해 리터럴일 때만 | 없음 |
| D-9c | `f.bind(thisArg, ...)` | **B/C** | bind 자체는 **호출이 아니다**. 묶인 새 함수를 만들 뿐이다. C1이 bind를 calls로 묶은 것은 재검토 대상이다. 묶인 함수를 나중에 부르면(`const g = f.bind(...); g()`) 그 호출이 `f`로의 calls다(별칭 호출과 같은 논리) | bind 지점은 references 유지. 묶인 함수 호출만 calls로(PR-5, 범위가 커지면 분리) | **C1 재검토 기록:** "bind는 호출 아님, 묶인 함수의 호출이 calls". GT v1 `c08-dynamic-access` 26행 `greet.call(…) + bound("yo")`는 두 지점 모두 같은 (owner, 대상)이라 결과는 같다 |
| D-5 | 일반 속성 쓰기(`Counter.count = …`) | **C** | 실제 값 변경이다. C1의 `updates`는 framework 상태만 뜻하므로 C1 기준 FP다. 그러나 삭제가 답은 아니다. 구현도 우연에 가깝다: 뿌리가 클래스 이름인 정적 속성 쓰기만 잡고, 인스턴스 속성 쓰기(`c.total += 1`)는 잡지 않는다(R8) | 설계 후 결정: framework 상태 갱신과 일반 속성 변경을 **구분해** 표현(§4 "D-5 처리 후보"). 그 전까지 현재 동작 유지 | 일반 변경을 별도 관계로 둘지는 C2 후보 |
| JSX-P | JSX Props 전달 | **B** | props 객체가 컴포넌트의 첫 인자다(감사 S-TS-1, S-REACT-1, S-REACT-4). 전달 자체는 언어·framework 의미로 확정된다 | 최소 확장 설계(§3) | **표현 방식**만 사람 비교 대상(§5) |
| JSX-R | JSX `calls` vs `renders` | **C** | 실행 주체는 React다(S-REACT-2·3). 표현 논쟁 | 현행 유지(`calls` + label `jsx`) | 비교 후보 |
| CTOR | 생성자 노드 분리 | **C** | 생성자 본문 실행은 명확하다(S-ECMA-2). 노드로 둘지는 표현 선택이다 | 보류 | 비교 후보 |
| ANON | 익명 콜백 노드 분리 | **C** | 함수 객체라는 사실은 명확하다. 노드로 둘지는 표현 선택이다 | 보류 | 비교 후보(연습 3 편향 해소 후) |
| DECO | 데코레이터 owner(평가 문맥 vs 구조) | **C** | 평가 위치는 설정에 의존한다(P14-D) | D-6 수정은 C1-4(평가 문맥)대로 | 기존 Q4 |
| RET | 반환값·대입 흐름 | **B** | 언어 의미가 명확하다. 현재 데이터 흐름 표현이 없다 | 보류(범위 큼) | C2 후보 |
| REF-SPLIT | references 성격 분할(타입/값/콜백 전달) | **C** | 의미 구분은 명확하나 종류를 늘릴지는 표현 선택 | 보류 | C2 후보 |
| D-10 | 데코레이터 인자 안 참조의 owner | **A**(INFERRED) | C1-4 규칙 3. probe에서 구분하지 못함 | PR-2에서 함께 확인 | 없음 |

## 2. 재현 결과

- **위치(저장소 밖):** `p14e-data/c1-audit/repro/`. 최소 재현 코드는 `workspace/src/r*.ts(x)`에 있다.
- **분석 단계:** 확장 프로그램이 쓰는 `analyzeWithWorkspace`로 실행했다(`analyze-repro.cjs` → `analysis-output.txt`).
- **렌더링 단계:** 빌드한 확장 프로그램을 실제 VS Code에서 열고 **Generate** 후 화면의 React Flow DOM만 읽었다(`render-run.mjs` → `render-*/result.json`, 스크린샷 `*.png`). 제품 test hook은 쓰지 않았다.
- **환경:** VS Code 데스크톱, depth `0 · file only`, 사례마다 새 프로필로 실행했다. 메모리 감시를 붙였고 중단된 실행은 다시 돌렸다.

| # | 최소 재현 | 현재 분석 결과 | 현재 화면 | 기대(C1·언어 의미) | 영향받는 코드 | 회귀 위험 |
|---|---|---|---|---|---|---|
| R1 | `r1-cross-file-ref.ts`: `load(u: User): User`, `kind(s: typeof Store)` (User·Store는 다른 파일) | edge 0개 | edge 0개 | `references load→User(external)`, `references kind→Store(external)` | `addReferenceEdgesForOwner` 2257행의 같은 파일 조건, `ensureExternalNode` | 중. 외부 노드가 늘어 그래프가 커진다. 기존 references 테스트 39곳 |
| R2 | `r2-anon-callback-ref.ts`: `xs.map((x) => score(x as Item))` | `calls rank→score`, `dataflow rank→score 0`. **`references rank→Item` 없음** | 분석과 같음 | `references rank→Item` 추가 | `isNodeBoundaryForOwner`(2005–2014행)가 이름 없는 화살표에서 멈춤 | 중. 경계 규칙을 `walk`의 owner 규칙과 맞춰야 한다. framework 콜백(별도 노드)은 경계를 유지해야 함 |
| R3 | `r3-toplevel-ref.ts`: `const registry = [handler]`, `const config: Config` | edge 0개 | edge 0개 | `references <file>→handler`, `references <file>→Config` | file 노드가 `ownerDeclById`에 없음 | 중. R-1(화면 누락) 해결 전에는 보이지 않음 |
| R4 | `r4-method-decorators.ts`: `@Get(":id")` 메서드, `@Body()` 메서드 파라미터, `@Inject(Repo)` 생성자 파라미터 | `calls <file>→Inject`, `dataflow …Inject 0`만 있음. **Get, Body 없음** | **Inject edge도 화면에 없음**(R-1) | `calls <file>→Get`, `dataflow <file>→Get 0`, `calls <file>→Body` | `walk`의 메서드 분기(2580–2591행)가 `node.body`만 순회 | 중. GT `CALL-DECORATOR-METHOD` 8, `DF-DECORATOR-METHOD` 7은 FN에서 TP로 바뀌어야 함. owner 논쟁(Q4)과는 별개로 C1-4를 따름 |
| R5 | `r5-default-param.ts`: `greet(name = defaultName())`, `tick(at = now())`(메서드), `shout = (text = defaultName()) => …` | edge 0개 | edge 0개 | `calls greet→defaultName`, `calls Clock.tick→now`, `calls shout→defaultName` | `walk`의 함수·메서드·화살표 분기가 body만 순회. 파라미터 초기화식이 빠짐 | 낮음~중. 파라미터의 타입 참조와 순회 순서를 확인해야 함 |
| R6 | `r6-process.ts`: 연구자 예시 `process()` | `calls` 3개, `dataflow` 2개(`user <- user`, `profile <- profile`) + 타입 references 4개 | **같은 9개 edge가 모두 그려짐** | Calls 3, Dataflow 2 | — | **정상.** 결함 없음 |
| R7 | `r7-jsx-props.tsx`: `<Badge text="new" />`, `<Card title={…} count={1} active key="k" {...extra}>` | `calls Header→Badge [jsx]`, `calls Page→Card [jsx]`, `calls Page→Badge [jsx]`. **props 정보 없음**, 같은 쌍의 `references` 3개(D-4) | 분석과 같음 | calls 유지 + props 정보(§3) | `resolveJsxTarget`, `addEdge`(같은 쌍 중복 제거 시 지점 정보 소실) | §3.6 |
| R8 | `r8-updates-nonstate.ts`: `Counter.count = Counter.count + 1`, `c.total += 1` | `updates bump→Counter`만. 인스턴스 속성 쓰기는 없음 | — | 제품: 일반 변경과 상태 갱신 구분(§4 "D-5 처리 후보") | `resolveHookSourceIdForExpression` | 중 |
| R9 | `r9-call-apply-bind.ts`: `add.call(null,1,2)`, `add.apply(null,[1,2])`, `const f = add.bind(null,1); f(2)`, `return add.bind(null,1)` | 네 함수 모두 `references → add`만. **calls 없음** | — | call·apply: `calls → add`. bind 지점: references. `f(2)`: `calls → add` | `resolveCallTarget`(lib `Function.prototype.call`로 해석되어 null) | 낮음~중 |
| R10 | `r10-super.ts`: `A extends LocalBase { super(1) }`, `B extends RemoteBase(다른 파일) { super(2) }` | A: 관계 없음. B: `calls B→"super (r10-base.ts)"`, `dataflow …n <- 2` | — | 일관된 규칙(제안: 상위 클래스로의 관계, C2 결정 전에는 둘 다 같은 처리) | `resolveCallTarget`의 SuperKeyword 처리 | 낮음 |
| R11 | `r11-toplevel-call.ts`: 최상위 `init(1)`, `new Service("main")`, 함수 안 `init(2)` | `<file>→init` calls·dataflow, `<file>→Service` constructs·dataflow, `run→init` calls·dataflow(6개) | **`run→init` 2개만 그려짐.** 파일 출발 4개가 화면에 없음 | 6개 모두 표시 | `CanvasPane.tsx`: 파일을 그룹 컨테이너(`fileGroup`, 1728행·2070–2097행)로만 그림. edge 끝점 id는 같지만 그려지지 않음. 원인은 컨테이너에 연결 handle이 없는 것으로 추정(INFERRED, 미확인) | 중. 그룹 노드에 handle을 두거나 "모듈 최상위" 가상 노드를 둘지 결정 필요. aggregate·focus·trace 테스트에 영향 |

- **R6 결론:** 연구자 예시의 `process()`는 분석과 화면 모두에서 Calls 3개·Dataflow 2개가 정상이다(VERIFIED). 다만 같은 코드가 **모듈 최상위에 있으면** 화면에 하나도 보이지 않는다(R11, R-1).
- **R7 부수 관찰:** r7 fixture의 `Page`에 진단 2개가 표시된다(`key`·spread의 타입 오류로 추정, React 타입 없는 shim). 관계 해석에는 영향이 없었다.

## 3. JSX Props 최소 확장 설계(후보 JP-0)

### 3.1 언어·framework 의미 (확인된 사실)

- 함수 컴포넌트는 props 객체 하나를 첫 인자로 받는다: "React component functions accept a single argument, a `props` object"(react.dev, Passing Props); "its first argument is a `props` object"(TS Handbook JSX).
- JSX는 `_jsx(type, props)`로 바뀐다(React blog 2020-09-22). 컴포넌트는 React가 렌더링 때 부른다(react.dev, Rules of React).
- 특수 속성:
  - `key`: "your components won't receive `key` as a prop"(react.dev, Rendering Lists).
  - `children`: "the parent component will receive that content in a prop called `children`"(react.dev, Passing Props).
  - spread: "This forwards all of `Profile`'s props to the `Avatar` without listing each of their names."(같은 페이지)
  - `ref`: "Starting in React 19, you can now access `ref` as a prop for function components"(react.dev, React 19 blog). **React 버전에 따라 다르다.**

### 3.2 설계 원칙

1. 현재 JSX `calls`(label `jsx`)를 그대로 둔다. 일반 직접 호출과는 label로 이미 구분된다.
2. Props는 **위치 인자가 아니다.** 각 속성을 argIndex 0, 1, 2…로 표현하지 않는다. 전달 단위는 "props 객체(파라미터 0) 안의 이름 있는 속성"이다.
3. 확정할 수 없는 것은 만들지 않는다. spread의 속성 이름은 소스에서 열거할 수 있을 때만 적는다.
4. **1단계는 채점에 중립이어야 한다.** scorer는 모르는 edge kind나 `@@arg#i`가 없는 dataflow edge를 만나면 그 사례를 `SCORING_BLOCKED`로 처리한다(`tools/exp01/lib.mjs` 723–760행, fail-closed). 그래서 1단계는 **새 edge를 만들지 않고**, 기존 JSX `calls` edge에 선택 필드를 붙인다. scorer는 edge의 `id`·`kind`·`source`·`target`만 읽는다(같은 파일 724–744행). 추가 필드는 채점 결과를 바꾸지 않는다.

### 3.3 의미 계약 후보 JP-0 (C2 전체가 아니라 JSX Props만)

| 항목 | 규칙 |
|---|---|
| 적용 범위 | 태그가 노드인 함수·클래스 컴포넌트로 해석되는 JSX 요소. 즉 현재 JSX `calls`가 생기는 지점. intrinsic 태그(`<div>`), 대상 노드가 없는 컴포넌트, Fragment는 적용하지 않음 |
| 단위 | JSX 지점(파일·줄·열) × 속성 하나 |
| 속성 기록 | `name`(속성 이름), `valueKind`(`string` / `number` / `boolean-shorthand` / `identifier` / `expression` / `jsx` / `children`), `valueText`(소스 텍스트, 길이 제한), `range` |
| boolean 축약 | `<Card active />` → `name: active`, `valueKind: boolean-shorthand`(값 `true`) |
| children | 태그 사이 내용이 있으면 `name: children`, `valueKind: children`. 요소·텍스트 개수만 적고 내용은 다시 해석하지 않는다. 자식 JSX 요소는 각자 자기 `calls`·props를 가진다 |
| spread `{...expr}` | `name` 없이 `spread: true`, `valueText: expr`. 속성 이름은 **expr이 객체 리터럴일 때만** 열거한다. 그 밖에는 `unenumerated`. 이름을 추정하지 않는다 |
| `key` | 기록하되 `deliveredToComponent: false`(React가 쓰는 힌트) |
| `ref` | 기록하되 `deliveredToComponent: "react-version-dependent"`. React 19 이상 함수 컴포넌트에는 prop으로 전달된다. 버전을 확정할 수 없으면 판정하지 않는다 |
| 받는 쪽(수신) | 컴포넌트의 첫 파라미터를 본다. (a) 구조분해 `{ text }`: 같은 이름의 binding이 있으면 `receivedAs: "text"`, 없으면 `receivedAs: null`(rest 패턴이면 `"...rest"`). (b) 일반 이름 `props`: `receivedAs: "props.text"`. (c) 파라미터 없음: `receivedAs: null`, `unused: true`. (d) 클래스 컴포넌트: `receivedAs: "this.props.text"`(INFERRED, 확인 필요) |
| props 객체 전체 | 지점 단위로 `propsObject: { param: <첫 파라미터 이름 또는 패턴>, argIndex: 0 }`를 한 번 적는다. 개별 속성과 구분된다 |
| 결정성 | 컴포넌트가 determinate일 때만 기록한다(현재 JSX calls와 같음). 조건부 컴포넌트(`const C = a ? X : Y; <C/>`)는 기록하지 않는다 |
| 같은 (owner, 컴포넌트) 쌍의 여러 지점 | edge는 하나(현행 id `calls:src->tgt@@jsx@@` 유지), `sites[]` 배열에 지점별로 쌓는다. **현재는 첫 지점만 남고 나머지 지점 정보가 사라진다**(addEdge가 중복 키에서 바로 반환). 1단계에서 병합으로 바꾼다 |

예(연구자 시작 코드):

```text
calls Header → Badge   [jsx]
  sites[0]: r7:8  propsObject {param: "{ text }", argIndex 0}
    text = "new"   (string)   → receivedAs: text
```

### 3.4 단계 계획

| 단계 | 내용 | 채점 영향 | 화면 |
|---|---|---|---|
| 1단계(PR-6) | `GraphEdge`에 선택 필드 `jsx?: { sites: JsxSite[] }` 추가. 분석기가 JSX `calls` edge에 채움. D-4(중복 references) 정리. Inspector에 "Props" 섹션 추가(지점·속성·수신 이름). 캔버스는 기존 edge의 hover/선택 정보에만 표시 | **없음**(edge 집합 동일, D-4 정리로 C1 기준 references FP 감소) | 선택했을 때만 보임 |
| 2단계(승인 필요) | props를 캔버스에 별도 edge로 그리는 방식. 후보: (a) `dataflow` + id 접미사 `@@prop#<name>`, (b) 새 kind `props`. 둘 다 현 scorer에서 `SCORING_BLOCKED`를 일으키므로, **평가 어댑터·scorer 버전 변경을 연구자가 승인한 뒤에만** 한다 | 승인된 변경으로만 | 항상 보임 |

- **어느 표현이 이해에 효과적인지**(선택 시 표시 / 별도 edge / 속성별 edge)는 §5의 사람 비교 대상이다. **props 전달이 존재하는지는 비교 대상이 아니다.**

### 3.5 구조분해·일반 매개변수 지원 범위

| 컴포넌트 선언 | 1단계 지원 |
|---|---|
| `function C({ a, b }: P)` | 지원(binding 이름 매칭) |
| `function C({ a, ...rest }: P)` | 지원(`a` 직접, 나머지는 `...rest`) |
| `function C(props: P)` | 지원(`props.<name>`) |
| `const C = ({ a }: P) => …`, `const C: FC<P> = …` | 지원(화살표 초기화 노드) |
| `function C()` (파라미터 없음) | 속성 기록, `unused: true` |
| `class C extends Component<P>` | 기록만, 수신은 `this.props.<name>`(INFERRED) |
| `memo(C)`, `forwardRef(…)`, HOC 결과 | 현재 JSX calls 대상이 노드가 아니면 범위 밖 |

### 3.6 기존 구조에 미치는 영향

| 대상 | 영향 | 근거 |
|---|---|---|
| Dataflow 스키마·`arg#i` | 변경 없음(1단계는 dataflow를 만들지 않음) | 설계 원칙 4 |
| edge identity | JSX calls id 유지. `jsx.sites`는 id에 들어가지 않음 | `addEdge` 키 = `kind:src->tgt@@label@@hint` |
| 중복 제거 | 같은 키의 edge가 다시 오면 `sites`를 병합하도록 `addEdge` 수정 필요 | 현행은 첫 edge만 유지 |
| Inspector | `calls` 표시 분기에 Props 섹션 추가(`Inspector.tsx` 271–330행 근처) | 읽기 전용 표시 |
| Trace | trace 이벤트의 edge에 같은 필드가 실림. 크기 증가(속성 텍스트 길이 제한 필요) | `trace.push({ type: "edge", … })` |
| edge aggregation·focus | kind·끝점 기준이므로 영향 없음(INFERRED, 테스트로 확인 필요) | `src/shared/edgeAggregation.ts`, `focusNeighborhood.ts` |
| 저장된 그래프(JSON) | 선택 필드 추가라 이전 파일과 호환 | additive |
| scorer·GT | 변화 없음(채점 중립). D-4 정리로 C1 기준 references FP가 줄어듦. 이것은 "개선 커밋 기준" 결과로 따로 보고 | lib.mjs 724–744행 |

## 4. 수정 우선순위와 독립 PR 계획 (승인 전 계획, 구현하지 않음)

**공통 원칙:**
- **브랜치:** 각 PR은 `main`에서 새로 만든다. 연구 브랜치(PR #62)에서 시작하지 않는다.
- **테스트:**
  - 재현 파일을 축약해 `src/test`에 단위 테스트로 추가한다.
  - 렌더링 변경이 있으면 기존 `e2e/` 하네스 방식(실제 VS Code, DOM만 읽기)으로 확인한다.
- **보고:**
  - PR 설명에 "평가 기준 커밋 `6ee7784`과 무관한 제품 개선"을 명시한다.
  - C1 기준 재채점은 하지 않는다(BLOCKED). 하더라도 "개선 커밋 기준, 비공식"으로만 기록한다.

| 순서 | PR | 범위 | 분류 | 주요 변경 위치 | 회귀 위험과 확인 |
|---|---|---|---|---|---|
| 1 | **PR-4 모듈 최상위 관계 표시** | R-1. 파일이 출발점인 edge가 화면에 보이게 한다. 방식 결정 필요: (a) 그룹 컨테이너에 handle, (b) 컨테이너 안에 "module top-level" 앵커 노드 | A(렌더링) | `webview-ui/src/components/CanvasPane.tsx`(file group, edge handle) | 중. aggregate badge·focus·trace·export 하네스 재실행 |
| 2 | **PR-1 references 범위** | D-1 다른 파일, D-2 익명 콜백 안, D-3 모듈 최상위 | A | `addReferenceEdgesForOwner`, `isNodeBoundaryForOwner`, file 노드를 owner 목록에 추가, `ensureExternalNode` | 중. 외부 노드 증가로 그래프 크기·성능(P12 depth 측정) 확인. references 테스트 39곳 |
| 3 | **PR-2 메서드 데코레이터** | D-6, D-10 확인 | A | `walk`의 메서드 분기에서 데코레이터·파라미터 데코레이터를 바깥 owner로 순회 | 중. NestJS route owner와 같은 메서드라 중복 edge 여부 확인. 데코레이터 테스트가 현재 없으므로 신규 작성 |
| 4 | **PR-3 기본 매개변수** | D-11 | A | `walk`의 함수·메서드·화살표·생성자 분기에서 파라미터 초기화식 순회(owner = 그 함수, 생성자는 클래스) | 낮음~중 |
| 5 | **PR-5 간접 호출·super** | D-9a call, D-9b apply(calls), D-9c 묶인 함수 호출, D-8 super 일관화 | A / B | `resolveCallTarget` | 낮음~중. bind 지점 자체는 calls로 만들지 않음 |
| 6 | **PR-6 JSX Props 1단계** | §3 JP-0 1단계 + D-4 정리 + sites 병합 | B(채점 중립) | `protocol.ts`(선택 필드), `analyze.ts` JSX 분기·`addEdge`, `Inspector.tsx` | 중. JSX 테스트 10곳 |
| 보류 | D-5 일반 속성 변경 구분 | 아래 "D-5 처리 후보" 승인 후 | C | — | — |
| 보류 | D-7 lib 대상 | 표시 정책 결정 후 | A | — | 그래프 크기 |

### D-5 처리 후보 (결정 대기)

- **현재:** 뿌리가 노드인 속성 쓰기만 `updates`가 된다. 인스턴스 속성 쓰기는 없다.
  - C1 기준으로는 FP다.
  - 제품 관점에서는 실제 변경이지만, 우연히 일부만 잡힌다.
- **후보 1(채점 중립):**
  - framework 상태 갱신만 `updates`로 남긴다.
  - 일반 속성 쓰기는 같은 쌍의 `references` edge에 선택 필드 `writes: [{ expr, range }]`로 붙인다.
  - Inspector에서 "값을 바꿈"으로 보여 준다.
  - 인스턴스 속성 쓰기(`this.x =`, `obj.x =`)는 대상 노드가 정해질 때만 기록한다.
- **후보 2:** 새 관계 `mutates`를 만든다. scorer가 `SCORING_BLOCKED`를 일으키므로 평가 어댑터 승인이 필요하다.
- **권고:** 후보 1. 상태 갱신과 일반 변경이 그래프에서 구분되고, C1 기준 FP도 사라진다.

## 5. 사람 대상 연구 범위 (연구자 지시 반영)

| 대상 | 연구 질문 | 분류 | 출처 표기 |
|---|---|---|---|
| JSX Props | 전달이 **있는지**가 아니라, **어떻게 보여 주는 것이** 이해에 효과적인가(선택 시 표시 / 별도 edge / 속성별 edge) | 그래프 설계 연구 | 연구자 질문, 이 분석 |
| 생성자 노드 분리 | 분리한 그래프와 접은 그래프 중 무엇이 이해에 효과적인가 | 그래프 설계 연구 | 연구자 질문, 감사 ALT-4 |
| 익명 콜백 노드 분리 | 위와 같음 | 그래프 설계 연구 | 감사 ALT-5 |
| 데코레이터 귀속 | 기존 Q4 | 기존 Focused Review | P14-D 모델 A/B |
| P14-E AI 불일치(Q1–Q3, Q5) | 기존 그대로 | 기존 Focused Review | P14-E |

- **분리:** "그래프 설계 연구"는 기존 Focused Review(AI 불일치 판정)와 다른 문제 세트·학습 자료·집계로 운영한다. 결과를 합치지 않는다.

## 6. Workbench 학습 자료 수정 범위

| 버전 | 용도 | 수정 |
|---|---|---|
| **T1.1**(기존 C1 기반 Focused Review용) | Q1–Q5 | 승인된 수정만 반영한다. T-1(Notebook 문항을 다중 선택으로, dataflow 포함), T-2·T-3·T-4·T-9(언어 의미와 C1 표현 규칙을 구분하는 문장), T-5(C1 기준 단서). 문항 ID·정답 키 구조·내부 edge kind 이름(`dataflow` 등)과 scorer 키는 바꾸지 않는다 |
| **G1**(새 그래프 설계 연구용, 별도) | JSX Props·생성자·익명 콜백 비교 | 새로 작성한다. 연습 3(익명 콜백 정답 해설)은 G1에서 쓰지 않는다(T-7 편향 제거). JSX 레슨은 "props가 첫 인자"를 언어 사실로 먼저 가르치고 표현 방식은 중립으로 둔다 |

- **승인 절차:**
  - T1.1과 G1은 각각 해시를 새로 만들어 관리 화면에서 승인한다.
  - 승인 전에는 DRAFT다.
  - 배포 웹은 승인 후 갱신한다.
- **T-8(L5와 Q1 Fragment):** T1.1에서 "Fragment처럼 C1이 정하지 않은 형태가 있다"는 문장을 넣을지 연구자가 결정한다.
- **상세 문항과 수정 문안:** 저장소 밖 `p14e-data/c1-audit/APPENDIX_TUTORIAL_AUDIT.md`.

## 7. 기존 평가와 제품 호환성 요약

| 변경 | GT v1·C1 기준 채점 | scorer 입력 호환 | 비고 |
|---|---|---|---|
| PR-1·2·3·5(A) | C1 기준 FN이 TP로 바뀔 수 있음 | 호환(기존 kind·id 형식) | "개선 커밋 기준" 결과로만 보고 |
| PR-4(렌더링) | 영향 없음(분석 결과 동일) | 무관 | 화면만 바뀜 |
| PR-6 1단계 | edge 집합 동일 + D-4 정리 | 호환(선택 필드는 무시됨) | 채점 중립 |
| JSX 2단계·D-5 후보 2 | 새 edge | **비호환**(`SCORING_BLOCKED`) | 평가 어댑터·scorer 변경 승인 필요 |
| 용어 개선 | 없음 | 내부 kind·scorer 키는 바꾸지 않음 | 연구자 지시 |

## 8. 승인이 필요한 결정

1. PR-1–PR-6의 순서와 범위. 특히 PR-4에서 (a) 그룹 handle과 (b) 최상위 앵커 노드 중 무엇을 쓸지.
2. JP-0 1단계(채점 중립 메타데이터) 채택 여부. 2단계를 위한 평가 어댑터 변경을 언제 다룰지.
3. D-5 후보 1 채택 여부.
4. bind 처리(D-9c)를 C1 재검토 기록으로 남길지.
5. T1.1·G1 작성 착수.
