# 관리자 회원 관리 (#28)

- 검증된 `/api/users/me` 프로필의 `grade === ADMIN`인 회원에게만 마이페이지 진입 메뉴와 관리자 화면을 제공한다. 서버 `JwtAuthenticationFilter`의 `ROLE_ + grade` 매핑과 관리자 API의 ADMIN 계약을 확인했다. 서버의 매 요청 권한 검사와 403 처리를 유지하며, 클라이언트 표시만으로 권한을 부여하지 않는다.
- 기존 관리자 생성·이메일 조회·이름/닉네임/등급 수정·삭제 API 4개와 기존 화면을 연결했다. 이메일 인코딩과 응답의 대상 ID/이메일/등급을 검증하며, 잘못된 응답을 성공으로 알리지 않고 재조회를 안내한다.
- 입력 길이·이메일·비밀번호·등급을 검증한다. 중복 요청·오래된 조회·취소 후 완료·계정 변경 뒤 알림을 차단한다. 오류 시 입력을 보존하며 화면 이탈 시 비밀번호와 대상 정보를 정리한다.
- 삭제는 대상 이메일이 포함된 확인 후 실행한다. 로그인한 관리자 본인은 UI에서도 삭제를 차단하며, 서버의 자기 삭제·상태 충돌 거절을 유지한다. 자기 등급을 수정하면 본인 프로필을 다시 확인한다.
- 관리자 계정의 실제 생성/수정/삭제는 실행하지 않았다. Web 화면 검증은 실제 API 응답 구조를 갖춘 fixture만 사용한다.

## 검증

- 린트, Jest 205개, API 101개, SDK 호환성, Android/iOS/Web export 통과.
- [기존 진입 차단](../screenshots/issue-28/before.png), [관리 화면](../screenshots/issue-28/after.png), [조회](../screenshots/issue-28/lookup.png), [생성](../screenshots/issue-28/created.png), [수정](../screenshots/issue-28/updated.png), [삭제](../screenshots/issue-28/deleted.png), [일반 회원 거절](../screenshots/issue-28/denied.png).
