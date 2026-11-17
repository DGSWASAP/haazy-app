# Swagger API 구현 작업 분담

## 기준과 현재 상태

2026-11-17 배포 OpenAPI의 80개 경로, 110개 operation을 정확히 두 작업으로 나눈다. operation은 HTTP method와 경로의 조합으로 센다. 기준 원문은 [배포 Swagger JSON](https://haazy-aws.duckdns.org/v3/api-docs/haazy)이다.

- 원문 SHA-256은 `530f172e96cefcaeb6af20061a1897ddae5917c25a65de8ccf3f92e9efa57df9`이다.
- 비교 기준은 `develop`의 `ba71669`에 있는 `tests/fixtures/openapi.json`이며 51개 operation이다. 최신 명세에서 59개가 추가되었고 삭제된 operation은 없다.
- 이 채팅의 구현 담당은 작업 2다. 작업 1은 별도 담당자가 진행한다.
- 두 작업의 상태는 계획 및 기존 초안 정리 단계다. 작업 트리에 있는 구현 초안은 검증과 PR 완료 전까지 완료로 집계하지 않는다.
- 현재 요청의 산출물은 이 분담 문서이며 기능 구현은 후속 작업으로 진행한다.

| 작업 | 전체 | 신규 | 기존 | 이슈 | 구현 브랜치 |
| --- | --- | --- | --- | --- | --- |
| 1 서비스 이용 | 69 | 32 | 37 | [#42](https://github.com/DGSWASAP/haazy-app/issues/42) | `feature/#42-service-api` |
| 2 계정·설정·운영 | 41 | 27 | 14 | [#43](https://github.com/DGSWASAP/haazy-app/issues/43) | `feature/#43-account-settings-operations` |
| 합계 | 110 | 59 | 51 | | |

기존 operation도 요청·응답 DTO, 인증, 페이지 형식 변경을 최신 명세와 대조한다. 신규 여부만으로 구현과 검증 범위를 줄이지 않는다.

## 작업 1 서비스 이용

커뮤니티, 심부름 신청·선정·완료·취소·검토 요청, 포인트, 채팅, 분실물, 프로필, AI 초안을 기존 앱 이용 흐름에 연결한다.

| 기능 | 전체 | 신규 | 기존 |
| --- | --- | --- | --- |
| 커뮤니티 | 15 | 0 | 15 |
| 심부름 | 22 | 15 | 7 |
| 포인트 | 2 | 1 | 1 |
| 채팅 | 16 | 11 | 5 |
| 분실물 | 10 | 4 | 6 |
| 프로필 | 3 | 1 | 2 |
| AI 초안 | 1 | 0 | 1 |

### 소유 파일과 사용자 동선

- 서비스는 `src/services/api/community/`, `errand/`, `chat/`, `lostFound/`, `ai/`와 `src/services/api/photos.js`를 소유한다. `src/services/api/mypageApi.js`의 프로필·포인트 함수를 담당한다.
- 화면은 `src/components/community/`, `src/screens/errand/`, `src/screens/chat/`, `src/screens/lostFound/`와 해당 `app/features/(tabs)/` 진입점을 담당한다. 공용 사진 UI, `app/features/public-profile.js`, 프로필 수정·포인트·내 심부름 화면을 포함한다.
- `src/providers/CurrentUserProvider.js`의 프로필·포인트 갱신과 기존 호출부를 담당한다.
- 테스트는 해당 기능의 `__tests__/` 화면 회귀 테스트와 `tests/` API 테스트를 담당한다. workflow, 사진, 채팅 동기화, 포인트 잔액의 null 처리와 재시도 식별자를 확인한다.

### 전체 operation 목록

| Method | 경로 | 기능 | 구분 |
| --- | --- | --- | --- |
| POST | `/api/ai/post-drafts` | 사진으로 게시글 초안 생성 | 기존 |
| POST | `/api/chat/rooms` | 이메일 목록으로 채팅방 생성(호환) | 기존 |
| POST | `/api/chat/rooms/direct` | 회원 ID로 일반 1:1 대화 열기 | 신규 |
| POST | `/api/chat/rooms/inquiries/errands/{id}` | 심부름 작성자와 문의방 열기 | 신규 |
| POST | `/api/chat/rooms/inquiries/lost-items/{id}` | 분실물 작성자와 문의방 열기 | 신규 |
| GET | `/api/chat/rooms/my` | 내 대화방 전체 배열(호환) | 기존 |
| GET | `/api/chat/rooms/my/page` | 내 대화방 페이지 | 신규 |
| GET | `/api/chat/rooms/{chatRoomId}` | 참여 중인 대화 상세 | 기존 |
| GET | `/api/chat/rooms/{chatRoomId}/messages` | 구버전 메시지 페이지 배열 조회 | 기존 |
| POST | `/api/chat/rooms/{chatRoomId}/participants` | 그룹방에 회원 초대 | 기존 |
| POST | `/api/chat/rooms/{id}/messages` | REST 문자 메시지 전송 | 신규 |
| GET | `/api/chat/rooms/{id}/messages/lookup` | 이미 받은 메시지의 최신 상태 조회 | 신규 |
| GET | `/api/chat/rooms/{id}/messages/sync` | ID 커서로 메시지 동기화 | 신규 |
| DELETE | `/api/chat/rooms/{id}/messages/{messageId}/photo` | 본인이 보낸 사진 삭제 | 신규 |
| GET | `/api/chat/rooms/{id}/messages/{messageId}/photo` | 볼 수 있는 대화 사진 조회 | 신규 |
| POST | `/api/chat/rooms/{id}/photos` | 사진 한 장을 메시지로 전송 | 신규 |
| PUT | `/api/chat/rooms/{id}/read` | 읽음 위치 확정 | 신규 |
| GET | `/api/errands` | 일 목록 조회·검색·카테고리 필터 | 기존 |
| POST | `/api/errands` | 일 등록 | 기존 |
| GET | `/api/errands/me` | 내가 등록한 일 조회 | 기존 |
| GET | `/api/errands/me/applications` | 내 심부름 신청 이력 | 신규 |
| GET | `/api/errands/me/history` | 내 심부름 내역 | 기존 |
| DELETE | `/api/errands/{errandId}` | 일 삭제 | 기존 |
| GET | `/api/errands/{errandId}` | 일 상세 조회 | 기존 |
| PATCH | `/api/errands/{errandId}` | 일 수정 | 기존 |
| POST | `/api/errands/{errandId}/photos` | 심부름 사진 첨부 | 신규 |
| DELETE | `/api/errands/{errandId}/photos/{photoId}` | 심부름 사진 삭제 | 신규 |
| GET | `/api/errands/{errandId}/photos/{photoId}` | 심부름 사진 조회 | 신규 |
| GET | `/api/errands/{id}/actions/{actionId}/opinions` | 당사자·관리자의 검토 의견 조회 | 신규 |
| POST | `/api/errands/{id}/actions/{actionId}/opinions` | 검토 중 당사자 의견 제출 | 신규 |
| POST | `/api/errands/{id}/actions/{actionId}/respond` | 완료 확인·취소 응답 | 신규 |
| POST | `/api/errands/{id}/actions/{actionId}/review` | 당사자의 운영자 검토 요청 | 신규 |
| GET | `/api/errands/{id}/applications` | 작성자의 신청자 목록 조회 | 신규 |
| POST | `/api/errands/{id}/applications` | 심부름 신청 | 신규 |
| POST | `/api/errands/{id}/applications/{applicationId}/select` | 작성자의 수행자 선정 | 신규 |
| POST | `/api/errands/{id}/applications/{applicationId}/withdraw` | 본인 신청 철회 | 신규 |
| POST | `/api/errands/{id}/cancellation-requests` | 심부름 취소 요청 | 신규 |
| POST | `/api/errands/{id}/completion-requests` | 수행자의 완료 요청 | 신규 |
| GET | `/api/errands/{id}/workflow` | 심부름 진행 상세 조회 | 신규 |
| GET | `/api/points/me/summary` | 내 포인트 잔액·활동 통계 | 신규 |
| GET | `/api/points/me/transactions` | 내 포인트 거래 내역 | 기존 |
| GET | `/api/users/me` | 내 정보 조회 | 기존 |
| PATCH | `/api/users/me` | 내 정보 수정 | 기존 |
| GET | `/api/users/{userId}/profile` | 회원 공개 프로필 조회 | 신규 |
| GET | `/community/posts` | 게시글 목록 조회 | 기존 |
| POST | `/community/posts` | 게시글 작성 | 기존 |
| DELETE | `/community/posts/{id}` | 게시글 삭제 | 기존 |
| GET | `/community/posts/{id}` | 게시글 상세 조회 | 기존 |
| PATCH | `/community/posts/{id}` | 게시글 수정 | 기존 |
| GET | `/community/posts/{postId}/comments` | 게시글 댓글 전체 조회 | 기존 |
| POST | `/community/posts/{postId}/comments` | 댓글 작성 | 기존 |
| DELETE | `/community/posts/{postId}/comments/{commentId}` | 댓글 또는 대댓글 삭제 | 기존 |
| PATCH | `/community/posts/{postId}/comments/{commentId}` | 댓글 또는 대댓글 수정 | 기존 |
| GET | `/community/posts/{postId}/comments/{commentId}/replies` | 대댓글 조회 | 기존 |
| POST | `/community/posts/{postId}/comments/{commentId}/replies` | 대댓글 작성 | 기존 |
| DELETE | `/community/posts/{postId}/comments/{commentId}/replies/{replyId}` | 대댓글 삭제 | 기존 |
| DELETE | `/community/posts/{postId}/likes` | 좋아요 취소 | 기존 |
| POST | `/community/posts/{postId}/likes` | 좋아요 추가 | 기존 |
| GET | `/community/posts/{postId}/likes/count` | 좋아요 개수 조회 | 기존 |
| GET | `/lost/items` | 분실물·습득물 게시글 목록 조회 | 기존 |
| POST | `/lost/items` | 분실물·습득물 게시글 작성 | 기존 |
| GET | `/lost/items/categories` | 분실물 카테고리 조회 | 기존 |
| DELETE | `/lost/items/{id}` | 분실물·습득물 게시글 삭제 | 기존 |
| GET | `/lost/items/{id}` | 분실물·습득물 게시글 상세 조회 | 기존 |
| PATCH | `/lost/items/{id}` | 분실물·습득물 게시글 수정 | 기존 |
| PATCH | `/lost/items/{id}/complete` | 분실물 찾음·습득물 반환 완료 | 신규 |
| POST | `/lost/items/{itemId}/photos` | 분실물 사진 첨부 | 신규 |
| DELETE | `/lost/items/{itemId}/photos/{photoId}` | 분실물 사진 삭제 | 신규 |
| GET | `/lost/items/{itemId}/photos/{photoId}` | 분실물 사진 조회 | 신규 |

## 작업 2 계정·설정·운영

이 채팅이 담당한다. 인증·세션·Google 연결, 비밀번호, 알림·푸시, 안내 링크, 문의, 신고, 차단, 탈퇴와 관리자 처리를 기존 화면에서 이용할 수 있게 연결한다.

| 기능 | 전체 | 신규 | 기존 |
| --- | --- | --- | --- |
| 인증·세션·Google | 9 | 0 | 9 |
| 비밀번호 변경 | 1 | 0 | 1 |
| 알림·푸시 | 6 | 6 | 0 |
| 안내 링크 | 2 | 2 | 0 |
| 내 문의 | 3 | 3 | 0 |
| 내 신고 | 3 | 3 | 0 |
| 차단 | 3 | 3 | 0 |
| 탈퇴 | 2 | 2 | 0 |
| 관리자 사용자 | 4 | 0 | 4 |
| 관리자 신고 | 3 | 3 | 0 |
| 관리자 문의 | 3 | 3 | 0 |
| 관리자 심부름 검토 | 2 | 2 | 0 |

### 소유 파일과 사용자 동선

- 서비스는 `src/services/api/auth/`, `settings/`, `admin/`, `src/services/pushRegistration.js`와 기존 세션 계층의 필요한 인증 변경을 담당한다. `src/services/api/mypageApi.js`의 기존 비밀번호 변경 함수를 재사용한다.
- 화면은 `src/screens/auth/`, `app/features/auth/`, `app/features/guides.js`와 `app/features/mypage/`의 설정·알림·안내·문의·신고·차단·탈퇴·운영·관리자 화면을 담당한다. `src/components/mypage/OperationsUI.js`를 포함한다.
- `src/components/community/MemberActions.js`와 서비스 화면의 신고·차단 진입점을 담당하며 작업 1 담당자와 해당 화면 수정 위치를 조율한다.
- `app/_layout.js`의 푸시 연결과 `app.json`, `package.json`, `package-lock.json`의 필요한 푸시 설정을 담당한다.
- 테스트는 인증·세션·설정·운영·관리자 화면의 `__tests__/`와 해당 `tests/` API 계약 및 푸시 테스트를 담당한다. 권한 오류, 서버 설정 오류, 계정 전환, 탈퇴 성공 후 세션 정리를 확인한다.

### 전체 operation 목록

| Method | 경로 | 기능 | 구분 |
| --- | --- | --- | --- |
| GET | `/api/admin/inquiries` | 관리자 전체 문의 목록 | 신규 |
| GET | `/api/admin/inquiries/{id}` | 관리자 문의 상세 | 신규 |
| PATCH | `/api/admin/inquiries/{id}` | 문의 답변·상태 처리 | 신규 |
| GET | `/api/admin/reports` | 관리자 신고 목록 | 신규 |
| GET | `/api/admin/reports/{id}` | 관리자 신고 상세 | 신규 |
| PATCH | `/api/admin/reports/{id}` | 관리자 신고 처리 | 신규 |
| GET | `/api/info/member` | 회원 공지 링크 | 신규 |
| GET | `/api/info/public` | 가입 전 공개 안내 링크 | 신규 |
| GET | `/api/push/devices` | 본인 푸시 기기 목록 | 신규 |
| DELETE | `/api/push/devices/{installationId}` | 본인 기기 등록 해제 | 신규 |
| PATCH | `/api/push/devices/{installationId}` | 본인 기기 수신 설정 | 신규 |
| PUT | `/api/push/devices/{installationId}` | FCM 기기 등록·토큰 갱신 | 신규 |
| GET | `/api/users/me/blocks` | 내가 차단한 회원 목록 | 신규 |
| DELETE | `/api/users/me/blocks/{userId}` | 내 차단 해제 | 신규 |
| PUT | `/api/users/me/blocks/{userId}` | 회원 차단 | 신규 |
| GET | `/api/users/me/inquiries` | 내 문의 목록 | 신규 |
| POST | `/api/users/me/inquiries` | 문의 접수 | 신규 |
| GET | `/api/users/me/inquiries/{id}` | 내 문의 상세·처리 상태 | 신규 |
| GET | `/api/users/me/notification-settings` | 내 알림 수신 설정 | 신규 |
| PATCH | `/api/users/me/notification-settings` | 내 알림 수신 설정 부분 수정 | 신규 |
| PATCH | `/api/users/me/password` | 내 비밀번호 변경 | 기존 |
| GET | `/api/users/me/reports` | 내 신고 목록 | 신규 |
| POST | `/api/users/me/reports` | 신고 접수 | 신규 |
| GET | `/api/users/me/reports/{id}` | 내 신고 상세 | 신규 |
| POST | `/api/users/me/social/google` | 내 계정에 Google 연결 | 기존 |
| GET | `/api/users/me/withdrawal` | 회원 탈퇴 사전 조회 | 신규 |
| POST | `/api/users/me/withdrawal` | 회원 탈퇴 확정 | 신규 |
| GET | `/auth/admin/errand-reviews` | 관리자의 미처리 심부름 검토 목록 | 신규 |
| POST | `/auth/admin/errand-reviews/{actionId}/resolve` | 관리자의 심부름 최종 판정 | 신규 |
| POST | `/auth/admin/users` | 사용자 생성 | 기존 |
| DELETE | `/auth/admin/users/{email}` | 사용자 삭제 | 기존 |
| GET | `/auth/admin/users/{email}` | 이메일로 사용자 조회 | 기존 |
| PATCH | `/auth/admin/users/{email}` | 사용자 정보 일부 수정 | 기존 |
| POST | `/auth/user/email-verification/confirm` | 회원가입 인증번호 확인 | 기존 |
| POST | `/auth/user/email-verification/send` | 회원가입 인증번호 발송 | 기존 |
| GET | `/auth/user/google-config` | Google 로그인 공개 설정 조회 | 기존 |
| POST | `/auth/user/google-login` | Google 계정으로 로그인 | 기존 |
| POST | `/auth/user/login` | 이메일과 비밀번호로 로그인 | 기존 |
| POST | `/auth/user/logout` | 현재 기기의 로그인 세션 종료 | 기존 |
| POST | `/auth/user/refresh` | 액세스 토큰 갱신 | 기존 |
| POST | `/auth/user/signup` | 학교 이메일 회원가입·최초 100P 지급 | 기존 |

## 공용 파일과 인계 경계

| 대상 | 담당과 인계 규칙 |
| --- | --- |
| `src/services/api/api.js` | 공용 transport와 세션 갱신 계약을 유지한다. 현재 사진 binary 응답 변경은 작업 1이 담당하며 작업 2는 이를 재사용한다. |
| `src/services/api/mypageApi.js` | 프로필·포인트는 작업 1, 비밀번호는 작업 2가 담당한다. 서로의 함수를 보존한다. |
| `src/providers/CurrentUserProvider.js` | 작업 2는 기존 인증 상태를 재사용한다. 프로필·포인트 변경은 작업 1이 담당한다. |
| `src/routes/routes.js`와 마이페이지 진입점 | 각 작업이 자기 화면의 경로·메뉴를 추가하며 공통 메뉴 수정은 상호 확인한다. |
| `tests/fixtures/openapi.json`, `tests/fixtures/contracts/`, `tests/api.test.cjs` | 최신 Swagger 전체를 공유 기준으로 유지한다. 각 작업의 실제 어댑터 호출을 method·경로·인증·query·body에 대응시키고 합산 110개 누락·중복을 확인한다. |
| 심부름 검토 | 작업 1은 workflow·검토 요청·의견 조회와 제출을 담당한다. 작업 2는 관리자 검토 목록과 최종 판정을 담당하며 `errandId`, `actionId`, 판정 후 갱신 계약을 인계한다. 관리자 화면의 의견 조회는 작업 1 어댑터를 재사용한다. |
| 신고·차단 | 작업 2가 API와 `MemberActions`를 제공하고 작업 1은 작성자 ID와 대상 종류·ID를 전달한다. 차단 후 화면 갱신 동작을 함께 확인한다. |

## 구현과 완료 기준

1. 기능 작업은 연결된 이슈와 브랜치에서 진행하고 기존 초안을 작업별 소유 범위로 정리한다. PR 대상은 `develop`이며 이슈·PR 형식은 `docs/git-workflow.md`를 따른다.
2. 구현 담당은 Sol 6.1 medium, 리뷰와 검증 담당은 Astra low다. 코드를 쓰기 전에 [Expo SDK 54 공식 문서](https://docs.expo.dev/versions/v54.0.0/)를 읽는다.
3. 실제 화면 진입점에서 조회·제출·실패·권한·페이지 이동을 확인한다. 민감한 삭제·차단·탈퇴·관리자 처리는 확인 후 실행하며 개발 검증은 테스트 대역을 사용한다.
4. 기존 인증 갱신·취소·계정 전환 보호를 보존한다. 서버가 제공하는 권한과 workflow에 따라 동작하고 요청 식별자를 재시도에 재사용한다. 기존 DTO 변경도 회귀 검증한다.
5. 아래 로컬 검증을 통과한 뒤 PR을 올린다. UI 변경은 전후 화면 증거를 첨부한다.
6. PR의 Quality 검사와 코드 리뷰 결과를 확인한다. EAS Android Build는 main 푸시에서 실행되는 현재 워크플로 조건에 따라 릴리스 시 검증한다. 팀원 승인 후 저장소 규칙에 따라 머지한다.

```bash
npm run lint -- --no-cache
npm test -- --runInBand
npm run test:api
npx expo install --check
npx expo export --platform all
```

### 푸시 확인 범위

Android FCM 등록과 실제 수신에는 앱에 맞는 Firebase·FCM 설정 및 인증정보가 필요하다. iOS FCM 연동은 추가 구성이 필요한 미완료 범위로 추적한다. 기기 등록 응답과 실제 알림 수신은 각각 검증하고 구성이나 실기기 증거가 없는 상태는 미검증으로 기록한다.
