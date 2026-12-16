# Swagger API 연동

## 학교 이메일 비밀번호 찾기

로그인 화면의 **비밀번호 찾기**는 학교 이메일로만 요청할 수 있다. 서버의 `PasswordResetController`에서 확인한 공개 요청 세 가지를 사용한다. 아래 과거 배포 명세의 집계와 구분한다.

| 단계 | POST 경로 | 본문 | 성공 응답 |
| --- | --- | --- | --- |
| 코드 요청 | `/auth/user/password-reset/otp/send` | `email` | 202, 응답 본문 없음 |
| 코드 확인 | `/auth/user/password-reset/otp/verify` | `email`, `code` | `resetToken`, `expiresIn`(초) |
| 새 비밀번호 설정 | `/auth/user/password-reset/otp/complete` | `email`, `resetToken`, `newPassword` | 204, 응답 본문 없음 |

최근에 받은 숫자 6자리 코드를 10분 안에 입력한다. 재전송은 요청이 접수된 지 60초 후에 가능하다. 코드를 확인한 뒤에는 서버가 보낸 유효 시간 안에 변경을 마쳐야 한다. 일회용 토큰은 화면에서만 유지하고 주소·저장소·로그인 세션에 기록하지 않는다. 변경이 끝나면 새 비밀번호로 직접 로그인한다.

## 최신 구현·명세 (2026-12-02)

배포 명세는 최종 확인 시 85개 경로·116개 operation이다. 공지 게시판의 5개 API를 포함해 이번에 27개 API를 앱에 연결했다. 최신 snapshot은 `tests/fixtures/openapi.json`, 구현·검증·제외 범위와 서버 설정 요청은 [계정·소통 API 연결](features/account-communication-api.md)에 정리했다. 아래 기록의 과거 미연결 표는 현재 상태를 뜻하지 않는다.

## 2026-11-28 명세 기록

2026-11-28 확인한 [배포 OpenAPI](https://haazy-aws.duckdns.org/v3/api-docs/haazy)는 81개 경로와 111개 operation이다. 원문 SHA-256은 `7bfc6c7adf26454b3565d71ad0d23ac905703b82525832065f8466a42d22eba3`이며 전체 명세는 `tests/fixtures/openapi.json`에 보관한다. [API 작업 분담](api-work-units.md)에 111개 메서드와 경로를 정리했다.

기존 2026-11-17 목록에 `POST /api/errands/{id}/random-match`가 추가됐다. 작성자가 신청자 중 수행자 한 명을 무작위 선정하며 후보가 없으면 409를 반환한다.

`tests/api.test.cjs`는 기존 50개 호출을 최신 명세와 비교하고, 나머지 61개는 해당 테스트의 범위 밖으로 명시한다. 이 중 일부는 기능별 테스트에서 검증한다. 기능별 `tests/fixtures/contracts/`는 해당 기능 개발 당시의 계약 기록이며 전체 최신 계약은 `tests/fixtures/openapi.json`을 기준으로 한다.

아래 내용은 2026-11-12 기준 기록과 이후 일부 기능별 변경 기록이다. 현재 앱 구현 현황은 최신 코드와 각 기능 문서를 확인한다.

## 2026-11-12 기준 연동 기록

2026-11-12에 확인한 [AWS OpenAPI](https://haazy-aws.duckdns.org/v3/api-docs/haazy)의 51개 operation을 기준으로 한다. 배포 주소는 `https://haazy-aws.duckdns.org`이며 전체 `/v3/api-docs`와 그룹 명세의 메서드·경로 집합이 같다. 공개 `GET /auth/user/google-config`의 응답도 확인했다. 원본 JSON의 SHA256은 `988afcd6703747cf48b6785931b6c7c8c8df6a3353ec14cbe13360afc0c2f06e`이며, 당시 포맷한 snapshot을 `tests/fixtures/openapi.json`에 보관했다.

기존 54개 명세에서 `GET /auth/user/check-email`, `POST /auth/user/naver-login`, `GET /auth/user/naver/config`, `GET /auth/user/naver/start`, `GET /auth/user/naver/callback`이 제거됐고, Google 계정 연결·AI 초안 생성이 추가됐다. 제거된 경로의 상수·어댑터와 Naver 전용 HTML 응답 처리를 삭제했다. 기존 화면은 이메일 중복 조회나 Naver 어댑터를 사용하지 않아 화면 흐름은 유지한다. 회원가입은 실제 이메일 인증·가입 API의 결과를 사용한다.

## 공통 요청과 인증

`src/services/api/api.js`의 `request`가 기본 주소·JSON·Bearer·10초 제한·취소·`ApiError`를 처리한다. 인증 함수의 token 인수를 생략하면 저장된 세션을 사용한다. 명시한 토큰도 현재 로그인과 일치해야 하며 같은 로그인에서 회전한 토큰만 새 토큰으로 이어진다. 이전 계정의 요청이 새 계정의 자격 증명을 사용하지 않는다. 빈 201/202/204 본문은 null이다. 오류는 `status`, `message`, `data`를 사용하고, 성공한 것처럼 임의 데이터를 반환하지 않는다.

네이티브는 SecureStore의 단일 세션 레코드에 accessToken·refreshToken·만료 시각을 저장하고 기존 accessToken 키를 이전한다. 만료 직전/401에서 `/auth/user/refresh` 호출을 공유하며 토큰 쌍을 교체하고 원 요청을 한 번만 재시도한다. 무효 refreshToken의 401은 해당 세션을 정리하며 403·네트워크 실패는 세션을 보존한다. `/auth/user/logout`은 최신 refreshToken으로 현재 기기를 종료하며 원격 실패와 로컬 종료를 구분한다. 두 endpoint에는 Bearer를 보내지 않는다.

Web은 기존 localStorage accessToken을 유지한다. refreshToken은 현재 탭 메모리에만 두고 자동 갱신하지 않는다. 제품 지원 범위는 Android/iOS이며 Web export는 회귀 검사다. HttpOnly 쿠키 인증은 별도 서버 계약이 필요하다.

리프레시 토큰 없이 액세스 토큰만 복원한 세션은 서버의 `RefreshSessionController`에 정의된 `POST /auth/user/logout/current`를 사용한다. 로그아웃 시점의 액세스 토큰을 Bearer로 보내며 요청 본문은 없다. 이 경우 원격 응답을 기다리지 않고 해당 로컬 세션을 정리한다. 서버가 현재 세션을 종료하면 204를 반환한다. 인증 만료나 통신 실패 시 서버 종료 미확인을 안내하고 액세스 토큰을 재시도용으로 저장하지 않는다. 새 계정으로 바뀐 경우 이전 응답으로 새 세션을 정리하지 않는다.

## 모듈과 실제 연결 범위

경로는 `src/services/api/` 아래를 기준으로 한다. 아래 operation 수의 합은 51이며, 앱 어댑터가 있는 operation은 50개다. 어댑터가 있다는 사실은 해당 제품 흐름 전체의 완성을 뜻하지 않는다.

| 모듈                                     | operation 수 | 연결 범위                                                                    |
| ---------------------------------------- | -----------: | ---------------------------------------------------------------------------- |
| `auth/auth.js`, `api.js`, `mypageApi.js` |            9 | 로그인·가입·이메일 인증·Google 토큰 로그인·계정 연결·공개 설정·갱신·로그아웃 |
| `community/communityApi.js`              |           15 | 게시글·댓글·답글 CRUD, 좋아요 추가/취소/개수                                 |
| `admin/adminApi.js`                      |            4 | 사용자 생성·이메일 조회·수정·삭제. 앱 운영자 화면은 권한 계약 대기           |
| `errand/errandApi.js`                    |            7 | 목록·내 요청·요청/수행 이력·상세·작성·수정·삭제                              |
| `mypageApi.js`                           |            4 | `/api/users/me` GET/PATCH, 비밀번호 변경, 포인트 거래 내역                   |
| `chat/chatApi.js`                        |            5 | 방 생성·참가자 추가·방 조회·내 방 목록·메시지 조회                           |
| `lostFound/lostFoundApi.js`              |            6 | 분실물/습득물 목록·상세·등록·수정·삭제·분류 조회                             |
| 미연동                                   |            1 | 사진 기반 AI 초안 생성. 앱 호출 코드 없음                                    |

### 서버에는 있고 앱에서 사용할 수 없는 기능

최신 명세와 `src/services/api/`, 화면 호출부, `SessionGate`를 대조한 결과다. API가 문서화되어 있다는 사실은 실제 계정·권한·외부 AI 설정까지 정상 동작한다는 보장이 아니다.

| 기능                      | 메서드·경로                                      | 현재 앱 상태                                   | 사용 조건·남은 작업                                                                                                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 사진으로 게시글 초안 생성 | `POST /api/ai/post-drafts`                       | 어댑터·사진 선택·초안 검토 화면 없음           | Bearer 인증, JPEG/PNG 이미지 5MiB 이하, 유형 `COMMUNITY/LOST/FOUND/ERRAND`, 선택 문맥 최대 1000자. 제목·본문만 반환하며 게시글을 저장하지 않는다. 장소·날짜·보상금은 별도 입력이다. 이미지가 외부 AI로 전송되므로 안내·오류 처리와 사용자 검토 후 게시 흐름이 필요하다. |
| 채팅방 생성               | `POST /api/chat/rooms`                           | `createChatRoom` 어댑터·계약 테스트만 있음     | 생성 UI와 참가자 식별·직접 문의 방 재사용 정책 연결 필요. 메시지 송신 API를 뜻하지 않는다.                                                                                                                                                                              |
| 채팅방 참가자 추가        | `POST /api/chat/rooms/{chatRoomId}/participants` | `addChatParticipant` 어댑터·계약 테스트만 있음 | 참가자 `username`의 의미·권한 확인과 초대 UI 필요.                                                                                                                                                                                                                      |
| 관리자 사용자 생성        | `POST /auth/admin/users`                         | 어댑터·관리자 화면 코드가 있으나 진입 차단     | 검증 가능한 운영자 권한을 본인 프로필/서버 계약에서 확인한 뒤 화면을 열어야 한다. 사용자 등급을 권한으로 추정하지 않는다.                                                                                                                                               |
| 관리자 사용자 조회        | `GET /auth/admin/users/{email}`                  | 위와 동일                                      | 이메일로 사용자 조회. 운영자 권한 확인 필요.                                                                                                                                                                                                                            |
| 관리자 사용자 수정        | `PATCH /auth/admin/users/{email}`                | 위와 동일                                      | 이름·닉네임·등급 변경. 운영자 권한 확인 필요.                                                                                                                                                                                                                           |
| 관리자 사용자 삭제        | `DELETE /auth/admin/users/{email}`               | 위와 동일                                      | 운영자 권한과 삭제 정책 확인 필요. 일반 회원 탈퇴 기능과 다르다.                                                                                                                                                                                                        |

총 7개 operation이다. **호출 코드 자체가 없는 API는 1개**, 어댑터만 있고 UI 호출이 없는 API는 2개, 화면 코드가 있으나 권한 확인으로 차단된 API는 4개다. 이번 정리는 미연동 기능을 새로 구현하지 않는다.

AI API 설명은 `postType/context`를 multipart로 보낸다고 하지만 OpenAPI 매개변수 정의는 query로 표시한다. 실제 연동 전에 서버 담당자와 전달 위치를 확인해야 한다. 사용자당 기본 10초에 한 번·서버 전체 동시 2건 제한과 413/422/429/502/503/504 처리가 필요하다. 원본은 서버에 저장하지 않고 축소·메타데이터 제거 후 외부 AI에 전송한다고 명세되어 있다.

### 본인 정보·포인트

`CurrentUserProvider`가 검증된 `/api/users/me` 기본 정보를 공유한다. 닉네임 PATCH 응답을 공유 상태에 반영하며 저장 후 GET 실패를 저장 실패로 바꾸지 않는다. 캐시는 사용자 ID와 로그인 identity에 귀속한다. 프로필 전체를 route로 전달하지 않는다.

비밀번호 변경도 Provider의 검증된 로그인에 고정한다. 같은 로그인 토큰 회전은 허용하며 다른 계정으로 바뀌면 요청/완료를 거절한다. 새 비밀번호는 공통 문자 조합과 8~72자·UTF-8 72바이트를 API 경계에서 검사한다. 중복 제출과 대기 중 입력 변경/모달 닫기, 화면 종료·포커스 변경 후 이전 알림을 차단하고 실패 시 입력을 유지한다. 비밀번호 재설정 기능은 추가하지 않는다.

현재 프로필 저장 계약은 name/nickname뿐이다. 아바타 식별값·자기소개·공개 프로필·정확한 잔액/통계는 추가 계약 대기다. 화면의 이름은 nickname이다. 거래 내역 일부를 더해 잔액을 만들거나 혼합 이력을 완료 수행 건수로 간주하지 않는다. 미확인 수치는 ‘—’다. 충전 체험 값은 계정별 시제품으로 실제 잔액과 분리한다.

### 커뮤니티

공유된 본인 ID와 게시글·댓글·답글 authorId를 비교해 본인 관리 UI·수정/삭제 처리를 제한한다. 서버의 작성자·참여자 권한 검사와 403 전달은 유지한다. 좋아요 수는 확인 전 ‘—’이고 실제 0은 그대로 표시하며 잘못된 수치는 거부한다. 목록은 화면 포커스에서 갱신하고 blur에서 취소한다. 기본 사용자 identity 변경 시 내용을 초기화하고 같은 로그인 토큰 회전으로 작성 초안을 지우지 않는다. 작성자 닉네임·카테고리 이름·전체 집계 확장은 G1/G6 계약 대기다.

### 심부름

목록은 배열/페이지를 검증하고 `content`, `number`, `totalPages`를 보존한다. 작성·수정은 categoryId/title/content/price만 전송하며 requesterId를 보내지 않는다. JWT 사용자와 requesterId/performerId를 비교해 본인 역할을 표시한다. 상태를 모르면 모집 중으로 바꾸지 않는다.

장소를 지정한 경우 본문 첫 줄에 보이지 않는 구분자와 장소를 함께 저장한다. 구분자가 없는 기존 `장소:` 문장은 본문 그대로 표시한다.

신청·선정·보상 확보·완료 요청/확정·48시간 운영자 이관·취소/정산·사진·장소는 추가 계약 대기다. 기존 작성 categoryId 1은 메타데이터 확인이 필요하다. 앱의 P 표시와 서버 문서의 원 단위도 일치시켜야 한다. [정산 정책](superpowers/specs/2026-11-07-errand-points-design.md)을 참고한다.

### 채팅

채팅방 목록·상세·생성·초대는 기존 REST 경로를 사용한다. 방 목록에는 서버의 최신 메시지와 안 읽음 여부를 표시한다. 대화 화면은 전경에서 `GET /api/chat/rooms/{id}/messages/sync`를 마지막 커서부터 조회하고 ID로 중복을 제거한다. 현재 화면에서 확인한 상대 메시지까지 REST 동기화가 끝나면 `PUT /api/chat/rooms/{id}/read`로 읽음 위치를 갱신한다. 본인 메시지는 서버 발신자 ID와 내 프로필 ID를 비교해 구분한다.

문자는 `POST /api/chat/rooms/{id}/messages`에 `content`와 `requestId`를 보내고 서버 응답을 화면에 반영한다. 같은 초안의 재시도에는 요청 UUID를 재사용한다. 활성 채팅 화면은 `/ws`에서 STOMP CONNECT의 Bearer JWT로 인증하고 `/topic/chat.{id}`와 `/topic/chat.{id}.reads`를 구독한다. 목록과 대화방은 전경에서 10초마다 REST로 새 초대와 누락 메시지를 확인한다. 재연결 시에는 마지막 REST 커서부터 새 메시지를 가져오고 캐시한 사진 메시지의 최신 삭제 상태를 `/messages/lookup`으로 확인한다. [서버 채팅 계약](https://github.com/DGSWASAP/haazy-server/blob/HEAD/docs/chat-sync.md)

### 분실물

`/lost/items` 계열의 실제 분류 조회와 텍스트 CRUD를 연결한다. 필수 type/categoryId/title/content/location/occurredDate를 보내고 실제 달력 날짜·시간·길이를 검사한다. PATCH도 문서의 필수 필드를 모두 보낸다. 본인 작성 여부와 서버 권한 오류를 구분하고 삭제 성공 후에만 화면을 이동한다. 실패한 입력과 같은 편집 화면의 미저장 입력을 보존한다.

2026-11-17 공개 계약의 사진 첨부·조회·삭제와 완료 PATCH를 상세 화면에 연결했다. 작성자만 최대 5장 첨부·삭제·완료할 수 있으며 완료 후 유형 변경을 제한한다. 사진 재시도는 같은 UUID를 사용하고 인증된 바이너리 조회도 기존 세션 갱신·계정 경계를 따른다. 사진은 게시글 저장 후 상세 화면에서 첨부한다. 포인트를 사용하거나 지급하지 않는다. 직접 문의 방은 후속 채팅 범위이며 선택 시간 비우기의 서버 의미는 확인이 필요하다. [기능과 검증 범위](features/lost-found-media.md)를 참고한다.

## 화면과 소셜 로그인

실제 라우트는 `src/routes/routes.js`를 기준으로 한다. 인증 화면은 `/features/auth/Login`, `/features/auth/EmailVerification`, `/features/auth/Signup`이다. 이메일이 바뀌거나 화면을 떠나면 늦은 인증 응답을 무시한다. 가입 인증 토큰은 메모리에만 보관하며 URL·영구 저장소에 넣지 않는다.

기능 탭은 `/features/(tabs)/lost-found`(심부름·분실물 통합 목록), `/features/(tabs)/register`(등록 유형 선택), `/features/(tabs)/chat`, `/features/(tabs)/home/Home`, `/features/(tabs)/mypage` 순서다. 심부름 상세는 ID로 열고, 채팅방은 `/chat`, 분실물 상세/작성은 `/features/lost-found/detail`, `/features/lost-found/write`다. 보호 화면은 본인 정보 복원·오류·재시도를 구분한다.

이전 심부름 목록 주소 `/features/errands`는 통합 목록의 심부름 필터로 연결된다.

Google 로그인 버튼은 Android/iOS의 Google Sign-In SDK와 Web의 Google Identity Services를 사용한다. `googleLogin`에 공급자의 ID 토큰을 전달하고 기존 세션 저장과 프로필 확인을 거쳐 홈으로 이동한다. 설정과 실기기 확인 절차는 [Google 로그인 설정](google-login.md)에 정리했다. 서버 Google 로그인은 이미 연결된 `googleSubject`를 기준으로 처리한다. 이메일 가입만으로 자동 연결되지 않으며, 앱은 미연결 오류를 미가입 이메일로 안내하지 않는다. 네이티브 재시도에서는 SDK의 이전 선택 계정을 해제한 뒤 계정을 다시 선택한다. Google 연결은 설정의 `Google 계정 연결` 화면에서 현재 비밀번호와 같은 이메일의 Google 인증으로 진행한다. [연결 흐름과 검증](features/google-account-link.md)을 참고한다. Naver 관련 경로는 최신 명세에서 제거되어 앱 어댑터도 제공하지 않는다.

## 검증의 범위

2026-11-12 기준 `npm run test:api`는 당시 snapshot을 기준으로 구현된 50개 operation의 실제 호출 메서드·경로·인증·필수/추가 JSON 필드·query 인코딩을 검사한다. 아직 어댑터가 없는 AI 초안 1개는 미연동으로 명시하며, snapshot과 구현 집합의 차이가 정확히 이 1개인지 검사해 새 경로를 무시하지 않는다. 이 1개 API의 동작은 테스트하지 않는다. 빈 응답·오류·HTML 성공 응답 거부·세션 호환 회귀도 검사하며, 기능별 fragment는 별도 상세 테스트에서 사용한다.

이 검사는 mock HTTP 응답을 사용한다. 모든 응답 스키마나 실서버 권한·원자성까지 검증한 것은 아니다. `npm run lint -- --no-cache`, Jest, Expo SDK 호환성, 전체 export는 [현재 검사 기록](development-progress.md)을 확인한다. 실계정·메일·네이티브 바이너리·푸시·서버 정산은 별도 통합 검증이 필요하다.
