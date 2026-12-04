# Semantic Contract C1 — 관계 정의 타당성 감사 (분석 단계, C2 미확정)

- **작성일:** 2026-11-29
- **지위:** 분석·설계 검토 문서다. C1, GT v1, scorer, Cogic 제품 코드, Workbench 문제·학습 자료, 배포 웹은 **바꾸지 않았다.** C2를 정하지 않는다.
- **공식 정확도:** BLOCKED. 실제 연구 참여자 모집은 보류한다.
- **계기:** 연구자가 배포된 Workbench의 사전 학습을 직접 풀며 제기한 네 질문이다.
  1. `<Badge text="new" />`에서 데이터가 실제로 전달되는데 왜 Dataflow가 아닌가?
  2. `new Notebook("Daily")`는 생성과 인자 전달이 함께 일어나는데 왜 연습 문제는 Constructs 하나만 고르게 하는가?
  3. 생성자는 실제로 실행되는 코드인데 왜 독립 노드가 아닌가?
  4. C1의 관계 정의는 언어의 객관적 의미인가, 시각화를 위한 설계 선택인가?
- **선행 문서:** 데코레이터·owner 용어·spread 규칙은 [P14-D semantic-contract-audit](../p14d-semantic-contract/semantic-contract-audit.md)(SC-1–SC-9)와 [decorates-design](../p14d-semantic-contract/decorates-design.md)이 이미 다뤘다. 이 문서는 그 결과를 다시 쓰지 않고 참조한다.
- **연구자 전용 부록:** 사전 학습·연습 문제의 문항별 결함(연습 정답 포함)은 공개 저장소에 두지 않는다. 저장소 밖 `p14e-data/c1-audit/APPENDIX_TUTORIAL_AUDIT.md`에 있다.

## 0. 요약

| # | 결론 | 분류 |
|---|---|---|
| 1 | 네 질문 모두 타당하다. 지적된 지점은 **언어 의미가 아니라 C1의 표현 선택**이다. 그러나 학습 자료는 이 선택을 언어 사실처럼 설명했다 | 학습 자료의 확인된 결함 |
| 2 | **JSX에 대한 C1의 처리는 내부적으로 일관되지 않다.** 컴포넌트 사용은 "호출"(`calls`)로 보면서, 같은 지점의 속성은 "호출식 인자가 아니다"라며 `dataflow`에서 뺀다. 공식 문서상 컴포넌트 함수는 props 객체를 첫 인자로 받고, 컴포넌트를 부르는 주체는 React다 | 설계 선택(비일관) — 사람 검토 필요 |
| 3 | C1의 `dataflow`는 일반적인 의미의 data flow(정의-사용, 데이터 의존)가 아니라 **인자→파라미터 바인딩**만이다. 이름이 실제 범위보다 넓게 읽힌다 | 설계 선택 + 용어 결함 |
| 4 | "생성자는 노드가 아니다"는 언어 의미가 아니다. ECMAScript에서 `new`는 인자를 평가해 `Construct(ctor, argList)`를 부르고, 그 안에서 필드 초기화와 생성자 본문이 실행된다. C1은 이를 클래스 노드 하나로 접었다 | 설계 선택 — 정보 손실 있음 |
| 5 | **Cogic 구현이 C1과 다른 곳이 여러 개 확인됐다**(§4, probe로 확인). 정의의 문제가 아니라 구현의 미지원·오류이며, 현재 정확도 측정에는 FN/FP로 이미 반영되는 종류다 | 확인된 결함(제품) |
| 6 | 관계 종류를 바꾸면 GT v1의 관계가 직접 바뀐다(§10). 무엇을 바꾸든 "GT 정정"이 아니라 **계약 버전 변경(C2·GT v2)**이다. v1 측정은 C1 기준으로만 보고한다 | 영향 평가 |

## 1. 범위, 방법, 판정 표기

- **조사 대상:** C1([contract/SEMANTIC_CONTRACT_C1.md](contract/SEMANTIC_CONTRACT_C1.md)), 원 관계 정의(사람용 패킷의 `RELATION_DEFINITIONS.md`, `CORPUS_B_ENVIRONMENT.md`), Cogic `src/analyzer/analyze.ts`(`buildActiveFileGraph`, 1262–2730행), Corpus A GT v1(44개 사례, 관계 659개), Workbench T1-draft 학습 자료.
- **구현 확인 방법:** 이 브랜치의 analyzer를 저장소 밖 임시 폴더로 컴파일해(저장소의 `out/`은 건드리지 않음) 합성 probe 파일 9개에 실행했다. 스크립트와 원 출력은 `p14e-data/c1-audit/probes/`에 있다.
- **문헌 확인 방법:** DOI를 Crossref로 대조해 제목·저자·연도를 확인했다. 본문 문장은 공식 문서·명세와 열람 가능한 원문에서만 인용했다. 본문을 못 읽은 문헌은 "메타데이터만 확인"으로 표시하고 내용 근거로 쓰지 않는다.
- **표기:**
  - 근거 수준: **VERIFIED**(원문·실행으로 확인) / **INFERRED**(코드·문서를 읽고 추론, 실행 미확인) / **UNVERIFIED**(확인 못 함).
  - 발견 분류: **결함**(정의·구현·자료가 스스로 정한 기준과 어긋남) / **설계 선택**(정의가 의도적으로 고른 추상화, 다른 선택도 정당함) / **미결**(정의가 정하지 않음).

## 2. 근거 문헌과 명세

### 2.1 원문을 읽고 인용한 근거 (VERIFIED)

| ID | 출처 | 근거가 되는 내용(원문 인용) |
|---|---|---|
| S-ECMA-1 | ECMA-262, EvaluateNew(13.3 Left-Hand-Side Expressions). https://tc39.es/ecma262/multipage/ecmascript-language-expressions.html | "Let argList be ? ArgumentListEvaluation of argumentsNode." … "Return ? Construct(ctor, argList)." |
| S-ECMA-2 | ECMA-262, ECMAScript function object의 [[Construct]] ( argList, newTarget ). https://tc39.es/ecma262/multipage/ordinary-and-exotic-objects-behaviours.html | base 클래스: "Let initializeResult be Completion(InitializeInstanceElements(thisArg, func))." 다음에 "Let result be Completion(OrdinaryCallEvaluateBody(func, argList))." → 필드 초기화 후 생성자 본문이 인자 목록과 함께 실행된다 |
| S-ECMA-3 | ECMA-262, 13.3.7.1 Runtime Semantics: Evaluation — `SuperCall : super Arguments`. 같은 URL(expressions) | "Let result be ? Construct(superCtor, argList, newTarget)." … "Perform ? InitializeInstanceElements(result, funcObj)." → 파생 클래스 필드는 `super(...)`가 돌아온 뒤 초기화된다 |
| S-REACT-1 | React, Passing Props to a Component. https://react.dev/learn/passing-props-to-a-component | "props _are_ the only argument to your component! React component functions accept a single argument, a `props` object" |
| S-REACT-2 | React, Rules of React — React calls Components and Hooks. https://react.dev/reference/rules/react-calls-components-and-hooks | "Components should only be used in JSX. Don't call them as regular functions. React should call it." / "React must decide when your component function is called during rendering." |
| S-REACT-3 | React, Render and Commit. https://react.dev/learn/render-and-commit | "\"Rendering\" is React calling your components." |
| S-REACT-4 | React blog, Introducing the New JSX Transform (2020-09-22). https://legacy.reactjs.org/blog/2020/09/22/introducing-the-new-jsx-transform.html | 이전: `React.createElement('h1', null, 'Hello world')`. 새 변환: `_jsx('h1', { children: 'Hello world' })` (`import {jsx as _jsx} from 'react/jsx-runtime'`) |
| S-REACT-5 | React, Fragment. https://react.dev/reference/react/Fragment | "The empty JSX tag `<></>` is shorthand for `<Fragment></Fragment>` in most cases." |
| S-TS-1 | TypeScript Handbook, JSX. https://www.typescriptlang.org/docs/handbook/jsx.html | "the component is defined as a JavaScript function where its first argument is a `props` object." / "The element attribute type is used to type check the attributes in the JSX." |
| S-TS-2 | TypeScript Handbook, Decorators. https://www.typescriptlang.org/docs/handbook/decorators.html | "you must enable the `experimentalDecorators` compiler option" / "The expressions for each decorator are evaluated top-to-bottom." / "The results are then called as functions from bottom-to-top." |
| S-TS-3 | TypeScript Handbook, Classes. https://www.typescriptlang.org/docs/handbook/2/classes.html | "you'll need to call `super();` in your constructor body before using any `this.` members" |
| S-VUE-1 | Vue, Reactivity Fundamentals. https://vuejs.org/guide/essentials/reactivity-fundamentals.html | "The `.value` property gives Vue the opportunity to detect when a ref has been accessed or mutated." |
| S-CPG-1 | Joern Code Property Graph 명세. https://cpg.joern.io/ | CALL: "This edge connects call sites, i.e., nodes with the type `CALL`, to the method node" / ARGUMENT: "Argument edges connect call sites (node type `CALL`) to their arguments (node type `EXPRESSION`)" / RECEIVER: "`RECEIVER` edges connect call sites to their receiver arguments." 그 밖에 REACHING_DEF, PARAMETER_LINK, CDG 등 edge 종류가 별도로 있다 |
| P-CPG | Yamaguchi, Golde, Arp, Rieck. *Modeling and Discovering Vulnerabilities with Code Property Graphs.* IEEE S&P 2014. doi:10.1109/SP.2014.44 (원문 PDF 열람) | "a code property graph that merges concepts of classic program analysis, namely abstract syntax trees, control flow graphs and program dependence graphs, into a joint data structure" / PDG: "data dependency edges reflecting the influence of one variable on another and control dependency edges corresponding to the influence of predicates on the values of variables" |
| P-IFDS | Reps, Horwitz, Sagiv. *Precise interprocedural dataflow analysis via graph reachability.* POPL 1995. doi:10.1145/199448.199462 (초록 열람) | 대표 dataflow 문제로 "reaching definitions, available expressions, and live variables"를 든다 → data flow 분석은 프로그램 지점 사이의 사실 전파이며, 인자 전달에 한정되지 않는다 |
| P-NODE | Nielsen, Torp, Møller. *Modular call graph construction for security scanning of Node.js applications.* ISSTA 2021. doi:10.1145/3460319.3464836 (초록 열람) | "Because of the dynamic features of JavaScript, it is difficult to obtain detailed information about the module dependencies" / call graph는 "connectivity between functions in the modules"를 잡는 것이 목적이다 |

### 2.2 메타데이터만 확인한 문헌 (내용 근거로 쓰지 않음)

Crossref에서 제목·저자·연도·DOI가 일치함을 확인했다. 본문은 열람하지 못했다(ACM·IEEE 자동 다운로드 차단). 아래 "관련 분야"는 제목에서 드러나는 범위이며, 특정 주장을 이 문헌에 귀속하지 않는다. 인용하려면 원문을 먼저 확인해야 한다.

| 분야 | 문헌 |
|---|---|
| Call Graph | Ryder, *Constructing the Call Graph of a Program*, IEEE TSE 1979, doi:10.1109/TSE.1979.234183 · Grove, DeFouw, Dean, Chambers, *Call graph construction in object-oriented languages*, OOPSLA 1997, doi:10.1145/263698.264352 · Bacon, Sweeney, *Fast static analysis of C++ virtual function calls*, OOPSLA 1996, doi:10.1145/236337.236371 · Dean, Grove, Chambers, *Optimization of Object-Oriented Programs Using Static Class Hierarchy Analysis*, ECOOP (LNCS), doi:10.1007/3-540-49538-X_5(Crossref에 연도 없음) · Murphy, Notkin, Griswold, Lan, *An empirical study of static call graph extractors*, TOSEM 1998, doi:10.1145/279310.279314 |
| Control Flow / Data Flow | Allen, *Control flow analysis*, SIGPLAN Notices 1970, doi:10.1145/390013.808479 · Kildall, *A unified approach to global program optimization*, POPL 1973, doi:10.1145/512927.512945 · Nielson, Nielson, Hankin, *Principles of Program Analysis*, Springer 1999, doi:10.1007/978-3-662-03811-6 |
| Program Dependence Graph / Slicing | Ferrante, Ottenstein, Warren, *The program dependence graph and its use in optimization*, TOPLAS 1987, doi:10.1145/24039.24041 · Ottenstein, Ottenstein, *The program dependence graph in a software development environment*, SDE 1984, doi:10.1145/800020.808263 · Horwitz, Reps, Binkley, *Interprocedural slicing using dependence graphs*, TOPLAS 1990, doi:10.1145/77606.77608 · Weiser, *Program Slicing*, IEEE TSE 1984, doi:10.1109/TSE.1984.5010248 |
| Points-to | Steensgaard, *Points-to analysis in almost linear time*, POPL 1996, doi:10.1145/237721.237727 · Sridharan, Dolby, Chandra, Schäfer, Tip, *Correlation Tracking for Points-To Analysis of JavaScript*, ECOOP 2012, doi:10.1007/978-3-642-31057-7_20 |
| JavaScript 정적 분석 | Jensen, Møller, Thiemann, *Type Analysis for JavaScript*, SAS 2009, doi:10.1007/978-3-642-03237-0_17 · Feldthaus, Schäfer, Sridharan, Dolby, Tip, *Efficient construction of approximate call graphs for JavaScript IDE services*, ICSE 2013, doi:10.1109/ICSE.2013.6606621 · Antal, Hegedűs, Tóth, Ferenc, Gyimóthy, *Static JavaScript Call Graphs: A Comparative Study*, SCAM 2018, doi:10.1109/SCAM.2018.00028 |
| Program Comprehension | Storey, *Theories, tools and research methods in program comprehension: past, present and future*, Software Quality Journal 2006, doi:10.1007/s11219-006-9216-4 · von Mayrhauser, Vans, *Program comprehension during software maintenance and evolution*, IEEE Computer 1995, doi:10.1109/2.402076 · LaToza, Myers, *Developers ask reachability questions*, ICSE 2010, doi:10.1145/1806799.1806829 · Sillito, Murphy, De Volder, *Asking and Answering Questions during a Programming Change Task*, IEEE TSE 2008, doi:10.1109/TSE.2008.26 |

- **찾지 못한 것:** Andersen(1994) 학위논문과 Sharir–Pnueli(1981)는 DOI·원문으로 확인하지 못해 목록에서 뺐다.
- **명칭이 같아도 의미는 다르다:** 아래 §3에서 C1의 `calls`·`dataflow`·`references`를 위 분야의 같은 이름 개념과 비교할 때는 §2.1 원문으로 확인한 정의(ECMA-262, CPG 명세, P-CPG의 PDG 정의, P-IFDS의 dataflow 문제)만 쓴다.

## 3. 관계별 분석표

각 관계의 열 항목은 과업 §2의 1–10이다. 구현 열의 근거는 §4의 D-번호다.

### 3.1 `calls`

| 항목 | 내용 |
|---|---|
| 1. C1 정의 | owner가 노드인 함수·메서드를 호출. JSX 컴포넌트 `<Comp />`, 데코레이터 팩토리 호출, `import()`(대상 module), 대상이 하나로 정해지는 간접 호출(`.call/.apply/.bind`, 별칭 변수)을 포함. 상태 setter·dispatch는 제외(updates) |
| 2. 구현 | TypeScript checker의 resolved signature로 대상 선언을 찾는다. JSX는 태그 이름을 해석해 `calls`(label `jsx`) |
| 3. 지원 | 지역·import·barrel·메서드(정적 타입 기준)·optional call·`super.m()`·별칭 변수·제네릭·오버로드 구현, framework owner의 handler 호출 |
| 4. 미지원(정의상 관계인데 구현이 안 만듦) | TS lib 대상 호출(D-7), 메서드·메서드 파라미터 데코레이터 팩토리 호출(D-6, P14-D SC-1), `fn.call/apply/bind`(D-9, INFERRED) |
| 5. 언어 의미 | 호출식은 함수 값을 평가하고 인자 목록을 만들어 그 함수를 실행한다(ECMA EvaluateCall). **JSX는 호출식이 아니다**: `<Comp p={x} />`는 `_jsx(Comp, { p: x })`로 바뀌어 **요소 객체를 만들 뿐**이고(S-REACT-4), `Comp`를 부르는 주체는 렌더링 중의 React다(S-REACT-2, S-REACT-3) |
| 6. 기존 연구의 정의 | call graph edge는 호출 지점에서 호출되는 함수로 간다(S-CPG-1 CALL: "connects call sites … to the method node"). 간접·고차 호출은 points-to·근사 분석으로 후보를 정한다(§2.2 JS 문헌 — 제목 수준) |
| 7. Cogic 고유 선택 | (a) JSX 컴포넌트 사용을 `calls`로 본다. (b) 호출 지점이 여럿이어도 (owner, 대상) 쌍 1개. (c) 정적 가능성(may) 관계. (d) 노드가 아닌 대상(지역 변수 함수 등)은 관계가 아님 |
| 8. 충돌·모호 | JSX를 `calls`로 보면서 그 속성은 인자가 아니라고 보는 비일관(§5.1). 일반 데코레이터 `@dec`(OPEN-5), 런타임 헬퍼가 부르는 함수(OPEN-2) |
| 9. 그래프 정보 손실 | 호출 횟수·순서·조건, 호출 지점 수(evidence에만 남음). JSX의 "React가 나중에, 0번 또는 여러 번 부른다"는 지연·간접성 |
| 10. 이해 관점 | 장점: "이 컴포넌트가 저 컴포넌트를 화면에 쓴다"를 함수 호출과 같은 화살표로 단순하게 보여 준다. 단점: 실제로 함수를 직접 부른다는 오해를 만든다(React는 직접 호출을 금지한다, S-REACT-2) |

### 3.2 `constructs`

| 항목 | 내용 |
|---|---|
| 1. C1 정의 | `new C(...)` → `constructs(owner, C)`. 대상은 **클래스 선언**(생성자 줄 아님). 인자마다 `dataflow`(대상은 클래스). 같은 지점의 `calls`는 적지 않음. 생성자 본문·인스턴스 필드 초기화식의 owner는 클래스. `super(...)`는 OPEN-2 |
| 2. 구현 | `new`의 대상 클래스를 찾고, checker가 고른 생성자 시그니처로 인자→파라미터 `dataflow`를 만든다. 상속 생성자·오버로드 생성자 처리 |
| 3. 지원 | 지역·import 클래스, 명시·암묵·상속 생성자, 생성자 본문과 인스턴스 필드 초기화식의 owner = 클래스(probe P3 VERIFIED) |
| 4. 미지원·불일치 | 같은 파일 `super(...)`는 관계 없음, 다른 파일이면 외부 생성자 선언으로 `calls`가 생길 수 있음(D-8, INFERRED). lib 클래스 `new`(GT `CONS-LIB` 1개)는 구현이 버림(D-7) |
| 5. 언어 의미 | `new`는 인자를 평가하고 `Construct(ctor, argList)`를 부른다(S-ECMA-1). base 클래스에서는 인스턴스 필드 초기화 후 **생성자 본문이 그 인자로 실행된다**(S-ECMA-2). 파생 클래스에서는 `super(...)`가 상위 생성자를 실행한 뒤 필드를 초기화한다(S-ECMA-3). 즉 생성은 "할당 + 필드 초기화 + 생성자 실행 + (인자→생성자 파라미터 바인딩)"이다 |
| 6. 기존 연구의 정의 | CPG 명세는 CALL edge를 call site → method node로 정의한다(S-CPG-1). 생성식을 어떤 method node(생성자)로 연결하는지는 이번에 확인하지 못했다(UNVERIFIED) |
| 7. Cogic 고유 선택 | 생성자를 노드로 두지 않고 클래스로 접는다. 생성식의 인자 `dataflow` 대상도 클래스다(`paramName`은 생성자 파라미터 이름) |
| 8. 충돌·모호 | 클래스 노드가 "타입·선언 단위"와 "생성 시 실행되는 코드" 두 역할을 겸한다. 정적 필드 초기화식 owner(OPEN-3, 구현은 바깥 owner) |
| 9. 그래프 정보 손실 | 생성자 본문 관계와 필드 초기화 관계를 구분할 수 없다. 실행 순서(필드 → 본문, 파생은 super 뒤 필드) 상실. `dataflow`의 도착점이 "클래스"라 어느 코드가 값을 받는지 그래프만으로는 안 보인다 |
| 10. 이해 관점 | 장점: 노드 수가 줄고 "이 함수가 이 클래스를 만든다"가 한 화살표다. 단점: 연구자의 질문 3처럼 "생성자는 실행되는 코드"라는 직관과 어긋난다. 생성자 안의 의존성 주입·부수효과를 볼 때 클래스 전체로 흐려진다 |

### 3.3 `references`

| 항목 | 내용 |
|---|---|
| 1. C1 정의 | 노드(또는 상태 source)를 가리키는 식별자가 호출·생성·JSX 태그 대상이 **아닌** 위치에 나오면 references. 타입 위치, `extends/implements`, `typeof`, 값 사용(전달·반환·대입·원소), 멤버 접근 수신 객체(`Cls.create()`의 `Cls`), 호출 없는 메서드 접근, enum 멤버, shorthand, 상태 읽기·쓰기 대상. 다른 파일·lib 대상 포함. import/export 지정자, 노드가 아닌 것은 제외 |
| 2. 구현 | owner 선언 범위 안의 식별자를 훑어 **같은 파일** 노드로 해석되면 references(`analyze.ts` 2208–2278) |
| 3. 지원 | 같은 파일 대상의 타입·값·heritage·shorthand·상태 참조 |
| 4. 미지원·불일치 | 다른 파일 대상(D-1, GT `REF-CROSS-FILE` 10개), lib 타입(D-7, `REF-LIB` 3개), 이름 없는 콜백 **안의** 참조(D-2), 모듈 최상위 참조(D-3, `REF-TOPLEVEL` 3개), JSX 태그 이름에도 references를 추가로 만듦(D-4) |
| 5. 언어 의미 | 식별자는 스코프 규칙으로 선언에 묶인다. 타입 위치 이름은 컴파일 시에만 존재하고(JS 출력에서 지워짐), 값 위치 이름은 실행 중 값을 읽는다. 둘은 실행 의미가 전혀 다르다(INFERRED: TS 타입 소거는 일반 지식, 이번에 원문 미인용) |
| 6. 기존 연구의 정의 | PDG의 data dependence는 "한 변수가 다른 변수에 주는 영향"이다(P-CPG). C1 references는 데이터 의존이 아니라 **이름 사용(name use)** 관계에 가깝다. 타입 의존과 값 사용을 한 종류로 묶은 정의는 이번 조사 범위에서 확인하지 못했다 |
| 7. Cogic 고유 선택 | (a) 타입 사용과 값 사용을 한 종류로 묶음. (b) 함수를 값으로 넘기는 것도 references(호출 가능성은 표현하지 않음). (c) `Cls.create()`는 `references Cls` + `calls create` 두 관계. (d) import/export 지정자 제외 |
| 8. 충돌·모호 | (c)는 `create`가 이미 `Cls`의 멤버라 정보가 겹친다(P14-E Q3, `relNos` 연결 문제와 같은 뿌리). 상태 쓰기(`count.value = 1`)는 references와 updates가 함께 생긴다 |
| 9. 그래프 정보 손실 | 같은 화살표가 "타입만 씀"인지 "값을 읽음"인지 "함수를 넘김(나중에 호출될 수 있음)"인지 구분 안 됨. 모듈 의존(import)도 없음 |
| 10. 이해 관점 | 장점: "이 선언이 저 선언에 기대고 있다"는 넓은 의존을 한눈에. 단점: 가장 흔한 edge(GT 163개)인데 의미가 섞여 있어 그래프가 빽빽해지고 해석이 어렵다 |

### 3.4 `dataflow`

| 항목 | 내용 |
|---|---|
| 1. C1 정의 | 호출식·생성식의 **인자 → 대상 파라미터**(argIndex, paramName). 데코레이터 팩토리 인자 포함. 제외: 넘기지 않은 선택·기본값 파라미터, 인자 없는 호출, **JSX 속성**, 상태 setter·dispatch 인자. rest·spread 규칙(C1-5) |
| 2. 구현 | 선택된 시그니처의 파라미터에 인자를 위치로 맞춘다. rest 하나, 고정 튜플 spread는 원소별(probe P5 VERIFIED). JSX 속성은 만들지 않음 |
| 3. 지원 | 위치 인자, rest, 튜플 spread, 생성자 인자, 데코레이터 팩토리 인자(클래스·생성자 파라미터 데코레이터만, D-6) |
| 4. 미지원 | 길이 모르는 배열의 일반 파라미터 spread(OPEN-6, 구현은 중단). lib 대상 인자(D-7) |
| 5. 언어 의미 | 함수 호출 시 인자 값이 파라미터에 바인딩된다. 그 밖에도 값은 **반환·대입·구조분해·spread·속성 쓰기·클로저 캡처**로 흐른다. JSX 속성 값은 props 객체에 담겨 컴포넌트의 첫 인자로 전달된다(S-TS-1, S-REACT-1, S-REACT-4) |
| 6. 기존 연구의 정의 | data flow 분석은 reaching definitions·live variables 같은 프로그램 지점 간 사실 전파다(P-IFDS). PDG의 data dependence는 변수 간 영향이다(P-CPG). C1 `dataflow`는 이보다 훨씬 좁고, CPG의 ARGUMENT edge(호출 지점 → 인자, S-CPG-1)와 파라미터 연결에 해당하는 **인자 전달**만 표현한다 |
| 7. Cogic 고유 선택 | 프로시저 간 인자 바인딩만 "dataflow"라 부른다. 대상은 함수 노드(생성식이면 클래스) 단위이고 파라미터는 label·argIndex로만 구분 |
| 8. 충돌·모호 | **이름과 범위의 불일치**: 반환값·대입은 dataflow가 아니다. **JSX 비일관**: JSX를 calls로 보면서 그 속성은 인자가 아니라고 한다. **setter 인자**: `setX(v)`의 v는 상태로 흘러가지만 dataflow가 아니다(updates만) |
| 9. 그래프 정보 손실 | 반환값이 어디로 가는지, 상태에 어떤 값이 들어가는지, props로 어떤 값이 내려가는지 |
| 10. 이해 관점 | 장점: 인자 위치가 정확해 채점 키(`src, tgt, argIndex`)로 객관적이다. 단점: "데이터 흐름"을 기대한 사람(연구자 질문 1)은 빠진 흐름을 오류로 본다. 한국어 병기 "인자 전달"이 실제 범위에 맞다 |

### 3.5 `updates`

| 항목 | 내용 |
|---|---|
| 1. C1 정의 | framework 상태 source의 값을 바꾸는 것만. React setter·dispatch 호출, Vue `ref.value`·`reactive` 속성 쓰기. 일반 변수·객체 속성 변경, `useRef().current`, 복사본 수정은 제외 |
| 2. 구현 | setter·dispatch 호출, 그리고 대입·증감식의 **왼쪽 식 뿌리 식별자가 어떤 지역 노드로 해석되면** updates(`analyze.ts` 2509–2531, 2674–2722) |
| 3. 지원 | React useState·useReducer setter/dispatch, Vue ref·reactive 쓰기 |
| 4. 불일치 | 상태가 아닌 노드의 속성 쓰기(예: 클래스 정적 필드 `Counter.count = …`)도 updates가 됨(D-5, VERIFIED) — C1상 FP |
| 5. 언어 의미 | 대입은 바인딩·속성 값을 바꾼다. "상태"는 언어 개념이 아니라 framework 개념이다. Vue는 `.value` 접근으로 변경을 감지한다(S-VUE-1). React setter의 의미(다음 렌더의 상태 예약)는 이번에 원문으로 확인하지 않았다(UNVERIFIED) |
| 6. 기존 연구의 정의 | 일반 정적 분석에는 "framework 상태 갱신"이라는 표준 관계가 없다. 가장 가까운 것은 정의(definition)·쓰기 효과다(INFERRED) |
| 7. Cogic 고유 선택 | 갱신을 framework 상태에만 한정한다(렌더에 영향을 주는 변경만 보이기) |
| 8. 충돌·모호 | 이름이 일반 변경 전체를 뜻하는 것처럼 읽힌다. setter를 감싼 사용자 함수(P14-D SC-9 GAP) |
| 9. 그래프 정보 손실 | 일반 변수·객체 변경, 상태에 들어가는 값(dataflow 제외) |
| 10. 이해 관점 | 장점: UI에 영향을 주는 변경만 골라 보여 준다. 단점: "어디서 이 값이 바뀌나"라는 일반 질문에는 답하지 못한다 |

### 3.6 `owner` (두 가지 뜻)

| 항목 | 내용 |
|---|---|
| 1. C1 정의 | (A) **관계의 출발점 규칙**(C1-3): 감싸는 가장 가까운 노드. 이름 없는 화살표·함수 표현식은 투명. 모듈 최상위는 `<file>`. 생성자 본문·인스턴스 필드 초기화식은 클래스. 데코레이터는 평가 문맥(C1-4). framework 콜백은 framework 노드(C1-7). (B) **`owner` 관계 종류**: framework 노드가 존재한다는 기록(대상 없음) |
| 2. 구현 | `walk`가 owner를 바꾸며 순회(함수·메서드·이름 있는 화살표, 생성자→클래스, 인스턴스 필드→클래스, 정적 필드→바깥). framework 노드는 그래프의 노드 종류(`function` 이름 `App.useEffect#1` 등)이며 edge가 아니다 |
| 3. 지원 | 위 규칙 전부. 이름 없는 콜백 안의 **호출**은 감싸는 owner로(probe P1 VERIFIED) |
| 4. 불일치 | 이름 없는 콜백 안의 **참조**는 아무 owner에도 붙지 않음(D-2). 데코레이터 인자 안 참조의 owner(D-10, INFERRED) |
| 5. 언어 의미 | 이름 없는 화살표도 독립된 함수 객체이고, 그 본문은 그 함수가 **호출될 때** 실행된다. 호출 시점은 `map`처럼 즉시일 수도, 이벤트·Promise처럼 나중일 수도, 0번일 수도 있다. 생성자 본문은 `[[Construct]]` 안에서 실행된다(S-ECMA-2). 레거시 데코레이터 식은 클래스 정의 시 위→아래로 평가된다(S-TS-2) |
| 6. 기존 연구의 정의 | call graph의 노드는 보통 함수(메서드) 단위이며, 익명 함수도 함수다(INFERRED, §2.2 문헌 본문 미확인). "가장 가까운 이름 있는 노드로 귀속"은 표준 정의로 확인하지 못했다 |
| 7. Cogic 고유 선택 | 익명 콜백 투명성(노드 수 감소), 생성자 접기, framework 콜백만 예외로 노드화 |
| 8. 충돌·모호 | **용어 충돌**: 출발점 규칙(owner)과 관계 종류(owner)가 같은 이름(P14-D SC-8). **framework 비대칭**: React가 실행하는 hook 콜백은 framework 노드로 따로 두면서, React가 실행하는 컴포넌트(JSX)는 바깥 owner가 직접 `calls`하는 것으로 둔다(§5.1) |
| 9. 그래프 정보 손실 | 콜백 안의 호출이 "누가, 언제" 실행하는지. 익명 이벤트 핸들러 안의 호출이 컴포넌트 렌더 중 호출과 구분되지 않음 |
| 10. 이해 관점 | 장점: 익명 함수가 많은 JS 코드에서 그래프를 크게 줄인다. 단점: "렌더할 때 부른다"와 "클릭할 때 부른다"가 같은 화살표가 된다 |

## 4. 실제 Cogic 구현과 C1의 차이 (제품 결함 후보, 수정하지 않음)

probe 원 출력: `p14e-data/c1-audit/probes/probe-output.txt`, `probe2-output.txt`. 기준 커밋: 이 브랜치의 `src/analyzer/analyze.ts`.

| ID | 차이 | 근거 | 수준 | GT v1 관련 패턴(Corpus A) |
|---|---|---|---|---|
| D-1 | references는 **같은 파일 대상만** 만든다. 다른 파일 선언 참조가 없다 | `analyze.ts` 2257행 `loc.fileName !== sf.fileName` → 건너뜀 | VERIFIED(코드) | `REF-CROSS-FILE` 10 |
| D-2 | 이름 없는 콜백 **안의 참조**가 사라진다(호출은 감싸는 owner로 감) | probe Q1: 콜백 안 `as OnlyInCallback`에 references 없음. 원인: 참조 수집이 화살표 함수를 경계로 멈춤(2005–2014행) | VERIFIED | `REF-IN-ANON-CALLBACK` 1 + 콜백 안 참조 일반 |
| D-3 | 모듈 최상위(`<file>`) owner의 references가 없다 | probe P1: `const top = helper`에 references 없음. file 노드가 참조 수집 대상 목록에 없음 | VERIFIED | `REF-TOPLEVEL` 3 |
| D-4 | JSX 컴포넌트 태그에 `calls`와 함께 `references`도 만든다. C1은 "JSX 태그의 대상 식별자"를 references에서 제외한다 | probe P4, Q2: `references Header -> Badge`, `references App -> Child` | VERIFIED | JSX 지점마다 FP 후보 |
| D-5 | 상태가 아닌 노드의 속성 쓰기를 `updates`로 만든다 | probe P6: `Counter.count = …`, `Counter.count++` → `updates bump -> Counter` | VERIFIED | 해당 GT 없음(FP 후보) |
| D-6 | 메서드 데코레이터·메서드 파라미터 데코레이터의 팩토리 호출이 없다(클래스·생성자 파라미터 데코레이터는 있음) | probe P2, Q3. P14-D SC-1과 같은 결과 | VERIFIED | `CALL-DECORATOR-METHOD` 8, `DF-DECORATOR-METHOD` 7 |
| D-7 | TS lib 대상 calls·references·dataflow·constructs를 버린다. C1은 lib 대상도 관계로 본다 | `isTypeScriptLibFile` → null(2410, 2463, 2488행 등) | VERIFIED(코드) | `CALL-LIB` 6, `DF-LIB` 7, `REF-LIB` 3, `CONS-LIB` 1 |
| D-8 | `super(...)`: 같은 파일 상위 클래스면 관계 없음, 다른 파일이면 외부 생성자 선언으로 `calls`가 생길 수 있음 | probe P3(같은 파일: 관계 없음 VERIFIED). 다른 파일 경우는 코드 경로 추론 | 부분 VERIFIED / INFERRED | C1 OPEN-2 |
| D-9 | `fn.call/apply/bind(...)`는 lib의 `Function.prototype.call`로 해석되어 버려질 가능성 | 코드 경로 추론(probe에서 별칭 호출과 구분 못 함) | INFERRED | `CALL-FN-CALL-APPLY-BIND` 1 |
| D-10 | 데코레이터 인자 안 참조(`@Inject(Dep)`의 `Dep`)의 owner가 C1-4(바깥 owner)가 아니라 클래스일 가능성 | 참조 수집이 클래스 선언 전체(데코레이터 포함)를 훑음. probe에서는 같은 쌍의 타입 참조와 합쳐져 구분 못 함 | INFERRED | P14-D SC-1 참조 |

- **해석:** 이 차이들은 정의가 틀렸다는 증거가 아니다. 구현이 정의를 다 따르지 못한 것이고, 정확도 평가가 측정하려는 대상이다.
- **단, D-4와 D-5는 정의에 없는 관계를 만드는 FP다.** 정의를 바꾸는 논의(§6)와 섞지 않는다.

## 5. 핵심 논쟁 사례

열: **현재(C1)** / **언어 의미** / **대안** / **보존·손실** / **구현 난이도**(현 analyzer 기준, INFERRED).

### 5.1 JSX (Calls·Dataflow·Owner가 얽힌 지점)

`<Badge text="new" />` (Header 안)

| | 현재(C1) | 대안 A: dataflow 확장 | 대안 B: `renders` 신설 | 대안 C: framework 매개 |
|---|---|---|---|---|
| 관계 | `calls Header→Badge` | `calls Header→Badge` + `dataflow Header→Badge argIndex 0 paramName props`(label에 속성 이름 `text`) | `renders Header→Badge`(label: 속성 이름 목록) | `<render-owner>`(React)가 Badge를 `calls`, Header는 요소만 만듦(`references`) |
| 언어 의미와의 거리 | JSX를 직접 호출로 표현. React는 직접 호출을 금지(S-REACT-2) | props가 첫 인자라는 점(S-TS-1, S-REACT-1)과 맞음. 여전히 "Header가 Badge를 부른다"는 표현 | "요소를 만들고 React가 렌더한다"를 별도 종류로. 호출과 구분 | 실행 주체(React)까지 표현. 가장 의미에 가까움 |
| 보존 | 사용 관계 | 어떤 값이 어느 컴포넌트로 내려가는지 | 호출과 렌더의 구분 | 지연·간접 실행 |
| 손실 | props 흐름, 지연 실행 | 지연 실행(Header가 부르는 것처럼 보임) | 기존 calls 질의와의 호환 | 그래프가 커지고 "Header가 Badge를 쓴다"가 한 단계 멀어짐 |
| 복잡도 | 낮음 | JSX 지점마다 dataflow 1개(+속성별이면 속성 수) | 종류 1개 추가 | 컴포넌트마다 synthetic 노드 |
| 구현 | 현재 | 중(속성→props 매핑) | 중 | 상 |

- **분류:** 설계 선택. 다만 C1-2·C1-5의 이유 "호출식 인자가 아니다"는 **같은 지점을 calls로 본 것과 맞지 않는다**(비일관). 사람 검토 필요.
- **Fragment(`<>`)와의 관계:** Fragment는 React 컴포넌트(`Fragment`)의 줄임이다(S-REACT-5). C1은 intrinsic 태그와 노드 컴포넌트만 정하고 Fragment를 정하지 않았다(P14-E Q1, 2 대 1 불일치와 같은 뿌리).

### 5.2 생성 (`new`, 생성자, `super`)

`new Notebook("Daily")`, `class Notebook { constructor(public title: string) {} }`

| | 현재(C1) | 대안 D: 생성자 노드 | 대안 E: 생성자 노드 + 클래스 유지 |
|---|---|---|---|
| 관계 | `constructs f→Notebook`, `dataflow f→Notebook argIndex 0 title` | `constructs f→Notebook.constructor`, `dataflow f→Notebook.constructor 0` | `constructs f→Notebook` + `calls Notebook→Notebook.constructor`(또는 `initializes`) + `dataflow f→Notebook.constructor 0` |
| 생성자 본문 관계의 owner | Notebook(클래스) | Notebook.constructor | Notebook.constructor, 필드 초기화는 클래스(또는 `<init>` 노드) |
| 언어 의미(S-ECMA-1–3) | 할당·필드 초기화·본문 실행을 하나로 접음 | 본문 실행을 분리. 필드 초기화의 위치는 다시 정해야 함 | 실행 순서까지 표현 가능 |
| 보존 | 노드 수 최소, "무엇을 만드는가" | 값을 받는 코드가 무엇인지 | 둘 다 |
| 손실 | 생성자 본문 vs 필드 초기화 구분, 값을 받는 코드 | "클래스를 만든다"는 직관(대상이 생성자가 됨) | 단순성 |
| 암묵 생성자 | 클래스 | 노드 없음 → 대상 규칙 필요 | 클래스만 |
| `super(...)` | OPEN-2 | `calls Child.constructor→Base.constructor`로 자연스럽게 정해짐 | 같음 |
| 구현 | 현재 | 중(노드 추가, 대상 변경) | 중상 |

- **연구자 질문 2에 대한 답:** C1에서도 `new Notebook("Daily")`는 `constructs`와 `dataflow` 둘 다다. "Constructs 하나만" 고르게 한 것은 **연습 문항의 결함**이다(부록 T-1). C1의 결함이 아니다.
- **연구자 질문 3:** "생성자는 노드가 아니다"는 C1의 설계 선택이다. 언어상 생성자는 생성 때 실행되는 코드다(S-ECMA-2).

### 5.3 References의 세부 사례

| 사례 | 현재(C1) | 언어 의미 | 대안 | 비고 |
|---|---|---|---|---|
| 타입 참조 `item: Product` | references | 컴파일 시에만 존재 | `uses-type` 분리 | 값 사용과 섞임(§3.3) |
| 일반 변수·속성 참조 | 대상이 노드가 아니면 관계 없음 | 값을 읽음 | 변수 노드 도입(그래프 급증) | 설계 선택. 유지 권장 |
| 함수의 값 전달 `apply(helper)` | references | 나중에 호출될 수 있는 함수 값 전달 | `passes-callback` 또는 callee 안의 indeterminate calls와 연결 | 고차 호출의 정보 손실 |
| 정적 메서드 수신 클래스 `Cls.create()` | references Cls + calls create | 수신 객체 평가 후 메서드 호출 | 수신 참조 생략(calls에 흡수) 또는 `receiver` label | P14-E Q3·B18 relNos 문제의 뿌리. CPG는 RECEIVER를 별도 edge로 둔다(S-CPG-1) |
| import/export 지정자 | 관계 아님 | 모듈 의존 | `imports file→module` | 모듈 구조 정보 손실(P-NODE의 모듈 의존 관점) |

### 5.4 Dataflow의 세부 사례

| 사례 | 현재(C1) | 언어 의미 | 대안 |
|---|---|---|---|
| 일반 함수 인자 | dataflow(argIndex) | 인자→파라미터 바인딩 | 유지 |
| 생성자 인자 | dataflow(대상 클래스) | 인자→**생성자** 파라미터 | §5.2 대안 D/E |
| JSX props | 관계 아님 | props 객체가 첫 인자(S-TS-1) | §5.1 대안 A |
| 반환값 | 관계 아님 | 호출자에게 값이 돌아감 | `returns callee→caller`(방향이 반대) |
| 변수 대입·구조분해 | 관계 아님(노드 아님) | 값 복사·바인딩 | 함수 내부 흐름은 범위 밖으로 명시 |
| rest·spread | C1-5 규칙 | 배열 원소→파라미터 | 유지(OPEN-6만 남음) |
| 상태 setter 인자 `setX(v)` | 관계 아님(updates만) | v가 상태로 흘러감 | `updates`에 값 label, 또는 dataflow 허용 |

- **명칭:** 정의 범위가 "인자 전달"이므로 C2 후보로 이름 변경(`passes-arg`, `param-in`) 또는 정의 첫 문장에 범위 명시를 검토한다. 이름만 바꾸면 GT 관계 수는 변하지 않는다.

### 5.5 Updates의 세부 사례

| 사례 | 현재(C1) | 구현 | 대안 |
|---|---|---|---|
| 일반 변수 변경 `x = 1` | 관계 아님 | 관계 아님(노드 아님) | 범위 밖 명시 |
| 객체 속성 변경 `o.p = 1` | 관계 아님 | **뿌리가 노드면 updates(D-5)** | 구현 수정 대상 |
| React 상태 setter | updates | updates | 유지(이름을 `updates-state`로 검토) |
| Vue ref·reactive 쓰기 | updates + 상태 references | 같음 | 유지 |

### 5.6 Owner의 세부 사례

| 사례 | 현재(C1) | 언어 의미 | 대안 | 구현 |
|---|---|---|---|---|
| 파일 최상위 | `<file>` | 모듈 평가 시 실행 | 유지 | 호출 O, 참조 X(D-3) |
| 생성자 | 클래스 | `[[Construct]]` 안 실행 | 생성자 노드(§5.2) | 일치 |
| 인스턴스 필드 초기화 | 클래스 | 생성 시(본문 전 또는 super 뒤) | `<init>` 또는 생성자 노드 | 일치 |
| 정적 필드·static block | OPEN-3 | 클래스 정의 평가 시(INFERRED) | 클래스 또는 바깥 owner로 명시 | 바깥 owner |
| 익명 콜백 | 투명(감싸는 owner) | 별도 함수, 호출 시점은 수신자가 정함 | 익명 노드(`run.<callback@L6>`) | 호출 O, 참조 X(D-2) |
| framework 콜백 | framework 노드 | framework가 실행 | 유지 | 일치 |
| 데코레이터 | 평가 문맥(C1-4) | 클래스 정의 시 평가(S-TS-2) | P14-D 모델 A/B, `decorates`(모델 C) | 메서드 데코레이터 누락(D-6) |

## 6. 관계 표현 대안 정리

| ID | 대안 | 방식 | 보존하는 정보 | 잃는 정보 | 그래프 복잡도 | 이해 관점 예상(가설) | 구현 가능성 |
|---|---|---|---|---|---|---|---|
| ALT-1 | JSX props를 dataflow로 | 기존 종류 확장 | 값이 어느 컴포넌트로 내려가는지 | 없음(추가) | JSX 지점마다 +1 | props 추적 질문에 유리 | 중 |
| ALT-2 | `renders` 신설 | 새 종류 | 호출과 렌더의 구분 | calls 질의 호환 | 종류 +1, edge 수 동일 | 오해 감소, 학습 부담 증가 | 중 |
| ALT-3 | React 렌더 owner 매개 | framework 노드 확장 | 실행 주체 | 직관적 연결 | 노드 증가 | 정밀하지만 복잡 | 상 |
| ALT-4 | 생성자 노드 분리 | 노드 확장 | 실행 코드와 값 수신자 | 단순성, 암묵 생성자 규칙 필요 | 명시 생성자마다 +1 | DI·초기화 추적에 유리 | 중 |
| ALT-5 | 익명 콜백 노드 분리 | 노드 확장 | 콜백 안 호출의 실행 단위 | 그래프 간결성 | 콜백 수만큼 증가(대형 파일에서 큼) | 이벤트·비동기 흐름 이해에 유리, 과밀 위험 | 중(이름 규칙 필요) |
| ALT-6 | `decorates`(P14-D 모델 C) | 새 종류 | 꾸밈 대상 | — | 데코레이터마다 +1 | P14-D decorates-design 참조 | 중 |
| ALT-7 | references 분할(`uses-type` / `uses-value` / `passes-callback`) | 기존 종류 분할 | 사용 성격 | 단순성 | edge 수 동일, 종류 +2 | 해석 쉬움(가설) | 중 |
| ALT-8 | `imports` 신설 | 새 종류 | 모듈 의존 | — | import 수만큼 | 구조 파악 | 하 |
| ALT-9 | `returns` | 새 종류 | 반환값 흐름 | — | 호출마다 +1 가능 | 데이터 추적 | 중 |
| ALT-10 | 용어만 정리(`dataflow`→인자 전달 명시, `owner` 종류→`framework-node`, `updates`→상태 갱신 명시) | 명칭·문장 | — | — | 변화 없음 | 혼동 감소 | 즉시(문서) |

- **"이해 관점 예상"은 모두 가설이다.** 사람 실험 없이 어느 쪽이 더 이해하기 쉽다고 결론 내리지 않는다.

## 7. 사전 학습·연습 문제 감사 (요약)

문항별 상세와 수정 문안 후보는 연구자 전용 부록(저장소 밖)에 있다. 공개 문서에는 연습 정답을 적지 않는다.

| ID | 위치 | 유형 | 분류 |
|---|---|---|---|
| T-1 | 연습 2, 생성식 문항 | 여러 관계가 동시에 생기는 지점에서 관계 "종류" 하나만 고르게 함(인자 전달이 선택지에 없음). 연구자 질문 2 | 확인된 결함(질문·선택지 불일치) |
| T-2 | L5(JSX) 설명 | C1의 표현 선택("속성은 Dataflow가 아니다")을 "호출식 인자가 아니므로"라는 문법 사실처럼 설명. props가 첫 인자라는 언어 의미(S-TS-1)를 알리지 않음. 연구자 질문 1 | 확인된 결함(연구용 규칙과 언어 의미 혼동) |
| T-3 | L2, 개념 "노드가 아닌 것" | "생성자는 노드가 아니다"를 모델 선택이라는 단서 없이 제시. 연구자 질문 3 | 확인된 결함(같은 유형) |
| T-4 | 개념 표 `calls` | "JSX 컴포넌트 포함"을 호출로 설명. React가 컴포넌트를 부른다는 점(S-REACT-2) 미언급 | 결함(같은 유형) |
| T-5 | L1 주의, 연습 2 일반 변수 문항 | "일반 변수는 노드가 아니므로 References가 아니다". C1 기준으로는 맞지만 일반적 의미의 "참조"와 다름을 밝히지 않음 | 설계 선택의 설명 부족 |
| T-6 | 용어집 "Dataflow (인자 전달)" | 병기는 범위에 맞음. 영문 이름이 넓게 읽히는 문제는 남음 | 설계 선택(용어) |
| T-7 | 연습 3(익명 콜백 owner) | 정답 해설이 "투명" 해석을 가르친다. **익명 콜백 노드 분리(후보 4)를 사람 비교 연구로 하면 이 연습이 사전 학습 편향이 된다** | 연구 설계 위험 |
| T-8 | L5와 실제 문제 Q1(Fragment) | L5가 "intrinsic은 관계 없음, 컴포넌트는 Calls"만 가르치고 Fragment를 다루지 않음. 직접 정답을 주지는 않으나 판단 틀을 제한할 수 있음 | 미결(사람 검토) |
| T-9 | 문법 도움말 전체 | 언어 문법 설명에서 사실 오류는 찾지 못했다(Fragment 설명은 S-REACT-5와 일치, 데코레이터 순서는 S-TS-2와 모순 없음) | 해당 없음 |

- **문법 설명 자체의 오류:** 발견하지 못했다. 결함은 모두 **C1의 선택을 언어 사실처럼 쓴 설명**과 **문항 구성**에 있다.
- **수정은 하지 않았다.** 학습 자료(T1) 해시가 바뀌면 승인 대상이 바뀌므로, 연구자가 범위를 정한 뒤 고친다.

## 8. 사람 대상 그래프 비교 연구 후보

현재 Focused Review의 Q1–Q3은 **P14-E에서 실제로 AI 사이에 갈린 항목**이다. Q4는 P14-D의 모델 A/B(GT·C1 대 GPT-6·Gemini 교차 검토)에서 왔다. 아래 후보 1–4는 **AI 불일치가 아니다.** 연구자의 질문과 이 분석에서 나온 대안이며, 그렇게 표기해야 한다.

| 후보 | 출처 | 사람이 판단하기 적합한가 | 비교 그래프가 실제로 다른가 | 객관적 이해 질문을 만들 수 있는가(예) | 위험 |
|---|---|---|---|---|---|
| 1. JSX props 전달 | 연구자 질문 1, 이 분석(ALT-1) | 적합 | 다름(dataflow edge 추가, 속성 label) | "Badge의 `text` 값은 어느 컴포넌트의 어느 식에서 오는가?" — 코드로 채점 가능 | L5(T-2)가 이미 "Dataflow 아님"을 가르쳤다 → 학습 자료 수정 전에는 편향 |
| 2. JSX Calls / Renders | 이 분석(ALT-2) | 적합 | edge 종류·모양만 다름(노드 같음). 차이가 작아 선호 측정이 약할 수 있음 | "Header 함수가 실행되는 순간 Badge 함수도 실행되는가?"(언어상 아니오, S-REACT-2·3) — 오해 측정 | 학습 자료 T-4 편향 |
| 3. 생성자 노드 분리 | 연구자 질문 3, 이 분석(ALT-4) | 적합 | 다름(노드 +1, 대상 변경) | "`title` 인자를 받는 코드는 어디인가?", "필드 초기화와 생성자 본문 중 무엇이 먼저 실행되는가?"(S-ECMA-2) | T-3 편향, 암묵 생성자 규칙 미정 |
| 4. 익명 콜백 노드 분리 | 이 분석(ALT-5), P14-D §2.1 | 적합 | 다름(노드 증가) | "`double`은 `doubleAll`이 실행될 때 직접 호출되는가, 다른 함수가 호출하는가?" | **연습 3(T-7)이 같은 주제를 정답과 함께 가르쳤다.** 같은 참여자에게는 쓸 수 없음 |
| 5. 데코레이터 Owner | P14-D 모델 A/B(기존 Q4) | 이미 Q4로 포함 | 다름 | Q4의 기준 세 개 | 새 연구가 아니라 기존 Q4와 같음. 중복 출제 금지 |

- **권고(INFERRED):** 후보 1·3은 비교 그래프 차이가 분명하고 객관 질문이 있어 우선순위가 높다. 후보 4는 학습 자료와 충돌하므로 별도 참여자군이나 연습 3 교체가 먼저다. 후보 2는 측정 대상이 "선호"보다 "오해 여부"에 가깝다.
- **기존 P14-E 연구와 분리:** 새 후보는 "그래프 설계 연구"로 따로 보고한다. "AI 불일치 판정" 결과와 합치지 않는다.

## 9. 권장 사항 (모두 연구자 결정 대상, 아무것도 적용하지 않음)

### 9.1 C1 유지 권장

| 항목 | 이유 |
|---|---|
| C1-1 정적 가능성(may) 관계와 (종류, owner, 대상) 단위 | 채점 단위가 명확하다. 실행 trace와의 차이는 C1이 이미 적었다 |
| C1-6 결정성(determinate/indeterminate) | 도구 능력과 정의를 분리한다(C1-8과 함께) |
| C1-5 argIndex·rest·spread 규칙 | 객관적으로 채점 가능하다. CPG의 ARGUMENT 개념(S-CPG-1)과 같은 축이다 |
| intrinsic JSX 관계 없음 | 대상 선언이 없다 |
| 노드가 아닌 일반 변수·파라미터 제외 | 변수 노드를 넣으면 그래프가 급증한다. 설계 선택으로 명시하고 유지 |
| framework 콜백·상태 노드(C1-7) | 공개 API 의미(S-VUE-1, S-REACT-2)에 근거 |

### 9.2 수정 검토 권장 (정의 문장·용어, 관계 수 변화 없음 또는 작음)

| ID | 항목 | 내용 |
|---|---|---|
| R-1 | 설계 선택 표시 | C1에 "언어 의미"와 "표현 선택"을 구분하는 절을 추가한다. JSX→calls, 생성자 비노드, 익명 콜백 투명성, references 범위를 "선택"으로 명시한다 |
| R-2 | `dataflow` 범위·이름 | "인자→파라미터 바인딩만"을 첫 문장에 명시하고 이름 변경을 검토한다 |
| R-3 | `owner` 종류 이름 | `framework-node` 등으로 분리한다(P14-D SC-8과 같음) |
| R-4 | `updates` 범위 | "framework 상태 갱신만"을 명시한다 |
| R-5 | JSX 비일관 | calls와 dataflow 중 하나의 논리로 통일한다(ALT-1 또는 ALT-2). 사람 검토 결과 뒤에 결정한다 |
| R-6 | 수신 클래스 참조 | `Cls.create()`의 `references Cls`를 유지할지 정한다(P14-E Q3) |
| R-7 | OPEN-2(`super(...)`), OPEN-3(static) | 생성자 노드 논의(ALT-4)와 함께 정한다 |

### 9.3 새 관계 도입 검토 (확정하지 않음)

`renders`(ALT-2), `decorates`(ALT-6, P14-D), 생성자 노드(ALT-4), references 분할(ALT-7), `imports`(ALT-8), `returns`(ALT-9). 도입 순서와 필요성은 §8의 사람 비교 결과를 근거로 정한다.

### 9.4 사람 검토가 필요한 항목

§8 후보 1–4, P14-E Q1(Fragment)·Q2·Q3(relNos), Q4(데코레이터 owner), T-8(학습 자료 편향 여부).

### 9.5 C2 후보와 결정 보류

| 후보 | 상태 |
|---|---|
| C2-a: JSX props dataflow 또는 `renders` | 보류(사람 검토 후) |
| C2-b: 생성자 노드, `super(...)` | 보류 |
| C2-c: 익명 콜백 노드 | 보류(연습 3 편향 해소 후 검토) |
| C2-d: 데코레이터 owner·`decorates` | 보류(Q4, P14-D) |
| C2-e: 용어 정리(R-2–R-4) | 관계 수 변화 없음. 연구자 승인만 있으면 C1.1(문서 개정)로도 가능 |
| C2-f: Fragment, relNos(P14-E) | 기존 결정대로 C2 후보 유지 |

## 10. GT v1과 정확도 평가에 미칠 영향

Corpus A GT v1: 44개 사례, 관계 659개(calls 177, dataflow 189, references 163, owner 55, constructs 39, updates 36), 부정 사례 49개. 패턴 집계(VERIFIED, `fixtures/exp-01/*/*/expected.json`).

| 변경 후보 | 직접 바뀌는 GT 항목(Corpus A) | 비고 |
|---|---|---|
| ALT-1 JSX props dataflow | JSX 지점(`CALL-JSX-IMPORT` 1, `CALL-JSX-LOCAL` 1)에 dataflow 추가. 부정 사례 `NEG-JSX-PROPS` 1개가 정답으로 바뀜 | Corpus B의 React 사례(B06 등)는 더 많을 수 있음(미집계) |
| ALT-2 `renders` | JSX calls 2개의 종류 변경 | 기존 calls 정확도 분모가 2 줄어듦 |
| ALT-4 생성자 노드 | 생성자 본문·필드 초기화 패턴 9개(`CALL-CTOR-BODY` 1, `CONS-CTOR-BODY` 1, `CONS-FIELD-INIT` 3, `DF-CTOR-BODY` 2, `DF-FIELD-INIT` 1, `REF-FIELD-INIT` 1)의 source 변경. 클래스가 출발점인 관계는 모두 19개이며, 나머지 10개(상속절 7, 타입 멤버 1, 다른 파일 참조 2)는 생성자 분리와 무관할 수 있다(위치 재확인 필요). 대상까지 바꾸면 constructs 39개와 생성식 인자 dataflow 34개(`DF-CONSTRUCTOR` 33, `DF-INHERITED-CTOR` 1)도 영향 | 암묵 생성자(`CONS-*-IMPLICIT-CTOR` 10) 규칙 필요 |
| ALT-5 익명 콜백 노드 | 표시된 패턴 4개(`CALL-IN-ANON-CALLBACK` 3, `REF-IN-ANON-CALLBACK` 1) + 콜백 안에 있는 다른 관계(패턴 표시가 없어 미집계) | 재집계 필요 |
| ALT-6·데코레이터 owner | 데코레이터 관계 20개(`CALL-DECORATOR-CLASS` 5, `CALL-DECORATOR-METHOD` 8, `DF-DECORATOR-METHOD` 7) | P14-D SC-1과 같음 |
| ALT-7 references 분할 | references 163개의 종류 재분류(수는 유지) | 채점 키 변경 |
| ALT-10 용어만 | 0 | 문서 개정 |

- **원칙:**
  - 위 변경은 GT의 오류 정정이 아니다. 계약 버전 변경(C2)이며, 그에 맞는 GT v2와 재측정이 필요하다.
  - v1 결과는 "C1 기준"으로만 보고한다.
- **현재 측정과의 관계:** §4의 구현 차이(D-1–D-10)는 C1 기준 측정에서 FN/FP로 이미 잡히는 것이다. 정의 변경 논의와 섞어 "정의가 바뀌면 정확도가 오른다"고 쓰지 않는다.
- **공식 정확도:** BLOCKED 유지.

## 11. 이 감사의 제한

- 문헌 대부분은 메타데이터만 확인했다(§2.2). 기존 연구의 정의 비교는 원문을 확인한 CPG·PDG·IFDS 정의와 공식 명세에 한정된다.
- probe는 합성 파일 9개다. 다른 파일 대상(D-1, D-8의 다른 파일 경우)은 workspace 분석으로 실행하지 않고 코드로만 확인했다.
- "이해 관점의 장단점"은 모두 가설이다. 사람 실험으로 확인하지 않았다.
- Corpus B의 영향은 집계하지 않았다.
- 이 세션은 GT를 읽었다. 판정자(adjudicator)가 될 수 없다.
