# 개발 점검 및 수정 기록

점검일: 2026-10-20. 범위: Expo SDK 54의 기존 기능 오류 수정. 사용자 결정에 따라 SDK 업그레이드, HttpOnly 쿠키 인증, 준비 중 기능 및 소셜 로그인 UI는 후속 작업으로 남깁니다.

## 수정한 문제

- 오래되거나 자체 구현을 검증하던 테스트를 실제 모듈·화면 회귀 테스트로 교체했습니다.
- 로고 에셋 교체를 별도 커밋으로 보존하고 SVG는 `expo-image`로 표시합니다.
- 로그인 검증의 `test@a` 예외를 제거하고 비밀번호 공백을 변경하지 않습니다. 이름은 언어 제한 없이 공백이 아닌 최대 30자, 비밀번호는 서버 명세의 길이·문자 조건에 맞춥니다.
- 시작 시 저장된 세션 만료를 확인하여 홈 또는 로그인으로 이동합니다. 세션 저장/삭제를 직렬화하고 변경을 화면에 알립니다. 오래된 요청의 401이 새 로그인 세션을 지우지 않습니다.
- 모든 API 요청을 `request`로 통합했습니다. 명시적 토큰도 유효한 저장 세션과 대조하고, 공개 인증 요청에는 토큰을 보내지 않습니다. 요청 취소 및 10초 제한을 적용했습니다.
- 이메일 변경·화면 이탈 이후 늦게 도착하는 인증 응답을 무시합니다. 60초 재발송 제한과 실제 시각 기준 만료를 적용했습니다. 서버의 가입 토큰 유효기간을 검사하고, 가입 토큰은 URL 대신 메모리에만 보관합니다.
- 부모 댓글 삭제 시 답글 작성·수정 대상과 캐시를 정리합니다. 삭제 후 목록 재조회가 실패해도 삭제된 댓글에 다시 요청하지 않습니다.
- 개발 환경의 공개 API 주소를 EAS의 모든 프로필에 지정하고 미구현 Mock 전환 설정과 오해를 부르는 환경 변수 예시를 제거했습니다.
- 사용하지 않는 axios를 제거하고 SDK 범위 내 의존성을 갱신했습니다. React 19.1과 Jest 29에 맞는 테스트 도구 버전을 사용합니다.
- PR 및 main/develop push에 lint·테스트·Expo 호환성·전체 플랫폼 번들·치명적 취약점 검사를 추가했습니다. 기존 EAS Preview 빌드는 main push에서 품질 검사 후 실행합니다.

## 검증

```bash
npm ci
npm run lint -- --no-cache
npm test -- --runInBand
npm run test:api
npx expo install --check
npx expo export --platform all --max-workers 2
npm audit --json
```

자동 검증은 Jest 12개와 Node 테스트 26개입니다. API 계약 테스트는 제공된 Swagger snapshot의 36개 operation을 검증합니다. UI 회귀 테스트는 React renderer에서 인증 경쟁 상태, 세션 변경, 가입 만료 및 댓글 삭제 등을 실행합니다. 번들 생성은 네이티브 바이너리 빌드나 실기기 E2E를 대신하지 않습니다.

실제 계정/메일, 서버 데이터 변경을 사용하는 로그인·인증메일·게시글 CRUD 검증과 원격 EAS 빌드는 실행하지 않았습니다. 실제 서비스 토큰 철회는 첫 401 응답에서 감지하며, 서버에 세션 조회/갱신 API가 없어 앱 시작 시에는 로컬 만료 정보를 확인합니다.

## 남은 의존성 취약점

`npm audit` 기준 72개(critical 1, high 49, moderate 22)에서 65개(critical 0, high 45, moderate 20)로 감소했습니다. 숫자는 상위 의존성으로 전파된 항목을 포함하며 독립적인 앱 취약점 65개를 뜻하지 않습니다. 남은 직접 권고 대상은 아래 6개 패키지입니다. 사용자 선택에 따라 SDK 54를 유지하며 호환되지 않는 강제 업그레이드를 적용하지 않았습니다.

| 패키지                 | 경로·영향                                                        | 후속 조치                                                                                                                                                                                                 |
| ---------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `braces`               | Metro/Jest 등 패턴 처리 도구, 깊게 중첩된 입력의 서비스 거부     | 현재 최신 3.0.3도 영향 범위. 상위 도구의 패치 추적. [권고](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)                                                                                             |
| `decode-uri-component` | Expo Router → query-string의 잘못된 URL 디코딩, 런타임 영향 가능 | 수정된 0.5는 ESM으로 바뀌어 기존 CommonJS 호출에 단순 강제 교체하지 않음. Router/SDK 업그레이드에서 확인. [권고](https://github.com/advisories/GHSA-vcc3-ghjq-m6fr)                                       |
| `image-size`           | Metro가 읽는 이미지의 파서 서비스 거부                           | 1.x 호환 패치 없음. 수정된 2.x와 호환되는 Metro/SDK 필요. [권고 1](https://github.com/advisories/GHSA-5p2g-fcmc-qvqq), [권고 2](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr)                        |
| `node-forge`           | Expo 개발 도구의 인증서·서명 라이브러리                          | 현재 최신 1.4.0도 영향 범위. 인증서 검증 패치 추적. [권고](https://github.com/advisories/GHSA-86w9-cpqp-85rv)                                                                                             |
| `sprintf-js`           | Jest 등 개발 도구의 형식 문자열 처리                             | 현재 최신 1.1.3도 영향 범위. 상위 도구 교체/패치 추적. [권고](https://github.com/advisories/GHSA-hp3w-g68c-fv3c)                                                                                          |
| `uuid`                 | Expo config-plugins → xcode                                      | 권고는 v3/v5/v6의 버퍼 경계 검사 문제. 설치된 xcode 호출은 v4이며 해당 경로에서 취약 함수 사용은 확인하지 못함. 상위 의존성 업그레이드 시 해소. [권고](https://github.com/advisories/GHSA-w5hq-g745-h8pq) |

`postcss`와 `brace-expansion`의 동일 메이저 보안 패치는 `package.json` overrides에 명시했습니다. 상위 의존성이 수정된 버전을 채택하면 overrides를 제거하고 lint·테스트·번들을 재검증합니다.

CI의 audit 차단 기준은 현재 `critical`입니다. 알려진 high/moderate 항목이 해결됐다는 의미가 아니며, SDK 업그레이드 후 남은 권고를 재평가해 기준을 강화해야 합니다. `npm audit fix --force`는 Expo 다운그레이드나 호환되지 않는 메이저 변경을 제안할 수 있으므로 사용하지 않습니다.

## 유지한 제품 결정

- Web 로그인은 localStorage 유지. XSS로부터 토큰 접근을 제한하는 HttpOnly 쿠키 방식은 백엔드와 함께 변경해야 합니다.
- 카테고리 ID는 숫자 직접 입력 유지. 메타데이터 API나 확인된 ID·표시명 목록을 얻으면 선택 UI로 변경할 수 있습니다.
- 대신해요·채팅·분실물·소셜 로그인 UI는 새로 구현하지 않습니다.
