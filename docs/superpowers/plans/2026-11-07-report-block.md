# 신고·차단 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. G8의 권한·차단 효과와 D2/D6의 보관·조치 정책을 먼저 확정한다.

**Goal:** 실제 신고 접수·운영자 검토와 서버 차단·해제·목록을 연결하며 진행 중인 심부름의 필수 처리를 보장한다.

**Architecture:** moderation API 모듈이 접수·차단 계약을 소유한다. 프로필·게시글·분실물·채팅의 진입점에서 공용 신고/차단 동작을 호출하고, 운영자 화면은 기존 관리자 경로에 검토 목록을 연결한다.

**Tech Stack:** Expo SDK 54, 기존 request·SubPageHeader·Modal·세션 권한·서버 moderation 계약.

**Spec:** [신고·차단 정책](../specs/2026-11-07-report-block-design.md), [G8](2026-11-07-contract-gates.md), [공통 정책](2026-11-07-implementation-roadmap.md).

## Global Constraints

- 신고자·대상 접근·대화 참여·운영자 권한은 서버가 검증한다. 신고 횟수만으로 자동 제재하지 않는 제안을 G8에서 확정한다.
- 차단은 새 메시지·신규 매칭에 적용하고 기존 심부름의 완료·취소·정산 경로를 보장한다.
- 신고 접수와 차단은 별도 동작이며 함께 차단할지는 사용자가 선택한다. 결과는 서버 성공 후 표시한다.

## Review Focus

1. 비참여자의 대화 신고 증빙 접근 — R1.
2. ordinary 사용자의 운영자 API 진입 — R1.
3. 차단과 이미 진행 중인 메시지/선정/푸시 경합 — R2.
4. 차단이 포인트 반환·완료를 막음 — R2.
5. 계정 전환·해제 후 과거 거절 메시지 재전달 — R2.

### R1 — 신고 접수와 운영자 검토

**Files:** src/services/api/moderationApi.js 신규, src/components/moderation/ReportDialog.js 신규, UserProfileScreen.js, PostDetail.js, LostItemDetailScreen.js, ConversationInfoScreen.js, app/features/mypage/admin.js, \_\_tests\_\_/moderation.test.js 신규, tests/fixtures/contracts/moderation.openapi.json.

**Interfaces:** `submitReport({targetType,targetId,reason,description},token)`, `listReports({page,status},token,signal)`, `resolveReport(id,{decision,reason},token)`. 대상 enum·사유·제재는 G8/D6에서 고정한다. ReportDialog는 대상 ID와 성공/취소 콜백만 받고 외부에서 신고자 ID를 받지 않는다.

- [ ] `report_rejection_keeps_text`, `nonparticipant_cannot_report_private_content`, `ordinary_user_cannot_resolve`, `operator_result_is_audited`, `repeated_submit_is_not_duplicate`를 작성한다.

```js
expect(successNotice).toBe(false); // 접수 API 거절
expect(draft.description).toBe(originalDescription);
expect(unauthorizedResolution.status).toBe(403);
expect(reportRecords.filter(r => r.requestId === requestId)).toHaveLength(1);
```

- [ ] 승인된 사유·필수 입력 검증과 제출 중 중복 방지를 구현한다. 접수 ID를 확인한 후 성공을 표시한다. 신고 대상의 서버 증빙 접근과 D2 보관 범위를 준수한다.
- [ ] 운영자 목록·처리·사유·결과 안내를 기존 관리자 진입과 연결한다. 서버 권한 실패와 A3 경로 보호를 각각 검증한다.
- [ ] 계약·UI·서버 접근 검증·전체 검사 후 `feat: 신고 접수와 운영자 검토 구현`으로 커밋한다.

### R2 — 차단·해제·전체 소비자 적용

**Files:** moderationApi.js, UserProfileScreen.js, ConversationInfoScreen.js, app/features/mypage/blocked-users.js 신규, myconfig.js, src/routes/routes.js, chatApi.js, errandApi.js, \_\_tests\_\_/blocking.test.js 신규.

**Interfaces:** `blockUser(userId,token)`, `unblockUser(userId,token)`, `listBlockedUsers(token,signal)`. ROUTES.BLOCKED_USERS=/features/mypage/blocked-users. 실제 차단 효과는 서버 메시지·매칭·푸시의 권한 검사로 반영한다.

- [ ] `block_failure_does_not_confirm`, `blocked_pair_cannot_send_or_match`, `blocked_active_errand_can_finalize`, `unblock_does_not_replay_rejected_messages`, `account_change_isolates_block_list`를 작성한다.

```js
expect(blockedMessage.status).toBe(403);
expect(activeErrandConfirmation.allowed).toBe(true);
expect(replayedRejectedMessages).toEqual([]);
expect(visibleBlockedOwner).toBe(userB.id);
```

- [ ] 프로필·대화 진입, 차단 목록·해제와 재조회 처리를 연결한다. 저장 실패는 확인 상태를 유지하고 재시도한다. 게시글/프로필 숨김 범위는 D6 승인 후 적용한다.
- [ ] 서버에서 차단 직전 요청·새 매칭·개인 메시지 푸시를 재검사한다. E3 필수 버튼·N2 정산 안내는 별도 권한/수신 규칙으로 유지한다. 운영자 검토 진입도 보장한다.
- [ ] 전체 검사·서버 경합 증거 후 `feat: 사용자 차단과 필수 정산 예외 적용`으로 커밋한다.
