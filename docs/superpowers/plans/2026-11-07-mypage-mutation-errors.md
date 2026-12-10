# 마이페이지 저장·삭제 실패 처리 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. 이 계획은 현재 세션에서 직접 구현하는 Native 방식을 추천한다.

**Goal:** 프로필 수정과 게시글 삭제가 서버에서 실패했을 때 성공 안내·화면 변경이 발생하는 문제를 수정한다.

**Architecture:** 기존 화면의 비동기 처리와 공통 API 함수를 재사용한다. 서버 요청이 정상 완료된 뒤에만 성공 안내와 삭제 결과를 반영하며, 실패하면 입력·목록·선택 상태를 유지한다. 새 서비스·상태 관리 라이브러리를 추가하지 않는다.

**Tech Stack:** Expo SDK 54, React 19, JavaScript, Expo Router, Jest, react-test-renderer, 기존 createLoader.

**Spec:** [전체 개선 설계](../specs/2026-11-07-development-improvements-design.md)의 점검 이슈 2와 [API 계약 대조](../specs/2026-11-07-api-contract-review.md).

## Global Constraints

- 코드 수정 전에 https://docs.expo.dev/versions/v54.0.0/ 문서를 확인한다. 이미 읽은 같은 버전 문서는 재사용한다.
- 서버가 지원하는 기존 PATCH /api/users/me와 DELETE /community/posts/{id} 계약을 사용한다.
- 사용자 합의의 아바타·자기소개 저장, 포인트 정산, 공개 프로필 등은 각각의 서버 계약 확정 후 별도 계획으로 구현한다. 이 단계의 완료 범위는 두 기존 동작의 실패 처리다.
- 기존 프로필 수정·삭제 API의 함수 인자와 반환값을 보존한다. 가짜 서버 성공·운영용 샘플 데이터·추정한 endpoint를 추가하지 않는다.
- 기존 작업 중인 myconfig.js·mypageApi.js의 등급 처리와 ErrandsScreen 리팩토링을 보존한다. 이번 커밋에는 이 계획의 파일만 선택해 포함한다.
- 각 커밋을 스테이징하기 전에 lint·전체 Jest·test:api를 통과시킨다. 커밋 메시지는 한국어로 작성한다.

## Review Focus

1. 프로필 저장의 500·네트워크 실패에서 사용자가 입력한 닉네임·자기소개가 유지되고 성공 확인 콜백이 생성되지 않는다. Task 1에서 검증한다.
2. 저장 요청 대기 중에는 완료 안내가 없고 기존 저장 버튼의 중복 입력 제한이 작동하며, 실패 후 다시 저장할 수 있다. Task 1에서 검증한다.
3. 삭제 요청의 401·403과 토큰 없음에서 항목·열린 상세 상태가 유지되고 삭제 성공 안내가 없다. Task 2에서 검증한다.
4. 삭제 요청 대기 중에는 항목을 유지하고, 204 응답처럼 반환 본문이 없어도 성공 후 대상 항목 하나만 제거한다. Task 2에서 검증한다.
5. Native 삭제 취소와 Web 확인 거절에서는 삭제 요청이 발생하지 않는다. Task 2에서 검증한다.

---

## 파일과 책임

| 파일                                 | 작업과 책임                                        |
| ------------------------------------ | -------------------------------------------------- |
| app/features/mypage/profile-edit.js  | handleSave의 실패 안내와 입력 유지                 |
| app/features/mypage/mypost.js        | doDelete의 요청 실패 전파와 서버 성공 후 상태 반영 |
| `__tests__/mypage-mutations.test.js` | 두 화면을 실제 렌더링하는 신규 회귀 테스트         |
| tests/helpers/load-module.cjs        | 기존 로더를 그대로 소비                            |

기존 getMyProfile의 가짜 조회 데이터·통계·캐시 문제는 별도 작업이다. 테스트는 이 계획의 저장·삭제 결과를 분리해 검증하기 위해 초기 조회를 유효한 사용자·게시글 응답으로 고정한다.

### Task 1: M1 — 프로필 저장 실패 안내

**Files**

- Modify app/features/mypage/profile-edit.js의 handleSave, 저장 처리 함수
- Create `__tests__/mypage-mutations.test.js`의 프로필 저장 describe

**Interfaces**

- 최초 수정은 기존 `updateProfile`·세션을 사용했으며 A3 이후에는 `useCurrentUser().saveProfile({nickname})`가 검증된 로그인과 저장 응답을 소유한다. 기본 프로필·캐시 책임을 이 화면에 다시 추가하지 않는다.
- Produces 기존 default export ProfileEdit와 저장 버튼 accessibilityLabel ‘프로필 저장하기’를 보존한다. API 거절은 ‘저장 실패’와 ‘프로필 저장에 실패했습니다. 다시 시도해주세요.’로 안내한다.
- 테스트 전용 `mountProfileEditor({ updateProfile, token = "token-a" })`는 `{ renderer, alerts, router }`를 반환한다. createLoader·create·act를 사용한다. 초기 getMyProfile 응답은 이름 ‘테스트 사용자’, 닉네임 ‘원래별명’, 이메일 ‘student@school.example’이며 initialBio는 ‘기존 소개’다. alerts는 Alert.alert spy, router는 back·navigate·canGoBack mock이다.

- [x] **Step 1 — 회귀 테스트 작성.** react-native 요소와 아이콘·SafeAreaView를 기존 mypage-navigation.test.js 방식으로 mock한다. 닉네임 입력은 placeholder ‘닉네임 입력’, 저장은 accessibilityLabel로 찾는다. 다음 테스트와 단언을 작성한다.

```js
// profile_rejection_preserves_draft
// updateProfile이 Error("서버 오류")로 거절하도록 하고 닉네임을 ‘새별명’으로 수정해 저장한다.
expect(alerts).toHaveBeenCalledWith("저장 실패", "프로필 저장에 실패했습니다. 다시 시도해주세요.");
expect(renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.value).toBe("새별명");
expect(
  renderer.root.findByProps({ placeholder: "나를 소개하는 한 줄을 적어주세요." }).props.value
).toBe("기존 소개");
expect(router.back).not.toHaveBeenCalled();
expect(router.navigate).not.toHaveBeenCalled();
expect(alerts.mock.calls.some(([title]) => title === "저장 완료")).toBe(false);

// profile_pending_then_network_failure_restores_save_button
// 제어 가능한 Promise로 저장을 대기시키고 이후 네트워크 오류로 거절한다.
// 대기 중 disabled === true, alerts 호출 없음. 거절 후 disabled === false와 위 오류 안내.

// profile_success_navigates_only_after_confirmation
// 저장 성공 후 기존 ‘저장 완료’ 대화상자의 ‘확인’을 누를 때 back이 한 번 호출된다.
// canGoBack === false일 때는 ROUTES.MY_PAGE로 navigate한다.
```

- [x] **Step 2 — 실패 재현.** `npm test -- --runInBand __tests__/mypage-mutations.test.js -t profile`을 실행한다. 기존 코드가 거절에도 ‘저장 완료’를 안내하기 때문에 실패해야 한다.
- [x] **Step 3 — handleSave 수정.** catch에서 성공 대화상자·라우팅 콜백 생성을 제거하고 위 실패 안내를 표시한다. finally의 saving 해제, 기존 성공 처리와 폼 상태를 보존한다. 이 작업에서 입력 검증·프로필 API payload·미연결 필드를 함께 변경하지 않는다.
- [x] **Step 4 — 검증.** 위 집중 테스트 후 `npm run lint -- --no-cache`, `npm test -- --runInBand`, `npm run test:api`를 실행한다. 모두 성공해야 한다. 새 테스트를 지우거나 실패를 성공으로 바꾸는 mock으로 우회하지 않는다.
- [x] **Step 5 — 커밋.** 이 화면과 신규 테스트 파일만 선택해 스테이징하고 `fix: 프로필 저장 실패 안내 수정`으로 커밋한다.

2026-11-08 추가 검증: 같은 tick 중복 저장·대기 중 입력 변경·unmount 이후 성공/실패 알림·기존 성공 확인 콜백의 이동을 재현하고 수정했다. `profile_same_tick_save_is_sent_once_and_locks_draft`, `profile_late_result_after_unmount_does_not_alert`, `profile_old_success_confirmation_cannot_navigate_after_unmount`를 포함해 M1 집중 12개가 통과한다. 이후 focus별 식별값도 캡처해 blur/refocus 뒤 이전 응답·확인 콜백을 무효화한다. 실제 native 이벤트 전달은 기기 통합 검증이 필요하다.

### Task 2: M2 — 서버 성공 기준 게시글 삭제

**Files**

- Modify app/features/mypage/mypost.js의 handleDeletePost·doDelete, 삭제 처리 함수
- Modify `__tests__/mypage-mutations.test.js`에 삭제 describe 추가

**Interfaces**

- Consumes 기존 `deletePost(postId, token): Promise<null|undefined>`와 `getAccessToken()`.
- Produces 기존 MyPost export와 삭제 확인 UI를 보존한다. 항목 제거·선택 해제·‘삭제 완료’는 deletePost의 정상 완료 이후에 실행한다. 실패 안내는 기존 ‘오류’·‘게시글 삭제에 실패했습니다.’를 사용한다.
- 테스트 전용 `mountMyPosts({ deletePost, token = "token-a", platform = "ios", confirm = () => true })`는 `{ renderer, alerts, router }`를 반환한다. getMyPosts는 post-1·post-2 두 글을 반환한다. mock FlatList는 data·renderItem을 통해 두 항목과 버튼을 렌더링한다. Web은 createLoader의 globals로 window.confirm을 제공한다.

- [x] **Step 1 — 회귀 테스트 작성.** 공개 UI로 첫 글 상세를 열고 ‘게시글 삭제’ 버튼을 누른다. Native 확인은 Alert의 ‘삭제’ onPress, Web 확인은 window.confirm으로 처리한다. 다음 테스트를 추가한다.

```js
// post_delete_rejection_keeps_row_and_selection
// deletePost가 401·403 오류로 거절하는 경우를 각각 실행하고 아래 결과를 확인한다.
expect(renderer.root.findByType("FlatList").props.data.map(post => post.id)).toEqual([
  "post-1",
  "post-2",
]);
expect(renderer.root.findByType("Modal").props.visible).toBe(true);
expect(alerts).toHaveBeenCalledWith("오류", "게시글 삭제에 실패했습니다.");
expect(alerts.mock.calls.some(([title]) => title === "삭제 완료")).toBe(false);

// post_delete_without_session_keeps_row
// token === null이고 API mock이 인증 오류로 거절하는 경우에도 목록이 유지된다.
// API mock의 정상 완료 없이 ‘삭제 완료’가 표시되면 실패다.

// post_delete_pending_then_204_removes_only_target
// 제어 가능한 Promise의 대기 중 두 글 유지·완료 안내 없음.
// undefined로 resolve한 뒤 아래 결과를 확인한다.
expect(renderer.root.findByType("FlatList").props.data.map(post => post.id)).toEqual(["post-2"]);
expect(renderer.root.findByType("Modal").props.visible).toBe(false);
expect(alerts).toHaveBeenCalledWith("삭제 완료", "게시글이 삭제되었습니다.");

// post_delete_cancelled_does_not_request
// Native ‘취소’와 Web confirm === false 각각 deletePost 호출 0회와 두 항목 유지를 확인한다.
```

- [x] **Step 2 — 실패 재현.** `npm test -- --runInBand __tests__/mypage-mutations.test.js -t post_delete`를 실행한다. 기존 중첩 catch와 토큰 없음 분기가 실패 후에도 항목을 지우므로 실패해야 한다.
- [x] **Step 3 — doDelete 수정.** 요청 오류를 삼키는 중첩 catch와 요청을 생략한 뒤 성공 처리하는 분기를 제거한다. deletePost를 await하고 공통 API의 인증·오류 처리를 사용한다. 정상 완료 후에만 항목과 해당 선택 상태를 변경한다. 실패 시 상태를 보존한다. 취소 처리와 기존 확인 UI를 보존한다.
- [x] **Step 4 — 검증.** 집중 테스트와 Task 1 회귀 테스트를 실행한 뒤 lint·전체 Jest·test:api를 통과시킨다. 204의 빈 결과를 실패로 취급하지 않는지 함께 확인한다.
- [x] **Step 5 — 커밋.** 게시글 화면과 이번 테스트 변경만 선택해 스테이징하고 `fix: 게시글 삭제 실패 처리 수정`으로 커밋한다.

## 실행 전·최종 확인

- [x] 실행 전에 현재 변경 내역과 기존 lint·Jest·API 테스트 결과를 기록한다. 기존 변경에서 발생한 실패와 새 회귀를 구분한다.
- [x] 테스트에 성공·실패·대기·취소가 모두 포함되고 실제 화면의 입력·버튼을 통해 실행되는지 확인한다. 새로운 의존성과 전용 production 테스트 인터페이스를 추가하지 않는다.
- [ ] PR을 생성할 때는 docs/git-workflow.md에 따라 Expo 호환성·전체 플랫폼 export와 필요한 UI 증거까지 준비한다. 서버 실데이터 삭제·실제 계정 요청은 이 단위 테스트에 사용하지 않는다.
- [x] 결과에는 수정 파일, 통과한 검사, 아직 별도 단계에 남은 API·캐시·프로필 저장 항목을 명시한다.

## 다음 계획으로 넘길 조건

기본 프로필 조회·캐시 격리·내 글 필터링·요청 경합 수정은 현재 계약과 호출부를 기준으로 별도 계획을 작성한다. refreshToken·갱신·로그아웃은 웹 보관 정책과 계정 전환 원자성을 포함해 별도로 설계한다. 신규 정산·푸시·신고·탈퇴와 사진·완료 전송은 API 계약·운영 정책 확정 후 각각의 계획으로 분리한다.
