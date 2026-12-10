# 실제 회원 탈퇴 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. D2의 보관 정책이 미정이므로 실제 삭제·보관 처리 승인 전에는 파괴적인 실행을 하지 않는다.

**Goal:** 본인 확인·미처리 의무 검사·동의한 포인트 소멸·개인정보 삭제·공동 기록 유지·모든 세션 정리를 실제 서버 탈퇴로 연결한다.

**Architecture:** 서버가 eligibility와 최종 처리의 상태·버전을 다시 검사하고 탈퇴·포인트 소멸을 한 번 확정한다. 앱은 서버 확정 결과로 현재 계정의 세션·캐시·기기 상태를 정리한다. 관리자 사용자 삭제와 구분된 본인 계약을 사용한다.

**Tech Stack:** Expo SDK 54, 기존 request·session·Provider·캐시·푸시 서비스와 승인된 서버 탈퇴 계약.

**Spec:** [탈퇴 정책](../specs/2026-11-07-account-withdrawal-design.md), [G9·D2·D4](2026-11-07-contract-gates.md), [공통 제약](2026-11-07-implementation-roadmap.md).

## Global Constraints

- 진행 중 심부름·운영자 검토·정산 대기를 해결한 뒤 최종 탈퇴한다. 모집 중 글 정리 방식은 D4로 확정한다.
- 잔여 포인트의 금액·소멸 결과를 명시하고 동의받는다. 유료 충전/환전 도입 이후 정책은 별도다.
- 프로필·로그인 정보는 삭제, 공동 게시글·댓글·대화 작성자는 ‘탈퇴한 사용자’, 거래·신고는 필요한 최소 범위 접근 제한이다.
- 동일 학교 이메일 가입 혜택의 최소 중복 정보는 목적·기간을 고지하고 보관한다. D2의 정확한 항목·기간·삭제 절차는 현재 미정이다.

## Review Focus

1. eligibility 후 새 매칭·보상·검토 발생 — W1.
2. 동의 잔액과 실행 시 잔액 불일치 — W1.
3. 타임아웃·재시도·중간 단계 프로세스 종료 — W1.
4. A탈퇴 응답이 B로그인 세션/캐시 삭제 — W2.
5. 과거 기록·모든 기기·이전 알림에서 개인정보·권한 잔존 — W1·W2.

### W1 — 서버 탈퇴 계약·삭제/보관·결과 확인

**Files:** G9 승인 기록, tests/fixtures/contracts/withdrawal.openapi.json, tests/withdrawal-contract.test.cjs 신규. 백엔드 소스 위치·통합 테스트 실행법은 인계 시 기록한다.

**Interfaces:** `getWithdrawalEligibility(token,signal)`은 allowed·blockingItems·balance·policyVersion·revision을 반환한다. `withdrawAccount({reauthProof,consent:{pointAmount,policyVersion},requestId,expectedRevision},token)`과 `getWithdrawalResult(requestId,proof)`의 실제 요청·응답·확인 권한은 G9에서 확정한다. 본인 재인증 방식도 기존 비밀번호/인증 계약에 맞춘다.

- [ ] `active_obligation_blocks_withdrawal`, `consent_balance_changed_requires_reconfirm`, `repeat_withdrawal_burns_once`, `old_jwt_is_rejected_on_all_devices`, `shared_records_keep_deleted_author_label` 서버 시나리오와 계약 fixture를 작성한다.

```js
assert.equal(activeErrandEligibility.allowed, false);
assert.equal(changedBalanceResult.code, "RECONFIRM_REQUIRED"); // 실제 code는 승인 계약에 고정
assert.equal(pointBurnRecords.filter(r => r.requestId === requestId).length, 1);
assert.equal(publicProfileAfterWithdrawal.accessible, false);
```

- [ ] D2에서 필드별 삭제·접근·기간·만료 후 제거·본문 개인정보 요청 처리와 중복 혜택 확인의 목적을 승인받는다. 연락처를 지운 표시만으로 본문 삭제까지 완료했다고 표시하지 않는다.
- [ ] 서버는 최종 처리 시 새 의무·잔액을 다시 확인하고 포인트 소멸·탈퇴 상태를 원자적으로 확정한다. 여러 저장소 정리가 필요하면 재시도 가능한 처리 상태와 최종 완료 조건을 제공한다.
- [ ] 모든 기기의 세션/푸시 등록·새 JWT 사용을 무효화하고 과거 공동 기록의 참조를 보존한다. 결과 조회는 필요한 증명으로 제한한다. 임의 requestId로 탈퇴 정보를 열람할 수 없어야 한다.
- [ ] 서버 중단·경합·재시도·삭제/보관 검증 증거를 인계받고 `node --test tests/withdrawal-contract.test.cjs`를 통과시킨다. 이 단계의 실제 삭제는 테스트 전용 계정으로만 실행한다.

### W2 — 본인 탈퇴 화면과 계정별 정리

**Files:** src/services/api/mypageApi.js, app/features/mypage/myconfig.js, app/features/mypage/withdrawal.js 신규, src/screens/mypage/WithdrawalScreen.js 신규, src/routes/routes.js, CurrentUserProvider.js, session.js, userStatsCache.js, notifications.native.js, \_\_tests\_\_/withdrawal-ui.test.js 신규.

**Interfaces:** ROUTES.WITHDRAWAL=/features/mypage/withdrawal. W1의 검증된 eligibility·정책 버전·금액·재인증 증명을 소비한다. requestId를 재시도와 연결하고 세션 정리는 요청 당시 revision 기준으로 한다.

- [ ] `blocking_items_link_to_resolution`, `no_consent_no_delete`, `timeout_is_not_success`, `late_response_does_not_clear_b_session`, `confirmed_withdrawal_clears_owner_cache`를 작성한다.

```js
expect(deleteRequestsBeforeConsent).toHaveLength(0);
expect(unconfirmedSuccessNotice).toBe(false);
expect((await session.getSession()).accessToken).toBe("account-b-token");
expect(await cache.getCachedUserStats(userA.id, revisionA)).toBeNull();
```

- [ ] 기존 ‘탈퇴 문의 접수’ 안내를 실제 화면으로 연결한다. 미처리 건·소멸 금액·삭제/보관 내용·동의를 표시하고 본인 확인 후 요청한다. 타임아웃·401만으로 성공을 안내하지 않고 승인한 결과 확인 경로를 사용한다.
- [ ] 서버가 확정한 후에만 해당 계정의 로컬 세션·캐시·알림을 정리하고 로그인으로 이동한다. 다른 계정으로 바뀌었으면 새 상태를 보존한다. 탈퇴 사용자 프로필·게시글·채팅·분실물 진입은 공통 정책으로 처리한다.
- [ ] 전체 검사와 테스트 계정의 실제 탈퇴/다른 기기 거절 증거 후 `feat: 실제 회원 탈퇴와 데이터 정리 연동`으로 커밋한다.
