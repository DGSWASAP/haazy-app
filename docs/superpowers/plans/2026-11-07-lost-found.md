# 분실물 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. CRUD와 사진·완료 계약의 승인 상태를 나눠 실행한다.

**Goal:** 분실글·습득글의 등록·조회·사진·연락·작성자 완료 처리를 포인트 부작용 없이 구현한다.

**Architecture:** 기존 분실물 탭을 목록 진입점으로 사용하고 별도 /lost/items 계약을 담당하는 모듈을 둔다. 기존 게시글 입력·조회 패턴, 채팅과 텍스트 위치 방식을 재사용한다.

**Tech Stack:** Expo SDK 54, 기존 request·Router·ImagePicker·공통 Header/버튼.

**Spec:** [분실물 설계](../specs/2026-11-07-lost-found-design.md), [G3·G5](2026-11-07-contract-gates.md), [공통 정책](2026-11-07-implementation-roadmap.md).

## Global Constraints

- LOST·FOUND 두 유형, 사진·설명·장소·날짜/시각, 기존 채팅 연락, 작성자 ‘찾았어요’/‘반환 완료’를 지원한다.
- 분실물 등록·완료는 포인트를 지급·차감·예약하지 않는다.
- 현재 GET /lost/items는 배열이다. type·categoryId·title·content·location·occurredDate는 작성·수정 필수이고 occurredTime·characteristics는 선택이다.
- 현재 status는 응답에만 있으므로 G5의 완료 operation을 확인하기 전 update body에 임의로 추가하지 않는다.

## Review Focus

1. 날짜·시각 누락/형식과 전체 필드 PATCH — L1.
2. 타인 수정·완료·탈퇴한 작성자 — L1·L2.
3. 사진 업로드 성공 후 게시 실패 — L2.
4. 필터/계정/상세 전환 중 늦은 결과 — L2.
5. 완료에서 포인트 API 호출·중복 완료 — L2.

### Task 1: L1 — 분실물 REST와 계약 테스트

**Files:** src/services/api/lostFound/lostFoundApi.js 신규, tests/lost-found-api.test.cjs 신규, tests/fixtures/contracts/lost-found.openapi.json.

**Interfaces:** `listLostItems(token,signal)`, `getLostItem(id,token,signal)`, `getLostCategories(token,signal)`, `createLostItem(payload,token)`, `updateLostItem(id,payload,token)`, `deleteLostItem(id,token)`. 현재 여섯 operation에 각각 매핑한다. G5 이후 `completeLostItem(id,token)`을 추가한다. payload는 현재 DTO의 필드만 포함하고 수정 필수값도 보존한다.

- [ ] `all_six_lost_operations_match_schema`, `required_fields_survive_patch`, `server_categories_are_used`, `unauthorized_update_rejects`, `empty_list_is_empty`를 작성한다.

```js
assert.equal(createUrl.pathname, "/lost/items");
assert.equal(categoryUrl.pathname, "/lost/items/categories");
assert.equal(updateBody.type, "FOUND");
assert.equal(updateBody.location, "본관 1층");
assert.ok(!Object.hasOwn(updateBody, "status")); // 현재 계약
```

- [ ] 기존 request로 구현하고 서버 ID·오류를 보존한다. 날짜는 YYYY-MM-DD, 시간은 승인한 형식으로 전달한다. 카테고리 ID를 고정하지 않는다.
- [ ] 집중 Node·전체 검사 후 `feat: 분실물 게시글 API 연동`으로 커밋한다.

### Task 2: L2 — 목록·편집·상세·연락·완료

**Files:** app/features/(tabs)/lost-found.js, app/features/lost-found/{detail,write}.js 신규, src/screens/lostFound/{LostFoundScreen,LostItemDetailScreen,LostItemEditorScreen}.js 신규, src/routes/routes.js, \_\_tests\_\_/lost-found-flow.test.js 신규.

**Interfaces:** ROUTES.LOST_FOUND_DETAIL=/features/lost-found/detail, ROUTES.LOST_FOUND_WRITE=/features/lost-found/write. 인자는 id만 전달하며 write에 id가 있으면 기존 글 수정이다. 상세는 C1의 openDirectConversation(authorId,{lostItemId})를 사용한다. 사진·완료는 G3/G5의 승인 계약을 소비한다.

- [ ] `lost_and_found_roundtrip`, `only_author_can_complete`, `contact_opens_correct_author`, `failed_upload_preserves_form`, `completion_has_no_points_effect`를 작성한다.

```js
expect(savedItem.type).toBe("LOST");
expect(savedItem.location).toBe("본관 3층 302호 앞");
expect(displayStatus).toBe("찾았어요");
expect(pointMutations).toHaveLength(0);
expect(visibleUserId).toBe(currentTargetUserId);
```

- [ ] 목록·유형·상태 표시, 전체 배열 조회에 맞는 필터, 상세와 기존 입력 스타일을 구현한다. 닉네임·기본 이미지·삭제된 사용자 표시를 공통 정책으로 적용한다.
- [ ] 등록/수정은 현재 필수 필드와 길이·입력 오류를 안내한다. 사진 부분 성공은 재사용·정리하고 실패 시 작성 내용을 보존한다. 미등록 사진·시각도 승인 계약에 맞춰 처리한다.
- [ ] G5의 상태 변경을 연결하고 성공 후 목록을 갱신한다. 완료 후 연락/재개·탈퇴 작성자 글 처리 규칙은 승인 기록을 따른다. 신고·차단은 R2를 사용한다. 늦은 결과와 이탈 cleanup을 검증한다.
- [ ] API·UI·라우팅·전체 검사 후 CRUD UI와 사진·완료의 기능 가능한 단위로 나눠 커밋한다.
