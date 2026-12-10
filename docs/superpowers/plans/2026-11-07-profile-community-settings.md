# 프로필·커뮤니티·설정 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. A3 이후 작업별 G1·G6 승인을 확인한다.

**Goal:** 정확한 본인·공개 프로필, 저장되는 기본 아바타·소개, 내 글·활동 수치와 실제 설정·안내를 구현한다.

**Architecture:** Provider가 본인 기본 정보와 통계를 공유하고 API 모듈은 DTO와 통신만 담당한다. 공개 프로필은 사용자 ID로 별도 조회한다. 이미지 식별값 매핑과 실제 카테고리 정보를 한곳에서 재사용한다.

**Tech Stack:** Expo SDK 54, React Context, Expo Router, 기존 Image·이미지 상수·request·expo-web-browser/Linking.

**Spec:** [프로필 정책](../specs/2026-11-07-profile-design.md), [총괄](2026-11-07-implementation-roadmap.md), [계약](2026-11-07-contract-gates.md).

## Global Constraints

- 닉네임은 현재 계약의 공백 불가·최대 30자다. 화면의 숨은 실명 길이로 닉네임 수정을 막지 않는다.
- 기본 이미지는 3~4개다. 기존 선택 ID default·star·heart·clover 네 개를 우선 재사용하는 제안이며 최종 디자인·서버 허용 ID는 G1에서 확정한다.
- 자기소개는 비우기 저장도 지원하며 공개 프로필에도 존재할 때 표시한다. 현재 UI의 100자 제한은 서버에 제안할 기준이며 G1 승인 후 적용한다.
- 완료 수행 건수·삭제되지 않은 커뮤니티 글 수·모집 중 목록의 합의 기준과 [총괄 제약](2026-11-07-implementation-roadmap.md)을 따른다.

## Review Focus

1. 다른 사용자/이전 화면의 응답·캐시 — P1·P3.
2. 미확인 수치를 0으로 표시하거나 첫 페이지만 집계 — P1·P3.
3. 알 수 없는 avatarId·기존 계정·빈 소개 — P2.
4. 성공한 삭제 후 목록 재조회 실패 — P3, 기존 comments 회귀 유지.
5. 설정 저장 실패·가짜 문의·하드코딩 최신 버전 — P4.

### Task 1: P1 — 기본/통계 분리와 공개 프로필

**Files:** src/services/api/mypageApi.js, src/providers/CurrentUserProvider.js, app/features/(tabs)/mypage.js, src/screens/mypage/UserProfileScreen.js 신규, app/features/mypage/user-profile.js 신규, src/routes/routes.js, src/screens/chat/ConversationInfoScreen.js, src/components/community/PostCard.js, \_\_tests\_\_/mypage-api.test.js, \_\_tests\_\_/public-profile.test.js 신규, tests/fixtures/contracts/profile.openapi.json.

**Interfaces:** G1의 확정 경로에 `getMyStats(token, signal): Promise<{points,heldPoints,errandsCount,postsCount}>`, `getPublicProfile(userId, token, signal)`, `listUserOpenErrands(userId,{page,size},token,signal)`를 연결한다. 기존 getMyProfile은 A3의 기본 DTO다. 공개 DTO는 nickname·grade·avatarId·bio·서버 포인트·합의 집계이며 name·email·연락처를 제외한다. ROUTES.USER_PROFILE은 /features/mypage/user-profile이며 인자는 userId만 전달한다.

- [ ] `profile_and_stats_are_independent`, `public_profile_hides_private_fields`, `profile_switch_ignores_late_response`, `stats_failure_is_not_zero`를 작성한다.

```js
expect(publicProfile).not.toHaveProperty("email");
expect(publicProfile).not.toHaveProperty("name");
expect(stats.errandsCount).toBe(3); // 완료 수행 3건, 요청·취소·미완료 제외
expect(stats.postsCount).toBe(2); // 현재 커뮤니티 글 2개
expect(renderedUserId).toBe(userB.id); // A 응답이 늦게 도착해도 B 유지
```

- [ ] 집중 Jest 실패 확인 후 G1의 응답 검증·필드 매핑을 구현한다. 통계는 로그인/복원 후 필요 시와 관련 변경 성공 후 갱신한다. 캐시 응답이 신선한 API 결과를 덮어쓰지 않게 한다.
- [ ] 공개 프로필 화면·게시글/채팅 진입을 ID로 연결한다. 모집 목록은 서버의 작성자+모집 상태 필터와 페이지 정보를 사용한다. 탈퇴/404/권한 거절은 정해진 안내와 연락 제한으로 처리한다.
- [ ] 집중·전체 검사 후 `feat: 공개 프로필과 정확한 활동 수치 연동`으로 커밋한다.

### Task 2: P2 — 닉네임·소개·기본 이미지 저장

**Files:** app/features/mypage/profile-edit.js, src/constants/images.js, assets/images/profiles/의 승인된 기본 이미지, src/services/api/mypageApi.js, src/providers/CurrentUserProvider.js, src/components/chat/ConversationRow.js, \_\_tests\_\_/profile-edit.test.js 신규, \_\_tests\_\_/mypage-mutations.test.js.

**Interfaces:** `updateProfile({nickname, avatarId, bio}, token)`에 G1에서 확인한 필드만 추가한다. 기존 name 지원은 외부 호출이 있으면 유지한다. images.js에 PROFILE_PRESETS와 `getProfileImage(avatarId)`를 두고 RN Image source 표현을 반환한다. 컴포넌트에는 avatarSource를 전달해 로컬 asset ID를 URL로 취급하지 않는다.

- [ ] `nickname_does_not_validate_hidden_name`, `avatar_and_bio_roundtrip`, `empty_bio_removes_display`, `unknown_avatar_uses_default_without_rewrite`, `failure_keeps_all_draft_fields` 테스트를 작성한다.

```js
expect(updatePayload).toEqual({ nickname: "새별명", avatarId: "heart", bio: "" });
expect(getProfileImage("unknown-future-id")).toBe(defaultSource);
expect(savedProfile.bio).toBe("");
expect(uploadRequests).toHaveLength(0); // 기본 이미지 파일은 앱에 포함
```

- [ ] 집중 테스트 실패를 확인하고 G1의 길이·허용 ID 검증, 선택 이미지 미리보기·복원·저장과 성공 시 Provider 갱신을 구현한다. 성공 안내는 실제 저장 필드 범위에 맞춘다. UI 수정은 기존 스타일을 활용한다.
- [ ] 승인한 이미지 파일을 Git 추적에 포함하고 기존 사용자가 새 ID를 몰라도 기본 이미지를 표시한다. 서버 값을 대체 표시만으로 덮어쓰지 않는다.
- [ ] M1 실패 테스트·전체 검사·플랫폼 export 후 `feat: 기본 아바타와 자기소개 편집 연동`으로 커밋한다.

### Task 3: P3 — 내 글·카테고리·집계·요청 경합

**Files:** src/services/api/mypageApi.js, src/services/api/community/communityApi.js, src/components/community/{CommunityUI,PostCard,PostDetail,PostEditor}.js, src/screens/community/CommunityScreen.js, app/features/mypage/mypost.js, \_\_tests\_\_/mypage-api.test.js, \_\_tests\_\_/mypage-mutations.test.js, tests/comments.test.cjs, \_\_tests\_\_/my-posts.test.js 신규, tests/fixtures/contracts/content.openapi.json.

**Interfaces:** getMyPosts(token,signal)의 배열 반환은 기존 소비자를 위해 보존한다. 현재 전체 배열 계약에서는 검증된 /me.id와 authorId로 필터링한다. 서버 페이지 계약 승인 시 `listMyPosts({page,size,categoryId},token,signal): Promise<Page<Post>>`를 추가해 해당 화면을 이 함수로 전환한다. Page는 items·page·hasMore·totalElements이며 실제 DTO를 경계에서 매핑한다. categoryId와 이름 매핑은 G6 메타데이터를 사용한다.

- [ ] `my_posts_excludes_other_authors_and_fake_fallback`, `category_uses_server_id`, `query_a_cannot_overwrite_query_b`, `delete_success_survives_refresh_failure`, `aggregate_counts_are_real`을 작성한다.

```js
expect(myPosts.map(post => post.authorId)).toEqual([me.id, me.id]);
expect(await emptyResult).toEqual([]);
await expect(failedResult).rejects.toBe(apiFailure);
expect(visiblePostIds).not.toContain(deletedId); // 삭제 성공 후 재조회 실패
```

- [ ] API 오류를 전달하고 화면에 로딩·빈 목록·오류·재시도를 구분한다. mock 게시글·임의 카테고리/집계 숫자를 제거한다. 작성자 닉네임·좋아요/댓글 수를 G1·G6에 맞추며 미제공 값은 준비/오류 상태로 표시한다.
- [ ] focus callback에서 loadPosts의 cleanup을 반환한다. 필터·페이지 변경 때 취소/요청 순서를 검증하고 이후 페이지를 중복 없이 추가한다. 삭제 API 성공만으로 로컬 대상 제거를 확정하는 M2 동작을 보존한다.
- [x] 현재 `/me.id`와 게시글·댓글·답글의 authorId로 본인 수정/삭제 UI와 처리 함수를 제한한다. 다른 사용자는 답글을 작성할 수 있으며 서버 권한 검사는 유지한다. `community-ownership`의 본인/타인/미확인 ID·답글 회귀와 기존 parent-delete 실패 복구를 검증한다. 좋아요는 미조회 상태를 ‘—’로 표시하고 API에서 안전한 0 이상 정수만 수락한다.
- [ ] 댓글·답글의 기존 삭제 후 복구·권한 회귀와 전체 검사 후 `fix: 내 게시글 조회와 목록 동기화 정리`로 커밋한다.

### Task 4: P4 — 실제 설정·문의·서비스 안내

**Files:** app/features/mypage/myconfig.js, src/services/api/mypageApi.js, src/constants/api.js, \_\_tests\_\_/settings.test.js 신규. 수신 설정의 저장 인터페이스는 N1을 사용한다.

**Interfaces:** G6의 확정된 문서 URL과 `submitSupportInquiry({category,message},token): Promise<{id,status}>`를 사용한다. 앱 버전은 expo-constants의 설치 버전이다. 문의 접수와 탈퇴는 W2로 구분한다.

- [ ] `failed_inquiry_is_not_submitted`, `legal_links_open_real_document`, `version_is_installed_version`, `settings_survive_reopen`, `settings_rejection_restores_confirmed_value`를 작성한다.

```js
expect(submissionNotice).toBe(false); // API 거절 시
expect(displayedVersion).toBe(expoConfig.version);
expect(restoredSettings).toEqual(serverSettings);
```

- [x] 기존 비밀번호 변경 계약은 서버 추가 없이 보완한다. `changeCurrentPassword`가 검증된 로그인 identity에 요청을 고정하며 토큰 회전은 허용한다. UI는 동시 제출·미확정 닫기/입력 교체·화면 종료·blur/refocus 후 이전 알림을 차단한다. 이전 화면에서 연 로그아웃 확인도 세션 종료 요청 전에 무효화한다. API가 기존 공통 정규식과 길이·UTF-8 72바이트를 검증한다. 비밀번호 재설정은 추가하지 않는다. `settings-password`, `current-user`, `mypage-api`의 실패 재현 후 통과로 증명한다.
- [ ] 실제 약관·개인정보·공지 URL을 제공받아 기존 WebBrowser/Linking으로 연다. 네트워크 실패·미등록 경로는 안내하고 실제 문서가 있는 것처럼 문구만 표시하지 않는다.
- [ ] 문의 API 접수 ID 확인 후 성공을 표시한다. N1 수신 설정과 W2 탈퇴를 연결하고 관리자 진입은 A3 권한을 사용한다. G6 콘텐츠·접수 계약 없이는 접수 성공을 합성하지 않는다.
- [ ] 전체 검사 후 `feat: 설정과 서비스 안내 실기능 연결`로 커밋한다.
