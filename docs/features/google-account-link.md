# 기존 계정 Google 연결 (#25)

- 설정 → 계정 및 서비스 → Google 계정 연결에서 현재 Haazy 비밀번호를 입력하고 동일 이메일의 Google 계정을 선택한다. Google 계정 연결 후에는 기존 Google 로그인 버튼을 사용할 수 있다.
- `POST /api/users/me/social/google`에 현재 로그인 Bearer와 `currentPassword`, `googleIdToken`을 보낸다. 성공은 204이며 로그인 세션을 새로 만들거나 교체하지 않는다. 기존 Google 버튼·네이티브 SDK·GIS와 request를 재사용한다.
- 서버가 이메일 일치·비밀번호·연결 충돌을 검사한다. 클라이언트는 비밀번호 최대 UTF-8 72바이트, ID 토큰 최대 8192자를 검사한다. 비밀번호·Google 토큰을 저장하거나 URL에 넣지 않는다.
- Google 인증 시작 시 세션 identity를 고정한다. 같은 로그인 토큰 갱신은 허용하며 다른 계정/화면으로 이동하면 요청을 중단하고 비밀번호를 지운다. 중복 요청을 차단하고 실패 시 현재 화면의 입력을 보존한다.
- `INVALID_CREDENTIALS`·`INVALID_GOOGLE_TOKEN`의 401은 Haazy 로그인 토큰 만료와 다른 업무 오류다. 세션 갱신·삭제 없이 오류를 전달한다. 다른 인증 401의 기존 갱신/삭제 동작은 유지한다.
- 연결 상태 조회 API가 없어 최초 진입 시 연결됨/미연결을 추측하지 않는다. 해당 화면에서 204를 확인한 경우에만 연결 완료를 표시한다. 연결 해제 기능은 API에 없어 제공하지 않는다.
- 검증: API 계약/입력·SDK 취소·오류·중복 클릭·blur/계정 전환·비밀번호 정리 회귀, 린트·전체 테스트·SDK 호환성·3개 플랫폼 export. 스크린샷은 SDK/백엔드 fixture Web이며 실계정 연결을 실행하지 않는다.

## 검증 자료

- Jest 187개·API 102개, 린트, 온라인 SDK 호환성, Android/iOS/Web export 통과.
- [기존 설정](../screenshots/issue-25/before.png), [연결 화면](../screenshots/issue-25/after.png), [204 연결 완료](../screenshots/issue-25/connected.png). 실제 계정 대신 별도 Chrome 프로필과 API/SDK fixture를 사용했다. 완료 후 비밀번호 입력이 비워지고 앱 세션이 유지되는 흐름을 확인했다.
