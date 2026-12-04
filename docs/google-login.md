# Google 로그인

## 인증 흐름

로그인 화면에서 Google 인증 후 ID 토큰을 `POST /auth/user/google-login`의 `googleIdToken`에 전달한다. 서버가 검증하고 발급한 앱 토큰은 기존 `saveSession`에서 저장한다. `CurrentUserProvider`가 사용자 정보를 확인하면 홈으로 이동한다. Google 토큰은 별도로 저장하지 않는다.

현재 서버는 이미 연결된 Google 계정만 로그인시킨다. 기존 이메일 가입자도 Google 연결이 없으면 `GOOGLE_ACCOUNT_NOT_REGISTERED`가 발생할 수 있다. 앱은 이 경우 이메일·비밀번호 로그인을 안내한다. 별도 연결 API `POST /api/users/me/social/google`는 Bearer 토큰·현재 비밀번호·Google ID 토큰을 요구하며, 설정 → Google 계정 연결에서 현재 비밀번호 확인 후 Google 계정을 연결한다. 상세 상태는 [API 연동 현황](api-integration.md#서버에는-있고-앱에서-사용할-수-없는-기능)을 참고한다.

공개 Web Client ID는 `GET /auth/user/google-config`에서 가져온다. 앱에는 클라이언트 시크릿을 넣지 않는다.

## 로컬 환경

`.env.local` 또는 빌드 환경에 아래 값을 지정한다.

```dotenv
EXPO_PUBLIC_API_BASE_URL=https://haazy-aws.duckdns.org
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<Google Cloud의 iOS OAuth Client ID>
```

## Android

서버의 Web Client ID와 같은 Google Cloud 프로젝트에 Android OAuth 클라이언트를 등록한다. 패키지 이름은 `com.heepal.haazyrn`이며 실제 설치할 앱 서명 인증서의 SHA-1이 필요하다. 개발 빌드, 배포 빌드, Play App Signing의 인증서가 다르면 각각 등록한다.

개발 빌드가 아직 설치되어 있지 않다면 아래 명령으로 빌드해 설치한다.

```sh
npx expo run:android
```

개발 빌드가 설치되어 있다면 아래 명령으로 Metro를 실행하고 터미널에서 `a`를 눌러 에뮬레이터의 Haazy 앱을 연다.

```sh
npx expo start --dev-client
```

`Expo Go에서 실행 중입니다` 안내가 보이면 Haazy 개발 앱을 다시 연다. Haazy 개발 앱의 패키지는 `com.heepal.haazyrn`이고 Expo Go의 패키지는 `host.exp.exponent`다.

## iOS

Google Cloud에 번들 ID `com.heepal.haazyrn`의 iOS OAuth 클라이언트를 등록하고 그 Client ID를 `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`에 넣는다. `app.config.js`는 이 값에서 역순 URL scheme을 생성하여 SDK config plugin에 전달한다. 값이 없으면 iOS Google 로그인은 설정 안내를 표시한다.

```sh
npx expo run:ios
```

SDK 또는 Client ID를 변경하면 네이티브 앱을 다시 빌드해야 한다. Expo Go에서는 Google 로그인 버튼을 누르면 개발 빌드가 필요하다는 안내가 표시된다.

Expo Go는 `isRunningInExpoGo()`로 판별한다. SDK 58의 `executionEnvironment`는 개발 빌드에서도 `storeClient`일 수 있으므로 Google 로그인 지원 여부를 이 값으로 판단하지 않는다.

Android에서 오류 10이 표시되면 Google Cloud의 Android OAuth 클라이언트에 등록한 패키지 이름과 설치된 앱 서명 SHA-1, 서버가 제공하는 Web Client ID의 프로젝트를 확인한다. 네이티브 모듈 누락 안내가 표시되면 Google Sign-In SDK가 포함된 앱을 다시 빌드하고 설치한다.

## Web

서버의 Web OAuth 클라이언트에 배포 origin과 개발 origin을 승인된 JavaScript 원본으로 등록한다. `npm run web`의 로컬 기본값은 `http://localhost:3000`이다. 포트를 바꾸면 해당 origin도 등록한다. 운영 origin은 HTTPS를 사용한다. 백엔드 CORS에도 동일한 origin을 허용하여 공개 설정 조회와 로그인 POST가 브라우저에서 통과해야 한다.

Google Identity Services 공식 버튼이 팝업 인증을 수행한다. 브라우저에서 Google 스크립트를 차단하거나 설정 요청이 실패하면 재시도 버튼을 표시한다. 인증 팝업을 닫으면 현재 로그인 화면에서 다시 시도할 수 있다.

## 확인 절차

1. 각 플랫폼에서 Google 계정을 선택하고 서버 인증·프로필 확인 후 홈에 진입하는지 확인한다.
2. 계정 선택 취소, 네트워크 실패, Google Play 서비스 미지원과 잘못된 OAuth 설정에서 안내 후 재시도되는지 확인한다.
3. 로그인 연속 클릭과 이메일 로그인 동시 요청을 확인한다.
4. Google 인증 도중 다른 화면으로 이동한 뒤 돌아와도 이전 인증 결과가 새 세션을 생성하지 않는지 확인한다.

자동 테스트는 SDK 결과와 서버 경계를 mock하여 처리 로직을 검증한다. 실계정·Android/iOS 기기 인증은 해당 OAuth 등록과 설치 빌드로 별도 검증한다.

## 참고

- [Expo SDK 58 문서](https://docs.expo.dev/versions/v58.0.0/)
- [Google Sign-In Expo 설정](https://react-native-google-signin.github.io/docs/setting-up/expo)
- [Google Identity Services Web 버튼](https://developers.google.com/identity/gsi/web/guides/display-button)

네이티브 버튼의 Google 로고는 [Google 제공 이미지](https://developers.google.com/identity/images/g-logo.png)를 사용한다.
