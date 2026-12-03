# 계정·소통 API 연결 (#74)

2026-12-03 리뷰 수정 및 로컬·Device Hub 검증 갱신. 이슈: https://github.com/DGSWASAP/haazy-app/issues/74

## 사용자 확인 범위

- 기존 공개 API를 앱에서 실제 사용할 수 있게 연결한다. 불필요한 호환 기능을 새로 추가하지 않는다.
- 심부름·분실물·각 등록 화면의 기존 기능은 변경하지 않는다. 예외로 게시글 문의 채팅 진입과 관리자 심부름 최종 판정은 포함한다.
- 공개 API가 없는 방해금지 시간·숨긴 사용자·연이 닿은 사람·결제는 이번 범위에서 제외한다.
- 채팅 사진은 한 장만 단독 전송한다. 글은 별도 메시지로 보내며 사진과 글을 자동으로 나누어 전송하지 않는다.
- 기존 완료/취소 응답의 DISAGREE가 운영자 검토로 이관하므로 별도의 당사자 검토 요청 UI는 중복 구현하지 않는다. 랜덤 매칭은 심부름 제외 범위다.

## 구현·검증 상태

- [x] 공개 안내·회원 공지 API와 설정/가입 화면 연결. HTTPS URL 검증, 미설정 안내, 조회·문서 열기 실패 재시도.
- [x] 내 문의 접수·목록·상세·답변. 실패 시 초안과 UUID 유지, 중복 제출 방지, 페이지 이동.
- [x] 신고 접수·내 신고 목록·상세. 사용자 프로필 및 커뮤니티 글·댓글 진입점. 큰 채팅 메시지 ID를 손실 없이 전송하는 공용 JSON 처리.
- [x] 사용자 차단·해제·차단 목록. 명시적 확인 후 서버 성공에 따라 갱신.
- [x] 탈퇴 사전 조회·차단 사유·잔액 소멸 동의·확정. 409/불확실한 실패 후 새 조회와 새 동의. 서버 성공 후 동일 로그인만 정리하며 로컬 정리 실패 재시도에는 탈퇴를 재요청하지 않는다.
- [x] 내 게시글의 이전 페이지 누락 수정. 최초 로그인 토큰으로 조회 범위를 고정하고 부분 페이지 실패를 전파한다.
- [x] 일반 1:1 및 심부름·분실물 문의 채팅 열기. 서버가 확인한 상대·게시글 문맥의 방으로만 이동하고 중복 클릭·이탈 뒤 이동을 차단한다.
- [x] 채팅 목록 페이지 전환, 기존 목록 갱신·실시간 구독·생성 실패 복구 보존. 이미 불러온 페이지를 갱신하고 실패한 다음 페이지를 재시도한다.
- [x] 채팅 사진 전송·인증 조회·본인 사진 삭제, 사진 선택 실패/복구·재시도 및 URL 정리.
- [x] 채팅 말풍선을 1.1초 길게 누르면 텍스트 복사, 상대 메시지 신고, 본인 사진 삭제 등 가능한 작업이 나타난다. 대화 참가자 프로필·신고·차단 진입과 관리자 신고의 64비트 대상 ID를 보존한다.
- [x] 회원 공지 목록·상세 및 관리자 작성·수정·삭제. 헤더의 `+`로 작성하고, 목록 아래 화살표로 페이지를 이동한다. 불확실한 작성의 중복 재전송 차단과 영구 삭제 확인을 적용한다.
- [x] 관리자 심부름 검토 목록·진행/보관 포인트·의견 조회·확인 후 최종 판정, 권한·경합·불확실한 결과 재조회.
- [x] 포함한 27개 API의 최신 계약과 연결 위치 점검 및 자체 코드 리뷰. 계정 전환 시 버리는 바이너리 응답 자원을 정리하며, 일반 요청·토큰 갱신 후 재요청을 모두 회귀 검사한다.
- [x] 로컬 API 대역을 사용하는 실제 브라우저 흐름 확인. 문의·신고 목록/상세 전환 오류 수정과 회귀 검사 추가.
- [x] Expo 의존성 검사와 Android/iOS/Web export.
- PR: [#75](https://github.com/DGSWASAP/haazy-app/pull/75), `develop` 대상 및 팀원 리뷰 요청 유지. 최신 원격 CI 결과는 PR에서 확인한다. 팀원 승인 없이 머지하지 않는다.

Expo 58의 버전별 `ImagePicker`·`FileSystem` 공식 문서를 확인했다. 기본 전역 fetch가 Expo fetch이므로 네이티브 multipart에는 `File`을 넣는다. 기존 AI 초안 사진 요청도 같은 파일 직렬화 함수를 사용하도록 수정했으며 게시글 유형·요청 계약·화면 동선은 유지한다. 사진 선택 결과의 `fileSize`, `width`, `height`, 웹 `file`을 보존하고 MIME을 추정하지 않는다. Android 활동 복구는 원래 계정·대화와 대조하고 사용자가 미리보기 후 전송한다.

## 백엔드에만 있던 API의 앱 연결

| 기능           | 이번에 연결한 operation                                                                                                                                       | 어댑터 / 진입 화면                                           | 주요 검증                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 안내           | `GET /api/info/public`, `GET /api/info/member`                                                                                                                | `settings/guidesApi.js` / 가입 전·설정 안내                  | `guides-api.test.cjs`, `guides.test.js`                                                                                                                    |
| 내 문의        | `GET·POST /api/users/me/inquiries`, `GET /api/users/me/inquiries/{id}`                                                                                        | `settings/memberApi.js` / 문의하기·내 문의                   | `member-inquiries-api.test.cjs`, `member-inquiries.test.js`                                                                                                |
| 내 신고        | `GET·POST /api/users/me/reports`, `GET /api/users/me/reports/{id}`                                                                                            | `settings/safetyApi.js` / 글·댓글·회원·메시지 신고와 내 신고 | `safety-api.test.cjs`, `safety.test.js`, `admin-support-api.test.cjs`                                                                                      |
| 차단           | `GET /api/users/me/blocks`, `PUT·DELETE /api/users/me/blocks/{userId}`                                                                                        | `settings/safetyApi.js` / 사용자 작업·차단 목록              | `safety-api.test.cjs`, `safety.test.js`                                                                                                                    |
| 탈퇴           | `GET·POST /api/users/me/withdrawal`                                                                                                                           | `settings/withdrawalApi.js` / 회원 탈퇴                      | `withdrawal-api.test.cjs`, `withdrawal.test.js`                                                                                                            |
| 대화 열기·목록 | `POST /api/chat/rooms/direct`, `POST /api/chat/rooms/inquiries/errands/{id}`, `POST /api/chat/rooms/inquiries/lost-items/{id}`, `GET /api/chat/rooms/my/page` | `chat/chatApi.js` / 공개 프로필·게시글 상세·채팅 목록        | `chat-opening-api.test.cjs`, `chat-opening.test.js`, `chat-management.test.js`                                                                             |
| 채팅 사진      | `POST /api/chat/rooms/{id}/photos`, `GET·DELETE /api/chat/rooms/{id}/messages/{messageId}/photo`                                                              | `chat/chatPhotoApi.js` / 채팅방                              | `chat-photo-api.test.cjs`, `chat-photo-picker.test.js`, `chat-photo-view.test.js`, `chat-media-screen.test.js`, `chat-receive.test.js`, `request.test.cjs` |
| 공지 게시판    | `GET /api/notices`, `GET /api/notices/{id}`, `POST /api/admin/notices`, `PUT·DELETE /api/admin/notices/{id}`                                                  | `settings/noticesApi.js` / 홈·설정 → 공지사항                   | `notices-api.test.cjs`, `notices.test.js`, `poster-event.test.js`                                                                                                                  |
| 관리자 판정    | `GET /auth/admin/errand-reviews`, `POST /auth/admin/errand-reviews/{actionId}/resolve`                                                                        | `admin/reviewsApi.js` / 설정 → 심부름 정산 검토              | `admin-reviews-api.test.cjs`, `admin-reviews.test.js`                                                                                                      |

합계 27개 operation이다. 기존 workflow·당사자 의견 조회, 공개 프로필, 텍스트 메시지 송수신, 읽음·실시간 갱신, 관리자 문의·신고 처리 등은 기존 어댑터를 재사용했다. 내 게시글은 기존 목록 API의 전체 페이지를 확인해 누락을 수정했다.

## 백엔드 기능·설정이 필요한 항목

- 기존 계약으로 위 범위를 구현했으므로 이번 작업에 새 endpoint는 필요하지 않다.
- OpenAPI 공개 안내의 보안 표시와 일부 성공 응답 DTO 표기를 보완하면 계약 검증이 더 정확해진다.
- 약관·개인정보 문서 URL은 서버 설정이 필요하다. 공개 조회 시 모두 `UNCONFIGURED`였다.
- API가 없는 방해금지 시간·숨긴 사용자·연이 닿은 사람·결제는 사용자 확인에 따라 제외했다. 세부 정책과 계약 확정 후 별도 구현한다.
- 본인 커뮤니티 글의 직접 페이지 조회 API는 규모가 커질 때 필요하다. 현재는 전체 목록을 페이지 단위로 읽어 본인 ID로 필터링한다.

## 검증 증거와 한계

- 최종 결과: lint 경고·오류 없음, Jest 46개 suite의 435개 테스트와 API 180개 테스트 통과. Expo SDK 온라인 의존성 호환성과 Android/iOS/Web export 성공.
- 필수 검사: `npm run lint -- --no-cache`, `npm test -- --runInBand`, `npm run test:api`, 온라인 `npx expo install --check`, `npx expo export --platform all --max-workers 2`.
- 브라우저: 로컬 API 대역으로 문의 목록·기존 답변·접수·상세 전환, 메시지 신고·신고 상세·목록 복귀, 인증된 사진 조회·본인 사진 삭제, 참가자 정보·차단·해제, 공개 프로필의 1:1 대화 열기·문자 전송, 문서 미설정 안내, 탈퇴 동의 전후 버튼 활성화, 관리자 검토 의견·최종 확인·완료 결과를 확인했다. 모바일 390px 폭의 탈퇴 화면도 확인했다. 마지막 브라우저 검사에서 console 오류·경고는 없었다.
- 공지 브라우저: 로컬 대역으로 목록→상세→목록, 관리자 작성→본문 수정→삭제 확인→목록 반영을 확인했고 console 오류·경고가 없었다. 일반 회원의 관리 버튼 비노출과 불확실한 작성 후 중복 방지는 자동 테스트로 검사했다.
- Device Hub: iPhone 17 Pro / iOS 26.3.1의 Expo 58 개발 클라이언트를 로컬 Metro와 API 대역에 연결했다. 세션 복원·홈·대화 목록 진입, 인증된 JPEG 표시와 글 입력, OS 사진 선택기 열림, 공지 목록·상세·삭제 확인·선택한 공지만 삭제, 관리자 사건 `9007199254740993`의 상세·당사자 의견·포인트 반환 선택 표시를 확인했다.
- Device Hub의 시스템 사진 선택기는 내부 AX가 노출되지 않고 좌표 제어도 `noWindowsAvailable`로 실패했다. 관리자 사유 입력도 자동 입력이 전달되지 않아 최종 판정을 실행하지 않았다. 이후 제어가 `cgWindowNotFound`로 끊겨 마지막 접근성·홈 진입 수정은 네이티브에서 재확인하지 못했다. 사진 업로드·단독 전송 완료, Android 활동 복구·실제 기기 푸시는 미검증이다. 관련 전송·재시도·글 초안 유지·계정 전환·삭제 후 오래된 응답 무시는 API/컴포넌트 테스트로 확인했다.
- 후속 Device Hub 검사에서 홈 공지 진입, 새 페이지 표시, 헤더 `+`로 작성 화면 열기, 채팅 메뉴의 아이콘·클립보드 복사·신고 화면 진입을 확인했다. 실제 누르는 시간은 웹에서 비교해 0.8초에는 메뉴가 열리지 않고 1.2초에는 열렸음을 확인했다. Expo Web에서 메시지 목록 콜백이 렌더링마다 바뀌어 생기던 오류도 수정했다.
- 바이너리 응답 자원 정리 조건을 임시 반전한 mutation 검사에서 일반 요청·토큰 갱신 후 요청의 두 회귀 테스트가 모두 실패했고, 원복 후 통과했다.
- 공지 저장 후 오래된 조회 오류를 지우는 코드를 임시 제거한 mutation 검사에서 실패한 재조회 뒤 저장 성공 테스트가 실패했고, 원복 후 통과했다.

## 리뷰에서 수정한 문제

- 최신 `develop`의 새 채팅 입력창·읽음 보호·분실물 카드와 API 연결을 병합하고 충돌을 해결했다.
- 공지 재진입 조회가 지연되거나 실패해도 기존 수정은 PUT을 유지한다. 저장 후 오래된 GET이 결과를 덮거나 실패 안내를 남기지 않도록 취소·오류 상태를 정리했다.
- 공지 생성 요청 후 화면을 벗어나 응답이 취소되어도 결과 불확실 상태를 유지해 중복 POST를 막는다.
- 관리자 workflow JSON에도 손실 없는 정수 파서를 적용해 큰 사건 ID를 보존한다.
- 홈 공지의 준비 중 문구를 기존 게시판 진입으로 연결했다. 채팅은 발신자·본문·사진 상태를 읽고, 새 목록의 공지·문의·신고·검토 카드는 ID 대신 실제 내용을 읽도록 테스트 식별자를 분리했다.
- 실제 API 어댑터를 거친 환급 판정과 탈퇴 409 후 새 잔액·새 확인 토큰 동의, 문의 계정 전환과 늦은 사진 응답 정리, 공지 페이지 실패 복구·선택 삭제를 회귀 검사했다. 최종 BMAD 반론·경계 조건·검증 누락 렌즈 결과는 모두 `[]`다.

## 계약·제한

- 앱 `develop`의 `03e6f85`와 백엔드 `develop`의 `c66bd79`를 재확인했다. 배포 OpenAPI의 85개 경로·116개 operation과 스키마는 앱 fixture와 동일하다.
- 공지 작성·수정은 백엔드 `develop`의 규칙대로 앞뒤 공백을 제거하고 길이를 검사한다. 채팅 텍스트는 서버가 저장하는 본문으로 정규화하고 텍스트·사진 UUID는 동일한 소문자 형식으로 요청·재시도·응답을 비교한다.
- 배포 서버의 공지 CORS 사전 요청은 `http://localhost:8081`에서 403, `http://localhost:3000`에서 200이었다. `npm run web`의 기본 포트를 3000으로 맞추고 새 체크아웃의 API 주소 예시를 갱신했다.
- 작업 시작 시 81개 경로·111개였고 최종 점검에서 공지 5개가 추가된 85개 경로·116개 operation을 확인해 `tests/fixtures/openapi.json`을 갱신했다. 기존 계약 변경은 operationId 중복 번호뿐이며 DTO 변경은 없었다. 저장된 기능별 예전 fixture만으로 최신 계약을 판단하지 않는다.
- 성공 응답이 OpenAPI에서 생략된 차단·신고·채팅 목록은 서버 소스의 DTO/컨트롤러도 확인했다. 확인 커밋: `DGSWASAP/haazy-server@8856ce9e3343a8b4e7d0b9eccab1797b589bb0c0`.
- 공개 `/api/info/public`의 약관·개인정보 URL은 조회 당시 모두 `UNCONFIGURED`였다. 실제 문서 연결에는 서버 설정이 필요하며 앱에서 가짜 URL이나 문서를 만들지 않는다.
- 작성자 필터 API가 없어 내 글은 전체 게시글 페이지를 조회한 후 필터링한다. 규모가 커지면 서버의 본인 글 조회 계약이 필요하다.
- 공개 안내 API는 실제로 무인증 200을 반환하지만 OpenAPI에는 전역 Bearer 보안이 상속돼 있다. 문서에서 공개 operation에 `security: []`를 명시하면 실제 동작과 일치한다. 공지 목록·상세·수정의 성공 응답 스키마도 생략돼 있어 같은 서버 커밋의 `NoticeDto`·컨트롤러와 `docs/notices.md`로 확인했다.
- 실제 운영 계정의 신고·차단·탈퇴·최종 판정은 실행하지 않는다. 테스트 대역으로 검증하며 실제 권한·정산 원자성·실기기 푸시는 서버/기기 통합 검증 대상이다.

## 작업 공간

- 기준: `origin/develop`의 `03e6f85`를 병합했다.
- 브랜치: `feature/#74-account-communication-api`.
- 워크트리: `/Users/gmlvkf282/.codex/worktrees/account-api-integration/haazyrn`.
- 기존 `feature/#72-errands-grid-ui`의 작업 및 미커밋 변경은 보존한다. 워크트리에는 잠금 파일 기준 `npm ci`로 의존성을 독립 설치했으며 패키지 계약은 변경하지 않았다.
