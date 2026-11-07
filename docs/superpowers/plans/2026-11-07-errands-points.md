# 심부름·포인트 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. E1의 서버 계약·동시성 증거 이후 금전성 상태 변경을 연결한다.

**Goal:** 가입 혜택, 포인트 확보·전액 이전, 신청·선정·완료·취소·운영자 검토와 텍스트 위치·사진을 일관되게 구현한다.

**Architecture:** 서버가 잔액·예약·원장·심부름 상태를 원자적으로 처리한다. 기존 errandApi·mypageApi를 확장하고 화면은 서버 결과와 세션의 검증된 사용자 ID를 소비한다. 시제품 충전은 실제 서버 잔액·정산과 구분한다.

**Tech Stack:** Expo SDK 54, 기존 request·ImagePicker·FlatList·Router, 서버의 승인된 트랜잭션·작업 큐, Jest·계약/서버 통합 테스트.

**Spec:** [심부름 정책](../specs/2026-11-07-errand-points-design.md), [계약 G2·G3/D3~D5](2026-11-07-contract-gates.md), [공통 제약](2026-11-07-implementation-roadmap.md).

## Global Constraints

- 가입 혜택은 100P 한 번이며 동일 학교 이메일 재가입·요청 재시도로 추가 발행하지 않는다. 기존 계정은 미지급 확인 후 기존 잔액에 추가한다.
- 수행자 완료 요청→요청자 확인→전액 지급, 완료 요청 후 48시간 미응답→운영자 검토다.
- 검토 이관 후에는 운영자만 정산을 확정하고 당사자는 의견을 제출한다. 같은 대기 요청의 중복 제출은 최초 서버 시각과 48시간 기한을 유지한다.
- 즉시 취소는 선정 전만 허용한다. 선정 후에는 상호 동의·이견 검토를 적용한다. 취소 요청도 48시간 미응답이면 운영자 검토로 넘기며 보상액을 계속 보관한다.
- 물건값은 별도 정산하며 현재 price의 원 표기는 서버와 P로 맞춘다. 현재 0 이상 정수 입력 계약의 변경도 G2에서 정한다.
- 코드의 기본 requesterId·categoryId를 실제 사용자·메타데이터로 대체하되 카테고리 ID를 임의 추정하지 않는다.

## Review Focus

1. 등록·선정·완료·취소가 동시에 발생 — E1·E3의 단일 정산 증거.
2. 페이징 일부 거래를 합산하거나 시제품 잔액으로 실제 지출 — E4.
3. 수행자 ID 존재만으로 본인의 역할 판정 — E2.
4. 사진 업로드/등록 부분 성공·늦은 목록 응답 — E2.
5. 48시간 작업 재실행·가입 재시도·기존 계정 소급 지급 — E1·E3.

### Task 1: E1 — 서버 잔액·예약·원장·가입 혜택

**Files:** G2 승인 기록, tests/fixtures/contracts/errands.openapi.json, tests/points-contract.test.cjs 신규. 서버 소스 경로는 백엔드 인계 시 확정한다.

**Interfaces:** 승인할 잔액은 balance(총 보유)·held(지급 대기)·available(balance-held)다. 거래 amount는 보유 잔액 변동이며 예약은 별도 기록으로 구분하는 설계를 제안한다. 서버가 다른 원장 모델을 선택하면 G2에서 동일 불변 조건을 입증한 계약을 고정한다. client 함수는 `getMyPointBalance(token,signal)`, 아래 E2/E3의 operation을 소비한다.

- [ ] 서버 테스트 `reserve_cannot_overdraw`, `settlement_is_once`, `cancel_releases_hold_once`, `signup_grant_is_once_per_verified_email`, `backfill_preserves_existing_balance`를 요청하고 같은 예시를 계약 테스트에 고정한다.

```js
assert.deepEqual(afterReserve, { balance: 100, held: 30, available: 70 });
assert.deepEqual(afterSettlement, { requester: 70, performer: 130, held: 0 });
assert.deepEqual(afterCancellation, { requester: 100, performer: 100, held: 0 });
assert.equal(backfilledBalance, 130); // 미지급이 확인된 기존 잔액 30P
assert.equal(repeatedGrantCount, 1);
```

- [ ] G2에서 확보와 생성, 지급과 완료, 반환과 취소를 각각 원자적으로 확정한다. 사용자/심부름 잠금·유일성·요청 식별로 한 terminal 결과만 기록한다. 이관 중에는 held를 유지한다.
- [ ] 가입 지급과 소급 지급은 동일 중복 이력을 사용한다. 새 테이블에 이력이 없다는 이유만으로 과거 미지급을 추정하지 않는다. D2의 최소 식별 정보·기간, D4의 과거 확인 자료를 승인받는다.
- [ ] 백엔드 통합 테스트·실패 롤백·경합 로그와 승인 OpenAPI를 인계받은 뒤 `node --test tests/points-contract.test.cjs`를 통과시킨다. 서버 증거 없이 금융 처리 구현 완료로 기록하지 않는다.

### Task 2: E2 — CRUD·신청·선정·사진·위치·목록

**Files:** src/services/api/errand/errandApi.js, app/features/(tabs)/{errands,errands-write,errand-detail}.js, app/features/mypage/myerrand.js, src/routes/routes.js, src/screens/errand/ErrandsScreen.js의 실제 참조 부분, \_\_tests\_\_/errands-flow.test.js 신규, tests/api.test.cjs.

**Interfaces:** 기존 listErrands·getErrand·createErrand·updateErrand·deleteErrand를 보존한다. G2에 맞춰 `applyForErrand(id,token)`, `withdrawApplication(id,applicationId,token)`, `listApplicants(id,token,signal)`, `selectPerformer(id,applicationId,token)`를 추가한다. 서버가 신청자 ID를 결정한다. 미선정자의 신청 철회와 요청자의 글 취소는 별도 동작이다.

- [ ] `creator_comes_from_jwt`, `role_compares_current_user_id`, `detail_uses_id_param`, `late_page_is_ignored`, `photos_and_location_roundtrip` 테스트를 작성한다.

```js
expect(createBody).not.toHaveProperty("requesterId");
expect(detailNavigation).toEqual({ pathname: ROUTES.ERRAND_DETAIL, params: { id: "15" } });
expect(performedItems.every(item => item.performerId === me.id)).toBe(true);
expect(storedPhotos).toHaveLength(selectedPhotos.length);
```

- [ ] 기존 계약으로 고정 requesterId 제거와 상세 ROUTES.ERRAND_DETAIL/id 연결을 먼저 수정한다. 본인 이력은 요청자/수행자를 현재 ID와 비교한다. 서버 상태를 임의 기본 IN_PROGRESS로 대체하지 않는다.
- [ ] G2·G3 이후 신청자 목록·한 명 선정·선정 전 채팅 문의(C1)를 연결한다. 모집 중 작성자만 수정하고 PATCH의 필수 필드·content 생략 의미를 지킨다. 보상 변경 시 서버가 예약 차액과 부족 잔액을 함께 검사한다.
- [ ] 사진 선택(기존 최대 10개)은 승인한 업로드 한도와 일치시키고 파일 참조를 게시물에 연결한다. 업로드 실패 시 입력 보존·재사용·고아 파일 정리 계약을 따른다. 텍스트 위치의 미변경/비우기와 기존 위치 없는 글을 처리한다.
- [ ] 목록·내 이력은 페이지 메타데이터를 보존하고 focus cleanup을 반환한다. 검색·탭·필터·페이지별 요청 순서를 검사한다. 전체 검사 후 CRUD/라우팅과 매칭·첨부를 독립 PR로 나눠 커밋한다.

### Task 3: E3 — 완료·취소·48시간 검토·운영자 판정

**Files:** errandApi.js, errand-detail.js, myerrand.js, app/features/mypage/admin.js, src/services/api/admin/adminApi.js, \_\_tests\_\_/errand-lifecycle.test.js 신규, tests/points-contract.test.cjs.

**Interfaces:** G2에 맞춘 `requestErrandCompletion(id,token)`, `confirmErrandCompletion(id,token)`, `cancelUnmatchedErrand(id,token)`, `requestErrandCancellation(id,token)`, `respondErrandCancellation(id,decision,token)`, `resolveErrandReview(id,{decision,reason},token)`과 당사자 의견 제출 인터페이스를 연결한다. 의견의 요청·응답·열람 범위는 G2 계약으로 확정하며 endpoint를 추측하지 않는다. decision은 승인 계약의 enum을 사용한다. 서버 revision/409로 오래된 작업을 거절한다.

- [ ] `only_selected_performer_requests_completion`, `requester_confirms`, `pre_match_cancel_refunds`, `matched_cancel_requires_both`, `cancel_timeout_creates_one_review_at_48h`, `timeout_and_confirmation_race_once`, `only_operator_finalizes_after_review`, `party_opinion_does_not_settle`, `duplicate_request_preserves_first_deadline`를 작성한다.

```js
expect(before48Hours.reviewCreated).toBe(false);
expect(at48Hours.reviewCreated).toBe(true);
expect(repeatedJob.reviewCount).toBe(1);
expect(concurrentFinalizations).toHaveLength(1);
expect(matchedUnilateralCancellation.status).toBe(409);
expect(duplicateRequest.requestedAt).toBe(firstRequest.requestedAt);
expect(duplicateRequest.deadline).toBe(firstRequest.deadline);
expect(reviewAfterPartyOpinion.status).toBe(reviewBeforeOpinion.status);
// 검토 이관 후 당사자 확정은 서버 계약의 권한/상태 오류로 거절한다.
```

- [ ] 서버 시각과 상태를 기준으로 완료 요청·선정 후 취소 요청 시점을 각각 보존하고 48시간 이관 작업을 실행한다. 승인과 이관, 취소와 선정, 지급과 반환이 경합해도 terminal 정산은 한 번이다. 이관 시 포인트를 자동 지급/반환하지 않는다. 같은 대기 요청의 중복 제출은 최초 시각·기한을 갱신하지 않고 기존 요청 상태를 유지한다.
- [ ] 화면은 역할별 허용 버튼과 pending·실패·확정 결과를 표시한다. 선정 후 취소 거절/이견은 검토로 연결한다. 취소 요청 후 48시간 미응답 시 운영자 검토를 표시한다. 검토 이관 후에는 당사자에게 완료/취소 확정 대신 의견 제출을 제공하고 운영자 판정 상태를 표시한다. 의견 저장 실패는 입력을 유지한다.
- [ ] 운영자 큐·판정은 신뢰할 서버 권한으로 제한한다. 검토 이관 후 당사자의 직접 API 정산도 거절하고, 의견 제출로 상태·보관액·최초 기한이 바뀌지 않는지 검증한다. 판정의 사유·처리 이력을 기록한다. 차단 중에도 필수 버튼·상태 안내를 제공한다. 서버 시나리오·UI 회귀·전체 검사 후 커밋한다.

### Task 4: E4 — 실제 잔액·거래 내역과 충전 시제품

**Files:** src/services/api/mypageApi.js, src/services/userStatsCache.js, src/providers/CurrentUserProvider.js, app/features/mypage/mypoint.js, app/features/(tabs)/mypage.js, \_\_tests\_\_/points-screen.test.js 신규.

**Interfaces:** `getMyPointBalance(token,signal)`과 `listMyPointTransactions({page,size},token,signal): Promise<Page<Transaction>>`를 G2에서 연결한다. 기존 getMyPointTransactions/getPointHistory 배열 소비자는 이 변경 단위에서 이전하거나 호환 alias를 유지한다. 실제 balance·held와 로컬 previewPointsDelta를 구분한다.

- [ ] `history_failure_does_not_crash`, `balance_is_not_first_page_sum`, `page_two_appends_once`, `preview_charge_does_not_credit_server`, `account_change_clears_preview`를 작성한다.

```js
expect(displayedServerBalance).toBe(balanceResponse.available);
expect(serverCreditRequests).toHaveLength(0); // 시제품 충전
expect(actualSpendingEligibility).toBe(serverBalance.available);
expect(transactions).toEqual([]); // 실제 빈 내역. 실패는 별도 오류 상태
```

- [ ] API catch의 undefined와 가짜 거래/날짜를 제거하고 로딩·빈 목록·오류·재시도를 분리한다. 날짜는 서버 값으로 표시한다. 실제 잔액은 전체 거래 일부 합산으로 계산하지 않는다.
- [ ] 기존 충전 시제품 버튼·입력·로컬 증감은 계정별 preview에 보존한다. D5에서 확인한 표기와 보관으로 실제 서버 자격과 혼용을 막는다. 실제 출금 계약이 없으면 송금 성공 문구·로컬 출금 확정을 준비 중 처리로 바꾸는 제안을 D5 승인 후 적용한다.
- [ ] 실제 거래 성공 후 서버 balance·거래 목록·프로필 stats를 갱신한다. 전체 검사 후 `fix: 포인트 잔액과 거래 내역 정합성 개선`으로 커밋한다.

### Task 5: E5 — 랜덤 매칭 후속 설명 반영

**Files:** 사용자 설명 후 errands 화면·errandApi·\_\_tests\_\_/errand-random-matching.test.js를 기존 일반 매칭 소유 계층에서 확장한다.

**Interfaces:** D7에서 후보 선택·요청자 승인과의 관계·매칭 확정 operation을 고정한다. 현재 단계에서 임의 랜덤 선택을 확정 매칭으로 만들지 않는다.

- [ ] 사용자 UI/UX 설명을 기록하고 G2의 적격 조건·정원·차단·동시 선정·취소 규칙을 그대로 적용하는 계약을 승인받는다.
- [ ] `no_eligible_candidate_is_empty_result`, `one_performer_wins`, `blocked_pair_not_selected`, `no_duplicate_reservation` 테스트를 작성한다.
- [ ] 승인한 기존 화면과 매칭 operation만 확장하고 일반 매칭 회귀·경합 검증을 통과시킨다. 이 작업은 설명 수신 이후 별도 PR로 진행한다.
