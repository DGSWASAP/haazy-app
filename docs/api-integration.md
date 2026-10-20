# Swagger API 연동

기준: 2026-10-13에 받은 `/v3/api-docs/haazy` (총 36개 operation).
기본 서버: https://port-0-haazy-mt9yq5ogb830faf7.sel3.cloudtype.app
`EXPO_PUBLIC_API_BASE_URL`로 다른 환경을 설정할 수 있습니다.

## 호출 방법

인증이 필요한 서비스 함수는 마지막 `token` 인수를 생략하면 저장된 세션을 사용합니다. 커뮤니티 조회 함수의 마지막 `signal`은 요청 취소용입니다. 공개 인증 API는 Bearer 토큰을 전송하지 않습니다. 빈 201/202/204 응답은 null을 반환합니다. `ApiError`의 `status`, `message`, `data`로 오류를 처리합니다.

- `auth.js`: 이메일 로그인·회원가입·중복 확인·인증번호 발송/확인·Google/Naver 토큰 로그인·공개 설정 조회.
- `communityApi.js`: 게시글 CRUD·댓글 CRUD·대댓글 조회/작성/삭제·좋아요 추가/취소/개수.
- `errandApi.js`: 심부름 목록/내 목록/상세/작성/수정/삭제. 목록은 페이지 응답을 그대로 반환합니다.
- `adminApi.js`: 사용자 생성/이메일 조회/부분 수정/삭제. 권한은 서버가 검사하며 일반 사용자에게는 403이 반환됩니다.

`login(email,password)`, `googleLogin(googleIdToken)`, `naverLogin(naverAccessToken)`은 accessToken을 반환하고 TokenResponse의 expiresIn을 반영하여 세션을 저장합니다. `clearSession()`은 로컬 로그아웃입니다. 서버에는 토큰 갱신/로그아웃 endpoint가 없습니다.

## 화면

- `/login`: 이메일 로그인.
- `/signup`: 중복 확인 → 인증번호 발송 → 6자리 확인 → 일회용 인증 토큰을 이용한 가입. 인증번호 1분/재발송 60초/가입 토큰 유효기간을 처리합니다. 이메일이 바뀌면 인증 상태를 폐기합니다.
- `/`, `/home`: 게시글 CRUD, 댓글·대댓글, 좋아요/취소/개수. 작성 categoryId는 사용자 입력을 받아 전송하고 PATCH에는 넣지 않습니다. 실제 카테고리 메타데이터 API가 없으므로 이름을 추측하지 않습니다.
- `/features/errands`, `/features/chat`, `/features/lost-found`: 준비 중 가상 페이지. 심부름 화면 구현은 `src/screens/ErrandsScreen.js`에 보관합니다.
- 하단 메뉴: 대신해요·커뮤니티·채팅·분실물·마이페이지. `/features/my-page`에서 로그인·회원가입으로 이동합니다.
- 관리자 화면과 진입 메뉴는 현재 앱에서 제거했습니다. 관리자 API 어댑터는 남아 있습니다.

## 소셜 로그인 연결

Google/Naver 로그인 API 어댑터는 구현되어 있으나 로그인 화면의 공급자 SDK 버튼 및 앱별 공급자 설정은 포함하지 않습니다. Google Identity Services/SDK에서 얻은 **ID 토큰**을 `googleLogin`에, Naver Android/iOS SDK 액세스 토큰을 `naverLogin`에 전달합니다. 자체 이메일 가입 계정이 있어야 하며 서버는 미가입 계정에 404를 반환할 수 있습니다.

Naver 웹 전용 두 endpoint는 JSON 요청이 아니라 브라우저 이동입니다. `getNaverStartUrl()`로 `/auth/user/naver/start`에 이동하면 서버가 302와 상태 쿠키를 설정합니다. 공급자는 `/auth/user/naver/callback`에 code/state를 전달하며, 서버는 부모 창으로 결과를 전달하는 HTML을 반환합니다. `getNaverCallbackUrl({code,state,error})`는 이 URL을 구성합니다. 이 helper로 임의 state를 만들어 인증을 우회하지 않습니다. 실제 팝업 메시지 형식은 Swagger에 정의되지 않아 추측한 메시지 핸들러를 넣지 않았습니다.

## CSV와의 차이

첨부 CSV의 `/auth/user/test`, `/auth/admin/add`, `/search/{userId}`, `PUT /update/{userId}`, `/delete/{userId}`는 현재 Swagger에 없습니다. 대신 `/auth/user/check-email`, `/auth/admin/users`, `/auth/admin/users/{email}`과 PATCH를 사용합니다.

## 검증

`npm run test:api`는 Swagger snapshot의 36개 operation 전체가 서비스 함수 또는 웹 이동 URL에 연결되는지 검증합니다. HTTP 메서드, 경로, query 인코딩, 인증 헤더, 필수·추가 요청 필드, 빈 응답, 오류 상태, 세션 만료를 확인합니다. `npm run lint` 및 `npx expo export --platform all`로 정적 분석/Android·iOS·웹 번들을 확인합니다.

계약 테스트는 mock HTTP 응답을 사용합니다. 실제 계정의 인증/CRUD 및 공급자 SDK/메일 수신/관리자 권한은 실서버에서 별도로 검증해야 합니다.

## API 목록

| 메서드 | 경로                                                               | 모듈/처리                                                 |
| ------ | ------------------------------------------------------------------ | --------------------------------------------------------- |
| GET    | `/community/posts`                                                 | `src/services/communityApi.js`                            |
| POST   | `/community/posts`                                                 | `src/services/communityApi.js`                            |
| POST   | `/community/posts/{postId}/likes`                                  | `src/services/communityApi.js`                            |
| DELETE | `/community/posts/{postId}/likes`                                  | `src/services/communityApi.js`                            |
| GET    | `/community/posts/{postId}/comments`                               | `src/services/communityApi.js`                            |
| POST   | `/community/posts/{postId}/comments`                               | `src/services/communityApi.js`                            |
| GET    | `/community/posts/{postId}/comments/{commentId}/replies`           | `src/services/communityApi.js`                            |
| POST   | `/community/posts/{postId}/comments/{commentId}/replies`           | `src/services/communityApi.js`                            |
| POST   | `/auth/user/signup`                                                | `src/services/auth.js`                                    |
| POST   | `/auth/user/naver-login`                                           | `src/services/auth.js`                                    |
| POST   | `/auth/user/login`                                                 | `src/services/auth.js`                                    |
| POST   | `/auth/user/google-login`                                          | `src/services/auth.js`                                    |
| POST   | `/auth/user/email-verification/send`                               | `src/services/auth.js`                                    |
| POST   | `/auth/user/email-verification/confirm`                            | `src/services/auth.js`                                    |
| POST   | `/auth/admin/users`                                                | `src/services/adminApi.js`                                |
| GET    | `/api/errands`                                                     | `src/services/errandApi.js`                               |
| POST   | `/api/errands`                                                     | `src/services/errandApi.js`                               |
| DELETE | `/community/posts/{postId}/comments/{commentId}`                   | `src/services/communityApi.js`                            |
| PATCH  | `/community/posts/{postId}/comments/{commentId}`                   | `src/services/communityApi.js`                            |
| GET    | `/community/posts/{id}`                                            | `src/services/communityApi.js`                            |
| DELETE | `/community/posts/{id}`                                            | `src/services/communityApi.js`                            |
| PATCH  | `/community/posts/{id}`                                            | `src/services/communityApi.js`                            |
| GET    | `/auth/admin/users/{email}`                                        | `src/services/adminApi.js`                                |
| DELETE | `/auth/admin/users/{email}`                                        | `src/services/adminApi.js`                                |
| PATCH  | `/auth/admin/users/{email}`                                        | `src/services/adminApi.js`                                |
| GET    | `/api/errands/{errandId}`                                          | `src/services/errandApi.js`                               |
| DELETE | `/api/errands/{errandId}`                                          | `src/services/errandApi.js`                               |
| PATCH  | `/api/errands/{errandId}`                                          | `src/services/errandApi.js`                               |
| GET    | `/community/posts/{postId}/likes/count`                            | `src/services/communityApi.js`                            |
| GET    | `/auth/user/naver/start`                                           | `src/services/auth.js · getNaverStartUrl (브라우저 이동)` |
| GET    | `/auth/user/naver/config`                                          | `src/services/auth.js`                                    |
| GET    | `/auth/user/naver/callback`                                        | `src/services/auth.js · getNaverCallbackUrl (HTML 콜백)`  |
| GET    | `/auth/user/google-config`                                         | `src/services/auth.js`                                    |
| GET    | `/auth/user/check-email`                                           | `src/services/auth.js`                                    |
| GET    | `/api/errands/me`                                                  | `src/services/errandApi.js`                               |
| DELETE | `/community/posts/{postId}/comments/{commentId}/replies/{replyId}` | `src/services/communityApi.js`                            |
