# 02. 공통 시나리오 (모든 도구에 동일 질문)
| ID | 대상 | 개발자 질문 |
|---|---|---|
| S1 | W1 `CheckoutService.priceCart`(checkout.ts) / W2 `setCookie`(helper/cookie/index.ts) | 이 함수는 어디에 정의되어 있고 어떤 파일·구성 요소에 연결되는가? |
| S2 | W1 priceCart / W2 `generateCookie`→`serialize`→`_serialize` | 이 함수가 호출·참조하는 것은 무엇이며, 특정 인자(W1 `discounted + shipping`, W2 `value`)는 어느 매개변수에 대응하는가? |
| S3 | W1(compareDemo) START `checkoutCart`, END `addVat` / W2 START `setCookie`, END `_serialize` | 시작에서 종료 함수까지 어떤 호출 경로가 존재하는가? |
| S4 | S2에서 확인한 관계 1개(W1 `applyDiscount`) | 그 관계의 실제 소스는 어디이며, 코드를 본 뒤 기존 탐색을 어떻게 이어가는가? |
| S5 | W1 compareDemo(고정 입력) | 정적으로 파악한 호출 관계 중 이 실행에서 관찰되는 것은 무엇인가? |
| S6 | W1 | 구조·관계·코드·실행 정보를 오가며 답을 구성할 때 어떤 도구/뷰를 쓰고 무엇이 유지·재선택되는가? |
