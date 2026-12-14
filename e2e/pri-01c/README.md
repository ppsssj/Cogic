# PRI-01C Chromium fixture archive

`browser-fixture.original.cjs`는 [PRI-01C](../../docs/product-refinement/PRI-01C.md) 실행에 사용한 임시 스크립트의 사본이다. 저장소에는 마지막 줄의 개행만 LF로 정규화했다. 정규화 전 임시 원본의 SHA-256은 `4fad3e5a7be2d7f2e2f3cdb2e9552f11b6f94f3272747d9c37e47d3a32e09121`이다. 원본 로그 파일은 발견되지 않았다. 당시 도구 출력에 기록된 결과는 T1–T7, T10–T12와 별도 sibling action(T8), 좁은/하단 배치(T9) 통과, 샘플 최저 가용량 763MiB, 중단 기준 미도달이다. PRV-01A에서는 브라우저를 재실행하지 않았다.

재현 시 제품 소스 기준은 `8636fa87206b0577e7a8d682365207c01addd790`이다. Windows에서 저장소 루트 기준으로 아래 명령을 실행한다. `NODE_PATH`에는 이미 준비된 webview 및 루트 의존성 디렉터리를 지정한다. 원본 스크립트의 Playwright Core 및 Chromium headless shell 경로는 당시 캐시 경로다. 다른 머신에서는 스크립트의 임시 사본에서 두 경로를 이미 설치된 대응 버전으로 바꾼다. 재실행 결과는 위의 기존 결과와 별도로 기록한다.

```powershell
node --max-old-space-size=128 e2e/pri-01c/browser-fixture.original.cjs
```

스크립트는 1,050MiB 이상의 시작 여유가 있을 때 테스트용 Chromium만 실행하며, 700MiB 아래에 도달하면 생성한 세션을 닫는다. 생성된 JS/CSS는 임시 디렉터리에서 실제 Inspector와 제품 CSS를 대상으로 만든 테스트 번들이다.
