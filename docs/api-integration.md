# Swagger API 연동

2026-11-07에 확인한 [AWS OpenAPI](https://haazy-aws.duckdns.org/v3/api-docs/haazy)의 54개 operation을 기준으로 한다. 원본 JSON의 SHA256은 `ffacc8bb1b60828ae59dbce33fc010fd942d9188663373ef7e27e2e8a76a6fb9`이며, 포맷한 snapshot은 `tests/fixtures/openapi.json`에 보관한다. 기존 2026-10-13 snapshot 대비 18개 operation이 추가됐다. [계약 대조](superpowers/specs/2026-11-07-api-contract-review.md)와 [서버 전달 사항](backend-handoff.md)을 함께 확인한다.

## 공통 요청과 인증

`src/services/api/api.js`의 `request`가 기본 주소·JSON·Bearer·10초 제한·취소·`ApiError`를 처리한다. 인증 함수의 token 인수를 생략하면 저장된 세션을 사용한다. 명시한 토큰도 현재 로그인과 일치해야 하며 같은 로그인에서 회전한 토큰만 새 토큰으로 이어진다. 이전 계정의 요청이 새 계정의 자격 증명을 사용하지 않는다. 빈 201/202/204 본문은 null이다. 오류는 `status`, `message`, `data`를 사용하고, 성공한 것처럼 임의 데이터를 반환하지 않는다.

네이티브는 SecureStore의 단일 세션 레코드에 accessToken·refreshToken·만료 시각을 저장하고 기존 accessToken 키를 이전한다. 만료 직전/401에서 `/auth/user/refresh` 호출을 공유하며 토큰 쌍을 교체하고 원 요청을 한 번만 재시도한다. 무효 refreshToken의 401은 해당 세션을 정리하며 403·네트워크 실패는 세션을 보존한다. `/auth/user/logout`은 최신 refreshToken으로 현재 기기를 종료하며 원격 실패와 로컬 종료를 구분한다. 두 endpoint에는 Bearer를 보내지 않는다.

Web은 기존 localStorage accessToken을 유지한다. refreshToken은 현재 탭 메모리에만 두고 자동 갱신하지 않는다. 제품 지원 범위는 Android/iOS이며 Web export는 회귀 검사다. HttpOnly 쿠키 인증은 별도 서버 계약이 필요하다.

## 모듈과 실제 연결 범위

경로는 `src/services/api/` 아래를 기준으로 한다. 아래 operation 수의 합은 54다. 어댑터가 있다는 사실은 해당 제품 흐름 전체의 완성을 뜻하지 않는다.

| 모듈                                     | operation 수 | 연결 범위                                                                                    |
| ---------------------------------------- | -----------: | -------------------------------------------------------------------------------------------- |
| `auth/auth.js`, `api.js`, `mypageApi.js` |           13 | 로그인·가입·이메일 확인/인증·Google/Naver 토큰 로그인·공개 설정·Naver 이동 URL·갱신·로그아웃 |
| `community/communityApi.js`              |           15 | 게시글·댓글·답글 CRUD, 좋아요 추가/취소/개수                                                 |
| `admin/adminApi.js`                      |            4 | 사용자 생성·이메일 조회·수정·삭제. 앱 운영자 화면은 권한 계약 대기                           |
| `errand/errandApi.js`                    |            7 | 목록·내 요청·요청/수행 이력·상세·작성·수정·삭제                                              |
| `mypageApi.js`                           |            4 | `/api/users/me` GET/PATCH, 비밀번호 변경, 포인트 거래 내역                                   |
| `chat/chatApi.js`                        |            5 | 방 생성·참가자 추가·방 조회·내 방 목록·메시지 조회                                           |
| `lostFound/lostFoundApi.js`              |            6 | 분실물/습득물 목록·상세·등록·수정·삭제·분류 조회                                             |

### 본인 정보·포인트

`CurrentUserProvider`가 검증된 `/api/users/me` 기본 정보를 공유한다. 닉네임 PATCH 응답을 공유 상태에 반영하며 저장 후 GET 실패를 저장 실패로 바꾸지 않는다. 캐시는 사용자 ID와 로그인 identity에 귀속한다. 프로필 전체를 route로 전달하지 않는다.

비밀번호 변경도 Provider의 검증된 로그인에 고정한다. 같은 로그인 토큰 회전은 허용하며 다른 계정으로 바뀌면 요청/완료를 거절한다. 새 비밀번호는 공통 문자 조합과 8~72자·UTF-8 72바이트를 API 경계에서 검사한다. 중복 제출과 대기 중 입력 변경/모달 닫기, 화면 종료·포커스 변경 후 이전 알림을 차단하고 실패 시 입력을 유지한다. 비밀번호 재설정 기능은 추가하지 않는다.

현재 프로필 저장 계약은 name/nickname뿐이다. 아바타 식별값·자기소개·공개 프로필·정확한 잔액/통계는 추가 계약 대기다. 화면의 이름은 nickname이다. 거래 내역 일부를 더해 잔액을 만들거나 혼합 이력을 완료 수행 건수로 간주하지 않는다. 미확인 수치는 ‘—’다. 충전 체험 값은 계정별 시제품으로 실제 잔액과 분리한다.

### 커뮤니티

공유된 본인 ID와 게시글·댓글·답글 authorId를 비교해 본인 관리 UI·수정/삭제 처리를 제한한다. 서버의 작성자·참여자 권한 검사와 403 전달은 유지한다. 좋아요 수는 확인 전 ‘—’이고 실제 0은 그대로 표시하며 잘못된 수치는 거부한다. 목록은 화면 포커스에서 갱신하고 blur에서 취소한다. 기본 사용자 identity 변경 시 내용을 초기화하고 같은 로그인 토큰 회전으로 작성 초안을 지우지 않는다. 작성자 닉네임·카테고리 이름·전체 집계 확장은 G1/G6 계약 대기다.

### 심부름

목록은 배열/페이지를 검증하고 `content`, `number`, `totalPages`를 보존한다. 작성·수정은 categoryId/title/content/price만 전송하며 requesterId를 보내지 않는다. JWT 사용자와 requesterId/performerId를 비교해 본인 역할을 표시한다. 상태를 모르면 모집 중으로 바꾸지 않는다.

신청·선정·보상 확보·완료 요청/확정·48시간 운영자 이관·취소/정산·사진·장소는 추가 계약 대기다. 기존 작성 categoryId 1은 메타데이터 확인이 필요하다. 앱의 P 표시와 서버 문서의 원 단위도 일치시켜야 한다. [정산 정책](superpowers/specs/2026-11-07-errand-points-design.md)을 참고한다.

### 채팅

실제 경로는 `/api/chat/rooms`, `/api/chat/rooms/{chatRoomId}`, `/participants`, `/messages`, `/api/chat/rooms/my`다. 목록·방·메시지를 서버에서 읽고 화면 활성/전경에서만 새로고침한다. 이동 인자는 방 ID만 사용한다. 방 이름을 상대 닉네임으로 해석하거나 participants/username을 본인 ID로 추정하지 않는다. 최근 메시지·안 읽음·읽음 시각도 합성하지 않는다.

송신·실시간·ACK·본인 식별·선정 전 1:1 방 재사용·사진 계약은 미확인이다. `/conversations`나 추정 POST 메시지 경로를 호출하지 않으며 송신 UI는 준비 중으로 표시한다. 방 생성/참가자 추가 어댑터는 계약 테스트되지만 일반 사용자 직접 매칭 UI는 아직 연결하지 않았다.

### 분실물

`/lost/items` 계열의 실제 분류 조회와 텍스트 CRUD를 연결한다. 필수 type/categoryId/title/content/location/occurredDate를 보내고 실제 달력 날짜·시간·길이를 검사한다. PATCH도 문서의 필수 필드를 모두 보낸다. 본인 작성 여부와 서버 권한 오류를 구분하고 삭제 성공 후에만 화면을 이동한다. 실패한 입력과 같은 편집 화면의 미저장 입력을 보존한다.

사진·직접 문의 방·완료 상태 변경은 계약 대기다. LOST/FOUND와 서버 상태를 표시하되 임의 완료 요청을 보내지 않는다. 포인트를 사용하거나 지급하지 않는다. 선택 시간 비우기의 서버 의미는 확인이 필요하다.

## 화면과 소셜 로그인

실제 라우트는 `src/routes/routes.js`를 기준으로 한다. 인증 화면은 `/features/auth/Login`, `/features/auth/EmailVerification`, `/features/auth/Signup`이다. 이메일이 바뀌거나 화면을 떠나면 늦은 인증 응답을 무시한다. 가입 인증 토큰은 메모리에만 보관하며 URL·영구 저장소에 넣지 않는다.

기능 탭은 `/features/(tabs)/home/Home`, `/features/(tabs)/errands`, `/features/(tabs)/chat`, `/features/(tabs)/lost-found`, `/features/(tabs)/mypage`다. 심부름 상세는 ID로 열고, 채팅방은 `/chat`, 분실물 상세/작성은 `/features/lost-found/detail`, `/features/lost-found/write`다. 보호 화면은 본인 정보 복원·오류·재시도를 구분한다.

Google 로그인 버튼은 Android/iOS의 Google Sign-In SDK와 Web의 Google Identity Services를 사용한다. `googleLogin`에 공급자의 ID 토큰을 전달하고 기존 세션 저장과 프로필 확인을 거쳐 홈으로 이동한다. 설정과 실기기 확인 절차는 [Google 로그인 설정](google-login.md)에 정리했다. `naverLogin`에는 공급자의 access token을 전달하며 Naver 버튼 연결은 후속 범위다. Naver `/start`와 `/callback`은 JSON API가 아니라 브라우저 이동/HTML 콜백이며 URL helper로 검사한다. 미확인 팝업 메시지 형식이나 state를 추측해 인증하지 않는다. 모바일 공급자 연결은 별도 검증이 필요하다.

## 검증의 범위

`npm run test:api`는 전체 snapshot의 메서드·경로 집합과 실제 호출한 서비스/이동 URL 집합을 비교한다. 고정 operation 수나 건너뛰는 allowlist가 없으며, 현재 54개 전체를 검사한다. 요청 인증·필수/추가 JSON 필드·query 인코딩·빈 응답·오류와 세션 호환 회귀도 검사한다. 기능별 fragment는 별도 상세 테스트에서 사용한다.

이 검사는 mock HTTP 응답을 사용한다. 모든 응답 스키마나 실서버 권한·원자성까지 검증한 것은 아니다. `npm run lint -- --no-cache`, Jest, Expo SDK 호환성, 전체 export는 [현재 검사 기록](development-progress.md)을 확인한다. 실계정·메일·네이티브 바이너리·푸시·서버 정산은 별도 통합 검증이 필요하다.
