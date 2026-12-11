# 스토어 배포 점검

2026-12-12 KST 기준. 점검은 `develop`의 `fcc88b8`에서 시작했다. 앱 버전은 1.0.0, Expo SDK는 58, EAS 프로필은 `production`이다. Android 패키지와 iOS 번들 ID는 `com.heepal.haazyrn`이다. 스토어 제출용으로 서명된 후보와 심사 계정 검증이 필요하다.

## 빌드에 필요한 설정

| EAS `production` 설정 | 적용 대상 | 확인한 상태 |
| --- | --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | 공통 | `eas.json`의 HTTPS 운영 주소를 사용한다. |
| `GOOGLE_SERVICES_JSON` (File) | Android | 프로젝트 환경에 이름이 등록되어 있다. 설치본의 FCM 수신과 Play 앱 서명 SHA-1을 확인한다. |
| `GOOGLE_SERVICES_PLIST` (File) | iOS | 프로젝트·계정 운영 환경에서 확인되지 않았다. 동일 번들 ID의 Firebase iOS 앱 설정을 등록하고 APNs 인증을 연결한다. |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | iOS | 프로젝트·계정 운영 환경에서 확인되지 않았다. 서버 Web OAuth 클라이언트와 같은 Google Cloud 프로젝트의 iOS 클라이언트 ID를 사용한다. |

EAS 작업자는 운영 API 주소가 유효한 HTTPS 주소인지와 각 플랫폼의 Firebase 파일을 확인한다. iOS에서는 OAuth 클라이언트 ID도 요구하며, ID에서 Google 콜백 URL scheme을 생성한다. [EAS 환경 변수](https://docs.expo.dev/eas/environment-variables/usage/) · [Google 로그인 설정](google-login.md)

`main` CI는 내부 테스트용 Android Preview APK를 만든다. EAS 이력에서도 내부 Android 빌드만 확인됐다. 승인된 출시 커밋에서 `eas build --platform android --profile production`으로 AAB를, `eas build --platform ios --profile production`으로 IPA를 생성한다. 기존 앱을 업데이트한다면 AAB·IPA의 식별자, 다음 빌드 번호, 서명을 Play Console과 App Store Connect에 대조한다. SDK 58의 Android 대상 API는 36이다. 최종 AAB의 대상 API와 병합된 권한을 Play Console의 현재 요구사항에 대조한다. [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/) · [Google Play 대상 API](https://support.google.com/googleplay/android-developer/answer/11926878?hl=ko)

## 앱 기능 검증

| 로컬 검사 | 결과 |
| --- | --- |
| `npm ci`, `npm run lint -- --no-cache` | 통과 |
| `npm test -- --runInBand` | 55개 스위트, 580개 통과 |
| `npm run test:api` | 설정 회귀 검사 4개를 포함해 227개 통과 |
| `expo install --check`, `expo export --platform all` | SDK 58 호환 검사와 Android·iOS·Web 번들 출력 통과 |
| `expo prebuild --no-install` | Android·iOS 프로젝트 생성 통과. iOS는 테스트 설정으로 Google 콜백 scheme과 Firebase 파일 생성을 확인했다. |

Jest 화면·서비스 회귀 검사와 Node API 계약 테스트를 실행한다. 자동 검사는 화면 동작과 모의 API 응답을 검증한다. 운영 API는 인증 없는 읽기 요청으로만 확인했다. 공개 Swagger에 130개 operation이 있고, 이용약관·개인정보 처리방침·외부 계정 삭제 페이지가 열렸다. Google 로그인 설정 응답은 반복해서 502를 반환한 뒤 200으로 복구됐다. 출시 후보에서 실제 계정 인증까지 확인한다. [운영 Swagger](https://haazy-aws.duckdns.org/swagger-ui/index.html) · [이용약관](https://dgswasap.github.io/haazy-privacy/terms.html) · [개인정보 처리방침](https://dgswasap.github.io/haazy-privacy/) · [계정 삭제 요청](https://dgswasap.github.io/haazy-privacy/delete-account.html)

| 기능 | 서명된 후보에서 확인할 시나리오 |
| --- | --- |
| 인증·계정·프로필 | 학교 이메일 인증과 가입, 이메일·연결된 Google 계정 로그인, 만료 후 세션 갱신, 로그아웃 후 계정 전환. 공개 프로필에서 연락처 등 비공개 정보가 노출되는지 확인한다. |
| 홈·커뮤니티·AI 초안 | 통합 목록과 검색, 글·댓글 작성과 삭제, 사진 선택과 취소, 위치 거부 후 직접 입력, AI 초안 전송 동의와 서버 오류 후 재시도. |
| 심부름·랜덤 매칭·포인트 | 신청·선정·완료·취소·검토 단계에서 두 계정의 권한과 잔액을 확인한다. 중복 제출 후 원장에 지급 또는 반환이 한 번만 기록되는지 확인한다. 관리자 충전과 일반 회원의 기기 내 충전 체험도 확인한다. |
| 분실물 | 사진을 포함해 글을 작성하고, 작성자만 완료 또는 반환 상태를 바꿀 수 있는지 확인한다. |
| 채팅·알림 | 방 생성·초대, 메시지와 사진 송수신·저장, 읽음 처리, 오프라인에서 복귀할 때 재연결과 중복 방지. 전경·백그라운드·종료 상태에서 푸시를 받고 탭해 올바른 화면으로 이동하는지 확인한다. |
| 마이페이지·운영자 | 비밀번호, 기기별 알림 설정, 공지·문의·신고·차단 경로, 일반 회원의 관리자 접근 제한. 테스트 계정에서 진행 중 정산에 따른 탈퇴 제약과 탈퇴 확정 후 세션 종료를 확인한다. |

## 제출 전 운영 확인

- Google Play의 앱 콘텐츠에 실제 심사 계정과 접근 단계를 기재한다. 학교 이메일 인증 때문에 심사자가 가입을 진행하기 어려우므로 미리 준비한 계정으로 위 시나리오를 재현한다. 운영자 검증은 별도 테스트 역할로 수행한다.
- 이용약관은 금지 콘텐츠와 신고·차단을 안내한다. 가입 화면에서는 이용약관 링크를 제공한다. 게시물·메시지 업로드 전 동의 절차와 운영자의 신고 처리 절차를 심사에 증빙할 수 있는지 확인한다. [Google Play 사용자 제작 콘텐츠 정책](https://support.google.com/googleplay/android-developer/answer/9876937)
- Play의 외부 계정 삭제 요청 항목에는 공개 삭제 요청 페이지를 사용하고 앱 내 회원 탈퇴와 두 경로를 검증한다. 공개 처리방침에서 탈퇴 후 거래·정산·신고 기록 보관 기간이 미정으로 표시된다. 운영팀이 실제 보관 기간 및 삭제 절차를 확정한 뒤 처리방침과 콘솔 신고를 맞춘다. 사진·위치·채팅·학교 이메일·기기 알림 토큰의 처리와 AI 초안 제공처도 앱 개인정보 및 Play 데이터 보안 답변과 대조한다. [Google Play 계정 삭제 요건](https://support.google.com/googleplay/android-developer/answer/13327111) · [계정 삭제 요청](https://dgswasap.github.io/haazy-privacy/delete-account.html)
- App Store 심사에서 학교 서비스의 로그인 예외가 적용되는지 확인한다. Apple은 기존 교육 계정 로그인을 요구하는 교육 앱에 예외를 둔다. Haazy는 학교 이메일 인증 후 자체 계정을 발급하고 연결된 Google 계정 로그인을 제공하므로 심사 노트에 이 흐름을 설명한다. 예외가 적용되지 않으면 4.8을 충족하는 인증 수단이 필요하다. [App Store 심사 지침 4.8](https://developer.apple.com/app-store/review/guidelines/#login-services)
- 내부 테스트 트랙과 TestFlight에서 먼저 확인하고, 출시 후에는 스토어의 크래시·ANR, 서버 인증 오류, 푸시 전송 결과를 본다. 주요 기능에 장애가 생기면 진행 중인 출시를 중단하고 이전 정상 버전 기준으로 수정 후보를 재검증한다.

## 의존성 점검

Firestore를 통해 설치되는 `@grpc/grpc-js`만 1.14.7로 올렸다. npm 감사에서 높음 6건이 0건으로 줄었고 치명적 항목은 0건이다. 보통 32건은 `css-what`, `glob`, `minimatch` 및 상위 의존성에 전파된 항목이다. Expo·React Native 모듈 호환성을 유지하고, 상위 패키지에서 수정 버전을 채택할 때 잠금 파일과 재감사 결과를 확인한다. [gRPC 보안 권고](https://github.com/advisories/GHSA-m9gg-hp2v-232j) · [Firebase JS SDK](https://github.com/firebase/firebase-js-sdk/releases/tag/firebase%4013.5.0)
