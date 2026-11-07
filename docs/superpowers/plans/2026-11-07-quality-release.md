# 계약·CI·보안·리팩토링 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. 각 기능 PR의 증거를 모으고 전체 검증을 별도로 수행한다.

**Goal:** 현재 서버 계약·기능 회귀·플랫폼 호환성·의존성 보안·출시 준비와 필요한 중복 제거를 검증 가능한 단위로 완성한다.

**Architecture:** 기존 Jest·Node 테스트와 quality job을 확장한다. API fixture와 실제 서버 확인을 구분하고 새 계약의 operation 대응을 끝까지 추적한다. 리팩토링은 동작 검증을 가진 소유 계층에서만 수행한다.

**Tech Stack:** Node 22, npm ci, Expo SDK 54, Jest·Node test, GitHub Actions, EAS.

**Spec:** [기존 20개 이슈](../specs/2026-11-07-development-improvements-design.md), [API 대조](../specs/2026-11-07-api-contract-review.md), docs/git-workflow.md.

## Global Constraints

- CI는 현재 Node 22다. 로컬 결과의 Node 버전을 함께 기록하고 지원 범위에서 재현한다.
- SDK 54를 유지한다. npm audit fix --force나 검증 없는 overrides로 취약점 수치만 줄이지 않는다.
- 커밋 전에 lint·전체 테스트, PR 전에 Expo 호환성·전체 export와 UI 증거를 갖춘다. 일반 PR base는 develop이며 팀원 승인 후 머지한다.
- 현재 main의 EAS preview APK 성공과 iOS/Android 스토어 배포 완료를 구분한다. 사용자 지시 없이 게시·배포·외부 메시지 전송을 수행하지 않는다.

## Review Focus

1. 옛 fixture 36개만 통과해 새 54개도 지원한다고 주장 — Q1.
2. OpenAPI의 잘못된 오류 DTO·빈 204·배열/페이지 혼용 — Q1.
3. 전파된 audit 건수를 독립 취약점으로 해석·SDK 강제 변경 — Q2.
4. 사용 중인 alias/이동 중인 파일 삭제·서로 다른 검증 통합 — Q3.
5. mock 통과로 실기기·권한·원자성·릴리스 검증 대체 — Q3.

### Task 1: Q1 — 현재 계약 fixture·서비스 대응·회귀

**Files:** tests/fixtures/openapi.json, tests/fixtures/contracts/*.openapi.json의 실제 사용 파일, tests/api.test.cjs, tests/{request,session,chat-api,lost-found-api,points-contract,withdrawal-contract}.test.cjs, \_\_tests\_\_/ 관련 기능 suite, README.md·docs/api-integration.md·docs/development-audit.md.

**Interfaces:** 현재 명세는 확인 당시 54개 operation이며 기존 대비 18개 추가다. 기능별 PR은 해당 승인 계약 fragment를 해당 테스트에서 사용한다. 전체 snapshot은 추가 서비스 호출·케이스가 모두 연결된 변경 단위에서 갱신한다. 경로 변수 이름만 다른 경로는 canonical 형태로 비교한다.

- [ ] `published_operations_equal_exercised_operations`, `schema_required_and_extra_fields`, `empty_204_and_array_page_contract`, `old_session_and_old_data_compatibility`를 작성/갱신한다.

```js
assert.deepEqual([...exercisedOperations].sort(), [...publishedOperations].sort());
assert.equal(unmappedOperations.length, 0);
assert.equal(unapprovedExtraBodyFields.length, 0);
```

- [ ] 현재 공통 36개를 무시하거나 새 endpoint를 allowlist로 건너뛰지 않는다. 부분 PR은 사용 중인 계약 fragment로 증명하고 전체 54개 대응이 끝나면 full fixture·cases·고정 36 문구를 함께 갱신한다. 미래 operation 수는 fixture에서 계산한다.
- [ ] source URL·확인일·스키마 변경과 테스트 범위를 문서에 기록한다. 현재 API/준비 중 화면/관리자/새로운 기능 상태에 맞춰 README·연동·점검 문서의 오래된 설명을 정리한다.
- [ ] `npm run test:api`, 전체 Jest·lint·Expo export 후 `test` 목적은 허용된 커밋 타입에 맞춰 `fix: 현재 API 계약 회귀 검증 보완` 등 구체적인 한국어 메시지로 커밋한다.

### Task 2: Q2 — 호환 보안 패치

**Files:** package.json, package-lock.json, 필요 시 의존성을 소비하는 실제 설정 파일, docs/development-audit.md.

**Interfaces:** 실행 시점의 npm audit JSON과 expo install --check 결과를 기준으로 한다. 과거 47건 같은 숫자를 현재 결과로 재사용하지 않는다.

- [ ] `npm audit --json`과 `npx expo install --check` 결과를 확보한다. audit의 nonzero가 알려진 발견인지 네트워크 실패인지 구분하고 직접/전이·실행/빌드 경로·호환 패치 버전을 기록한다.
- [ ] SDK 54 범위에서 확인된 패치만 적용한다. overrides가 필요하면 실제 소비 API·호환성·제거 조건을 기록한다. SDK 변경이 필요한 항목은 별도 작업으로 등록하고 위험을 숨기지 않는다.
- [ ] `npm ci`, lint·전체 Jest·API·Expo 호환성·전체 export·재감사를 실행한다. 재현된 새 실패가 있으면 패치를 되돌리거나 호환 버전으로 수정한다. lock만 바꿔 해결됐다고 표시하지 않는다.
- [ ] `chore: SDK 호환 보안 의존성 갱신`처럼 실제 범위에 맞춰 커밋하고 남은 advisory·영향·후속 작업을 명시한다.

### Task 3: Q3 — 책임별 통합·CI·실기기·출시 판정

**Files:** .github/workflows/android-build.yml, eas.json, .env.example, src/routes/routes.js, src/constants/{images,regex}.js, src/screens/errand/ErrandsScreen.js 및 각 기능의 실제 호출부, 관련 회귀 테스트와 문서.

**Interfaces:** 이미지/상태/날짜·비밀번호 규칙은 의미가 같은 호출부만 기존 소유 helper로 통합한다. current working tree의 ErrandsScreen 이동은 변경 diff·rg 참조·라우팅 시험으로 확인한다. G1~~G9의 실제 서버 증거와 M~~W 작업 테스트 결과를 최종 인계물로 사용한다.

- [ ] 각 제거·이동 전에 rg로 import·export·alias·라우트를 확인하고 동일 입력·오류·권한 행동을 고정한 회귀 테스트를 둔다. 서로 다른 검증을 줄 수만 줄이려고 합치지 않는다. 사용하지 않는 화면·중복 /me 서비스·임시 주석·console.log를 실제 참조 확인 후 정리한다.
- [ ] CI의 Node22·npm ci·lint·Jest·API·SDK 호환·전체 export·critical audit 게이트를 유지한다. EAS의 새 서버 주소·환경과 preview/production을 명확히 하고 비밀은 저장소·EXPO_PUBLIC에 넣지 않는다.
- [ ] 단위·계약 성공 후 테스트 계정으로 로그인·프로필·본인 글·심부름 상태·정산·분실물·채팅·차단·탈퇴를 실제 검증한다. 푸시는 Android·iOS 전경/백그라운드/종료·권한 거부·계정 전환, Web은 기능·export 회귀를 검증한다. 재시도·경합·48시간은 서버 제어 시계/통합 테스트 증거도 받는다.
- [ ] 프로덕션 빌드 자격·환경·서명·스토어 문서·약관/개인정보·지원 경로와 운영 담당자를 점검한다. 게시 전 사용자 승인과 저장소 리뷰·머지 정책을 따른다. 외부 오류 수집은 D7 승인 전 임의 도입하지 않으며 토큰·개인 메시지·프로필 정보를 로그로 노출하지 않는다.
- [ ] 아래 명령과 기능별 증거를 최종 결과에 기록한다. 실제 실행하지 않은 검증은 미실행으로 표시한다.

```sh
npm run lint -- --no-cache
npm test -- --runInBand
npm run test:api
npx expo install --check
npx expo export --platform all --max-workers 2
npm audit --audit-level=critical
```

기능별 변경·테스트·남은 서버/운영 조건을 확인한 뒤에만 해당 기능을 완료로 표시한다. 계획 문서의 링크·표가 완전하다는 사실로 앱 전체 구현 완료를 판정하지 않는다.
