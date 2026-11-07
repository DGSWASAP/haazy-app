# 현재 API 명세와 합의 기능 대조

확인일은 2026-11-07이다. 사용자가 제공한 AWS 서버에서 공개 OpenAPI와 계정 페이지를 조회해 앱 코드·기존 snapshot·합의한 기능을 대조했다. 이 문서의 ‘명세에서 확인’은 실제 계정으로 실행한 결과와 구분한다. 명세에 없는 항목은 별도 계약이나 구현이 있을 수 있으므로 백엔드 확정이 필요하다.

## 확인한 원본

- [계정 페이지](https://haazy-aws.duckdns.org/account/index.html)는 회원가입·로그인 화면이다.
- [Swagger UI](https://haazy-aws.duckdns.org/swagger-ui/index.html)
- [Haazy OpenAPI](https://haazy-aws.duckdns.org/v3/api-docs/haazy)는 title이 Haazy API, version이 1.0.0이다.
- [전체 OpenAPI](https://haazy-aws.duckdns.org/v3/api-docs)에서도 같은 54개 operation을 확인했다.

점검 시작 시 tests/fixtures/openapi.json은 36개 operation이었다. 현재는 전체 54개 호출 대응을 검증한 뒤 snapshot과 테스트를 함께 갱신했다. HTTP 메서드와 경로로 비교하되 경로 변수 이름은 같은 자리로 정규화한 결과, 새 명세에는 18개가 추가됐고 기존 operation의 삭제는 없다. 같은 경로에서도 요청 필드·검증·응답은 달라질 수 있다.

조회한 Haazy OpenAPI 원문의 SHA-256은 아래 값이다. 검증 중 원문은 임시 파일에 보관했으며 기존 테스트 fixture의 교체는 실제 연동 수정과 함께 수행한다.

```text
ffacc8bb1b60828ae59dbce33fc010fd942d9188663373ef7e27e2e8a76a6fb9
```

## 기능별 대조

| 영역                      | 현재 명세에서 확인한 계약                                                                                                                  | 필요한 조치                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 서버 주소                 | 서버 URL은 https://haazy-aws.duckdns.org                                                                                                   | eas.json의 세 프로필은 기존 Cloudtype 주소다. 새 서버 연동 시 환경별 주소와 로컬 설정을 맞춘다.                                                |
| 로그인·갱신·로그아웃      | TokenResponse에 refreshToken 추가. POST /auth/user/refresh와 /auth/user/logout은 refreshToken 본문을 받고 Bearer 인증을 요구하지 않는 계약 | 앱 세션은 현재 accessToken·만료만 저장하고 로그아웃은 빈 refreshToken을 전송한다. 토큰 보관·갱신·회전·기기 로그아웃 처리가 필요하다.           |
| 본인 프로필               | GET·PATCH /api/users/me, PATCH /api/users/me/password                                                                                      | 이름·닉네임 조회·수정과 현재 비밀번호 변경은 실제 계약에 맞춰 연동할 수 있다.                                                                  |
| 아바타·자기소개           | 프로필 응답은 id·email·name·nickname·grade·createdAt, 수정은 name·nickname                                                                 | 선택 이미지 식별값과 자기소개를 조회·수정하는 필드 확장이 필요하다.                                                                            |
| 공개 프로필·수치          | 일반 사용자용 타사용자 프로필·수행 완료 건수·커뮤니티 글 수의 집계 API는 현재 명세에서 확인되지 않음                                       | 공개 필드와 합의한 집계 기준의 계약을 추가 확인한다. 관리자용 사용자 조회를 대신 사용하지 않는다.                                              |
| 포인트 거래 목록          | GET /api/points/me/transactions, page·size 지원. 예시는 id·amount·description·createdAt                                                    | 페이지 정보를 보존한다. 일부 거래 합산으로 실제 잔액을 계산하지 않는다. 잔액·지급 대기 금액 조회는 별도 계약이 필요하다.                       |
| 가입 혜택·정산            | 가입 100P·동일 이메일 중복 방지·예약·지급·반환·탈퇴 소멸은 현재 명세에서 확인되지 않음                                                     | 서버 내부 처리 여부를 확인하고 합의 정책의 원자성·중복 방지·거래 기록을 계약에 명시한다.                                                       |
| 심부름 작성자             | POST /api/errands는 JWT에서 작성자를 결정하며 ErrandDto에 requesterId가 없음                                                               | 고정 requesterId와 요청 본문의 해당 필드를 제거하고 인증 기반 계약을 따른다.                                                                   |
| 심부름 수정               | MATCHING 상태의 작성자만 PATCH 가능. categoryId·title·price 필수, content 생략 시 null, 성공은 204                                         | PATCH를 임의 부분 수정으로 취급하지 않는다. 내용 보존과 응답 본문 없는 성공을 처리한다. 포인트 예약 후 가격 변경 시 차액 처리는 추가 협의한다. |
| 보상 단위                 | ErrandDto.price와 이력 설명은 보상금 단위를 원으로 표시                                                                                    | 합의한 앱 포인트 P와의 의미를 백엔드에서 통일한다. 화면 라벨 변경만으로 단위를 확정하지 않는다.                                                |
| 심부름 생명주기·위치·사진 | CRUD·본인 등록 목록·본인 이력은 있음. 현재 등록·수정 DTO는 categoryId·title·content·price                                                  | 신청·선정·완료·취소·검토·텍스트 위치·사진·작성자별 모집 상태 필터 계약을 추가 확인한다. 본인 이력의 totalElements는 완료 수행 건수가 아니다.   |
| 커뮤니티                  | 게시글 응답은 authorId를 제공하지만 nickname은 없음. 목록은 배열 반환이며 작성자 필터·페이지 계약은 정의되지 않음                          | 합의한 닉네임과 본인 글·전체 집계·목록 조회 계약을 맞춘다. 사용자 ID로 표시 이름을 만들어 대체하지 않는다.                                     |
| 분실물 기본 기능          | /lost/items의 목록·작성과 /lost/items/{id}의 상세·수정·삭제, /lost/items/categories 조회                                                   | 별도 분실물 계약을 사용한다. 유형 LOST·FOUND, 장소·발생 날짜·시간·특징 필드를 활용한다.                                                        |
| 분실물 완료·사진          | 응답 status에 SEARCHING·KEEPING·MATCHED·COMPLETED·CLOSED가 있지만 수정 요청에 status가 없음. 사진 필드·업로드 계약도 확인되지 않음         | ‘찾았어요’·‘반환 완료’ 변경 절차와 사진 업로드·조회 계약이 필요하다. 응답 enum만으로 상태 변경 가능 여부를 단정하지 않는다.                    |
| 채팅방                    | POST /api/chat/rooms, POST /api/chat/rooms/{chatRoomId}/participants, GET /api/chat/rooms/{chatRoomId}, GET /api/chat/rooms/my             | 앱의 /conversations 경로를 실제 계약에 맞춘다. 방 이름을 상대 닉네임으로 간주하지 않는다. 일대일 방 조회·재사용과 참여자 식별 규칙을 확인한다. |
| 채팅 메시지               | GET /api/chat/rooms/{chatRoomId}/messages. 응답은 id·chatRoomId·username·content·createdAt                                                 | 전송·실시간 수신·읽음·첨부·페이지 계약은 별도 확인한다. username과 참여자 문자열의 의미도 확인해 사용자 ID·표시 닉네임을 명확히 한다.          |
| 푸시·신고·차단·본인 탈퇴  | 현재 54개 operation에는 해당 계약이 정의되어 있지 않음                                                                                     | 백엔드의 기존 별도 계약을 확인하거나 합의한 정책에 맞춰 추가한다. 관리자 DELETE /auth/admin/users/{email}을 본인 탈퇴로 연결하지 않는다.       |

## 인증 연동에서 추가로 필요한 설계

- refreshToken 요청은 필수이며 명세의 패턴은 43자의 영문·숫자·밑줄·하이픈이다. 현재 빈 문자열 전송은 이 계약에 맞지 않는다.
- 토큰 갱신 응답의 새 refreshToken으로 기존 값을 교체하는 회전 계약이다. 세션 저장 책임에서 accessToken·만료·refreshToken을 함께 관리하고 동시 갱신·이전 계정 응답을 제어해야 한다.
- 네이티브에서는 기존 SecureStore를 활용한다. 웹의 갱신 토큰 보관·수명·보안 정책은 현재 웹 인증 계약과 함께 확정한다.
- 로그아웃은 현재 기기의 갱신 세션 종료다. 모든 기기 탈퇴·즉시 액세스 철회와 같은 효과로 확대 해석하지 않는다. 각각 필요한 서버 계약을 확인한다.

## 분실물 입력에서 확정할 수 있는 내용

현재 생성·수정 DTO의 필수 필드는 type·categoryId·title·content·location·occurredDate다. occurredTime·characteristics는 선택 필드다. 수정도 필수 필드를 모두 받는 구조이므로 임의 부분 PATCH로 처리하지 않는다.

장소 최대 255자, 물건 특징 최대 1000자, 제목 최대 100자다. 날짜 형식은 date이며 시간의 예시는 15:30:00이다. 사진 개수·형식·업로드 실패 처리는 문서에서 확인되지 않았다.

## 문서 자체의 추가 확인 항목

- categoryId의 schema minimum은 일부 DTO에서 0이지만 심부름 설명은 양수로 안내한다. 제목도 schema minLength와 공백 금지 설명이 완전히 일치하지 않는다. 실제 검증 규칙을 확인한다.
- 몇몇 오류 응답에 정상 DTO가 schema로 연결되어 있고, 일부 페이지 응답은 예시만 제공한다. 오류 공통 형식과 페이지 DTO를 명확히 해야 한다.
- 채팅은 전송 REST 경로나 WebSocket·STOMP 접속·인증·송수신 목적지가 문서에 없다. 이를 추측해서 POST /conversations로 전송하지 않는다.

## 백엔드 협의 우선순위

1. 인증 토큰 수명·회전·로그아웃 효과와 새 서버의 환경별 주소를 확인한다.
2. 채팅의 사용자 식별·전송·실시간·읽음 프로토콜과 일대일 방 계약을 확보한다.
3. 프로필의 avatarId·bio·공개 조회·집계와 작성자 닉네임을 계약에 추가한다. 필드명은 제안이며 서버와 확정한다.
4. 심부름 상태 전이와 포인트 P 단위·현재 잔액·예약·지급·반환·가입 혜택을 일관되게 정의한다.
5. 분실물 사진·완료 변경, 모바일 푸시, 신고·차단과 본인 탈퇴 계약을 맞춘다.

실제 구현에서는 확인된 기존 계약부터 재사용하고 미확정 기능은 서버 계약을 확정한 뒤 연결한다. 본 검토에서 보호 API에 로그인하거나 메일 발송·계정 생성·데이터 변경을 실행하지 않았다. 앱 테스트·실기기 푸시·권한·정산의 실제 동작 검증은 후속 단계다.
