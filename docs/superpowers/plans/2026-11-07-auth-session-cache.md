# 인증·세션·캐시 기반 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. A1→A2→A3 순서로 실행한다.

**Goal:** 모바일 토큰 갱신·정상 원격 로그아웃과 계정별 상태·캐시 격리를 구현한다.

**Architecture:** session.js는 저장·직렬화·세션 revision을 소유하고 api.js는 HTTP와 갱신 재시도를 소유한다. React Provider는 서버에서 검증된 본인 프로필을 공유한다. 캐시 모듈이 session.js의 직렬화 기능을 사용하며 session.js는 캐시 모듈을 import하지 않는다.

**Tech Stack:** Expo SDK 54, SecureStore, React Context, 기존 request·AsyncStorage와 테스트 로더.

**Spec:** [프로필](../specs/2026-11-07-profile-design.md), [API 대조](../specs/2026-11-07-api-contract-review.md), [공통 계약](2026-11-07-contract-gates.md).

## Global Constraints

- 모바일부터 자동 갱신한다. Web accessToken 저장·수명 정책을 보존하고 새 refreshToken은 현재 탭의 메모리로만 관리한다.
- 기존 accessToken만 있는 저장 세션도 만료까지 사용할 수 있다. 세션 변경·만료·저장 실패가 다른 새 세션을 지우면 안 된다.
- 통계의 미확인 값은 null이며 가짜 프로필·임의의 0·거래 합계로 채우지 않는다. 등급의 기존 ‘미등급’ 처리를 보존한다.
- [총괄 공통 제약](2026-11-07-implementation-roadmap.md)을 적용한다. 단계별 lint·전체 테스트 통과 후 해당 변경만 커밋한다.

## Review Focus

1. 이전 키 저장·refresh 없는 레거시 세션·손상 JSON — A1의 마이그레이션 테스트.
2. 동시 401·회전 중 로그아웃·새 로그인 — A2의 제어 가능한 Promise 테스트.
3. offline 갱신과 서버가 거절한 갱신 — A2의 일시 실패/최종 무효 구분.
4. 늦은 A계정 조회·캐시 쓰기가 B계정에 반영 — A3의 owner/revision 테스트.
5. deep link·운영자 경로를 프로필 검증 전에 여는 경우 — A3의 라우팅 테스트.

### Task 1: A1 — 세션 레코드와 조건부 변경

**Files:** src/services/session.js, src/constants/storageKeys.js, src/services/api/auth/auth.js, tests/session.test.cjs.

**Interfaces:** 기존 saveSession·getAccessToken·clearSession·subscribeSession 호출은 보존한다. 신규 `getSession(): Promise<SessionSnapshot|null>`, `replaceSession(expectedRevision, tokenResponse): Promise<boolean>`, `clearSessionIfCurrent(expectedRevision): Promise<boolean>`, `withCurrentSession(expectedIdentityRevision, storageTask): Promise<result>`와 정리 작업용 `withSessionStorage(storageTask)`를 session.js에 둔다. snapshot은 accessToken·refreshToken|null·expiresAt|null·revision·identityRevision이다. revision은 저장·교체·삭제마다 증가하고 identityRevision은 로그인·삭제·외부 Web 계정 변경에 증가하며 같은 로그인에서 토큰만 회전하면 유지한다. withCurrentSession은 직렬화 큐에서 identityRevision을 검사하고 캐시 I/O만 실행한다. 캐시 삭제도 같은 큐를 사용한다. 다르면 code가 SESSION_CHANGED인 오류로 거절하며 캐시 읽기/쓰기는 이를 각각 null/false로 처리한다.

- [ ] 테스트 `legacy_session_migrates`, `rotated_pair_commits_together`, `stale_revision_cannot_clear`, `web_refresh_is_memory_only`, `expired_refreshable_session_does_not_spin_timer`를 먼저 작성한다. 기존 userToken·haazyTokenExpiresAt을 읽은 경우와 새 레코드 저장 실패를 포함한다.

```js
assert.equal(await session.replaceSession(oldRevision, nextTokens), false);
assert.equal((await session.getSession()).accessToken, "account-b-token");
assert.equal((await session.getSession()).refreshToken, validRefreshToken);
assert.ok([...webStorage.values()].every(value => !String(value).includes(validRefreshToken)));
```

- [ ] `node --test tests/session.test.cjs`로 새 동작이 없는 기존 코드의 실패를 확인한다.
- [ ] STORAGE_KEYS.SESSION에 버전 있는 단일 JSON으로 모바일의 토큰 쌍·만료를 저장한다. legacy 키는 새 레코드 저장 성공 후 정리한다. refreshToken이 있으면 형식을 검증하고, 없으면 legacy 세션으로 처리한다. storageTask 콜백 안에서 session 함수나 네트워크를 재호출하지 않는다. 저장 실패는 실패로 전달하고 새 세션을 보호한다.
- [ ] getAccessToken은 refresh 가능한 모바일 세션의 만료 토큰을 요청 식별용으로 반환할 수 있게 하고, api.js가 만료 토큰을 전송 전에 갱신하도록 A2와 같은 변경 단위에서 연결한다. 이 경우 만료 시각의 0ms 타이머를 반복 예약하지 않고 다음 인증 요청에서 갱신한다. Web·refresh 없는 세션은 기존 만료 정책을 적용한다. 기존 구독자의 token 인자를 보존한다.
- [ ] 집중·전체 검사 후 `refactor: 세션 저장과 변경 경계 정리`로 A2와 함께 기능 가능한 단위로 커밋한다.

### Task 2: A2 — 공통 요청 갱신과 원격 로그아웃

**Files:** src/services/api/api.js, src/services/api/auth/auth.js, src/services/api/mypageApi.js, app/features/mypage/myconfig.js, tests/request.test.cjs, tests/session.test.cjs, tests/fixtures/contracts/auth.openapi.json.

**Interfaces:** request(path, token, options)의 외부 형태를 보존한다. api.js에 `getValidAccessToken(): Promise<string>`를 두고 요청·향후 실시간 연결이 사용한다. 갱신의 공개 POST /auth/user/refresh는 api.js 내부에서 기존 request의 authenticated:false 경로로 실행해 auth.js↔api.js import 순환을 만들지 않는다. logoutUser({refreshToken}, token)은 공개 POST /auth/user/logout을 호출한다. 로그인은 기존처럼 accessToken을 반환하면서 세션에 전체 TokenResponse를 저장한다.

- [ ] 테스트 `concurrent_401_refreshes_once`, `old_refresh_cannot_replace_new_login`, `retry_is_once`, `offline_refresh_keeps_retriable_session`, `logout_sends_real_refresh_without_bearer`를 추가한다. 401/403/네트워크 오류를 서로 다르게 설정한다.

```js
assert.equal(refreshRequests.length, 1);
assert.equal(retriedRequests[0].headers.Authorization, "Bearer rotated-access");
assert.equal(logoutRequest.headers.Authorization, undefined);
assert.equal(JSON.parse(logoutRequest.body).refreshToken, validRefreshToken);
```

- [ ] `node --test tests/request.test.cjs tests/session.test.cjs`로 실패를 확인한다.
- [ ] api.js에서 만료·401에 대한 모바일 갱신을 현재 revision당 한 번 진행하고 원 요청은 한 번만 재시도한다. refresh/logout 공개 요청은 갱신 루프에서 제외한다. 호출자가 준 이전 세션 토큰을 새 계정으로 자동 대체하지 않는다. refresh 정상 응답은 조건부 저장하며, invalid refresh에만 해당 세션을 정리한다. 타임아웃·일시 장애는 원인과 재시도 상태를 전달한다.
- [ ] 로그아웃 시작 후 같은 세션의 새 갱신을 제한하고 이미 실행 중인 갱신과 직렬화해 최신 refreshToken으로 원격 종료를 시도한다. 로컬 정리를 보장하며 네트워크 실패·refreshToken 없는 Web 재로드·legacy 세션은 원격 종료 미확인으로 기록한다. 늦은 갱신 응답은 새 세션에 저장하지 않는다. 현재 탭에서 받은 Web refreshToken은 사용하되 지속 저장·자동 갱신을 추가하지 않는다. 로그인 정보·토큰을 로그에 출력하지 않는다.
- [ ] 집중·전체 검사 후 `fix: 모바일 토큰 갱신과 로그아웃 연동`으로 커밋한다. profile·chat 호출의 기존 token 인자 회귀도 실행한다.

### Task 3: A3 — 기본 프로필 공유·캐시 격리·경로 보호

**Files:** src/providers/CurrentUserProvider.js 신규, src/services/api/mypageApi.js, src/services/userStatsCache.js, app/_layout.js, app/index.js, app/features/(tabs)/mypage.js, app/features/mypage/{myconfig,profile-edit,mypoint,myerrand}.js, src/screens/community/CommunityScreen.js, \_\_tests\_\_/{user-stats-cache,mypage-api,mypage-navigation,mypage-mutations}.test.js, tests/auth-ui.test.cjs.

**Interfaces:** `getMyProfile(token, signal)`은 현재 /me의 기본 프로필과 tier만 반환하고 통계 조회·캐시 쓰기를 제거한다. 실패는 reject한다. `useCurrentUser()`는 status(restoring/authenticated/anonymous)·profile·stats·error·refreshProfile·refreshStats·saveProfile를 제공한다. stats에는 points·heldPoints·errandsCount·postsCount가 있고 미확인은 null이다. 캐시는 `getCachedUserStats(ownerId, identityRevision)`, `setCachedUserStats(ownerId, stats, identityRevision)`, `clearCachedUserStats(ownerId?)`로 계정별 접근한다. 충전 시제품 값은 canonical stats와 별도 previewPointsDelta로 보관하고 `setPreviewPointsDelta(ownerId, delta, identityRevision)`로 갱신한다.

- [ ] `cross_account_cache_isolation`, `late_cache_write_is_rejected`, `legacy_unowned_cache_is_ignored`, `profile_error_is_not_fake_user`, `invalid_profile_cannot_open_cache`, `deep_link_waits_for_identity`를 기존 harness로 작성한다.

```js
expect(await cache.getCachedUserStats(userB.id, revisionB)).not.toMatchObject({
  nickname: "A별명",
});
expect(await staleWrite).toBe(false);
await expect(api.getMyProfile("expired-token")).rejects.toMatchObject({ status: 401 });
```

- [ ] 집중 Jest·auth-ui 테스트의 실패를 확인한다.
- [ ] Provider가 세션 복원·변경마다 /me를 검증한 뒤 사용자 ID로 캐시를 연다. 캐시 owner로 사용하는 id는 양의 안전한 정수여야 하며 누락·잘못된 응답은 프로필 오류로 전달한다. getMyProfile의 샘플 값과 거래 합계·전체 이력 수 집계를 제거한다. 캐시 v2에는 ownerId·updatedAt·통계·previewPointsDelta를 기록하고 기존 소유자 없는 값은 무효화한다. 쓰기/읽기는 withCurrentSession의 storage 전용 경계로 보호한다. session.js→cache import 순환을 만들지 않는다. 캐시 저장 실패가 서버에서 성공한 프로필 수정 자체를 실패로 바꾸지 않도록 한다.
- [ ] 호출부를 한 변경 단위로 새 공유 상태·캐시 인자로 이동한다. 과거 응답은 identityRevision과 대상 ID가 일치할 때만 반영한다. 성공한 프로필 PATCH 응답은 Provider의 saveProfile이 검증 후 공유 상태에 반영한다. 원격 프로필 검증 전에는 다른 계정 캐시를 표시하지 않는다. 통계 G1 전에는 ‘—’와 오류/재시도를 표시하며 API 미지원 값을 0으로 만들어 성공 처리하지 않는다. 시제품 충전 동작은 현재 계정 preview에 반영한다.
- [ ] RootLayout·index는 복원 중 대기하고 인증이 필요한 deep link를 공통 제어한다. 운영자 메뉴·화면은 G1에서 확정한 권한 필드로 제어하고 서버 권한 검사도 유지한다. 구독 해제·컴포넌트 이탈·로그아웃 후 캐시 정리를 검증한다.
- [ ] M1·M2의 테스트 단언을 유지한 채 Provider fixture를 연결하고 전체 검증 후 `refactor: 사용자 상태와 캐시 소유권 통합`으로 커밋한다.
