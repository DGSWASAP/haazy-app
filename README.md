# Haazy

<img src="assets/images/logo.png" alt="Haazy 로고" width="144">

Haazy는 학교 친구들과 소통하고, 학교생활에 필요한 정보와 도움을 나누는 학생 커뮤니티 앱입니다.

[Google Play에서 Haazy 설치하기](https://play.google.com/store/apps/details?id=com.heepal.haazyrn)

회원가입에는 `@dgsw.hs.kr` 학교 이메일 인증이 필요합니다.

## 주요 기능

- **학교 커뮤니티** · 게시글과 댓글로 학교생활 이야기를 나눠요.
- **심부름** · 도움이 필요한 일을 올리거나 친구의 부탁을 도와줘요.
- **분실물** · 잃어버리거나 발견한 물건의 정보를 공유해요.
- **채팅** · 친구에게 메시지를 보내고 필요한 내용을 주고받아요.

---

## 🛠️ Tech Stack

- **Framework**: React Native 0.88 (Expo SDK 58)
- **Language**: JavaScript (Node.js 22.13 이상, 22 계열 기준)
- **Package Manager**: npm (`package-lock.json` 기반)
- **CI/CD Platform**: GitHub Actions
- **Build Engine**: EAS Build (Expo Application Services)

---

## 🚀 Getting Started

### 1. Repository Clone & Dependency Install

```bash
git clone https://github.com/DGSWASAP/haazy-app.git
cd haazy-app
npm install

```

### 2. Environment Variables (`.env`)

`.env.example`을 `.env.local`로 복사합니다. `EXPO_PUBLIC_API_BASE_URL`은 `src/constants/api.js`에서 읽습니다. 현재 개발·운영은 같은 API를 사용하고 EAS의 모든 빌드 프로필에도 해당 공개 주소를 지정합니다. 주소를 바꾸면 로컬 환경 파일과 `eas.json`을 함께 수정하세요. iOS OAuth와 모바일 푸시 변수는 [Google 로그인 설정](docs/google-login.md)과 아래 개발 빌드 안내를 참고하세요.

```bash
cp .env.example .env.local
```

Expo는 표준 `.env` 파일을 읽습니다. `expo export`는 production 환경을 사용하므로 `.env.production`이나 `.env.local`에 오래된 주소가 남아 있지 않은지 확인하세요. `EXPO_PUBLIC_` 값은 앱 번들에 공개되므로 비밀키를 넣으면 안 됩니다. Mock API 전환 기능은 없습니다.

### 3. Local Development

SDK 58에서 iOS 빌드는 iOS 16.4 이상과 Xcode 26.4 이상을 사용합니다. Android 빌드는 Android SDK 37이 필요합니다. 이전 SDK의 개발 빌드를 사용하던 기기는 SDK 58으로 다시 빌드해 설치합니다. [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/)

SDK가 다른 브랜치에서 전환한 뒤 Metro에 `UnableToResolveError`가 표시되면, 기존 Metro를 종료하고 프로젝트 폴더에서 `npm ci`를 실행해 잠금 파일의 의존성을 설치합니다. 이전 SDK에서 생성한 `android/`가 있으면 로컬 변경을 백업한 뒤 `npx expo prebuild --clean --platform android`로 생성하고 `npm run android`로 개발 빌드를 다시 설치합니다.

```bash
# Expo 개발 서버 실행 (캐시 초기화 포함)
npx expo start -c

```

웹에서는 `npm run web`로 실행합니다. 현재 배포 API는 `localhost:3000`을 허용합니다. 다른 주소에서 웹을 실행하려면 해당 주소를 백엔드 CORS 허용 목록에 추가해야 합니다.


### 4. 모바일 푸시 개발 빌드

- Android는 Firebase의 `google-services.json`을 `GOOGLE_SERVICES_JSON`에 파일 경로로 지정합니다. 로컬에서는 `credentials/android/google-services.json`도 인식합니다.
- iOS는 `GOOGLE_SERVICES_PLIST`에 `GoogleService-Info.plist` 경로를 지정하고 Firebase 프로젝트에 앱의 APNs 인증 키를 설정합니다. Android와 iOS의 앱 식별자는 `com.heepal.haazyrn`입니다.
- EAS에서는 빌드 환경에 같은 이름의 File 변수를 지정합니다. Firebase 파일을 변경한 뒤 개발 빌드를 다시 설치하고 마이페이지의 알림 설정에서 기기를 등록합니다.
- 서버 발송이 켜진 환경에서 다른 계정으로 채팅을 보내거나 심부름 상태를 바꾼 뒤 전경·백그라운드·종료 상태의 수신과 알림 탭 이동을 확인합니다.

---

## ⚙️ CI/CD Workflow & Automation

모든 PR과 `main`·`develop` push에서 lint, Jest, API/화면 회귀 테스트, Expo 의존성 호환성 검사, Android·iOS·Web 번들 내보내기를 실행합니다. 치명적 의존성 취약점이 발견되면 실패합니다. SDK 54 시점의 보안 점검과 수동 검증 범위는 [개발 점검 기록](docs/development-audit.md)에 정리합니다.

`main` push는 품질 검사를 통과한 뒤 기존 Android Preview APK EAS 빌드를 실행합니다. PR 검사는 EAS 토큰 없이 실행되며, 원격 빌드는 `EXPO_TOKEN` secret이 필요합니다. 저장소 브랜치 보호에서 `quality`를 필수 검사로 지정할 수 있습니다.

Google Play 및 App Store용 빌드의 설정, 검증 결과와 제출 조건은 [스토어 배포 점검](docs/release-readiness.md)에 정리합니다.

---

## 🛠️ Troubleshooting Guide

### 1. Node.js 버전 불일치로 인한 `eas-cli` 설치 실패

- **증상**: `@oclif/plugin-autocomplete` 등에서 `Expected version ">=22.0.0". Got "20.x"` 에러 발생
- **원인**: 최신 `eas-cli` 모듈 요구 사양이 Node.js 22 이상임
- **해결**: `.github/workflows/android-build.yml`에 `actions/setup-node@v4`를 추가하고 `node-version: 22` 명시

### 2. `Dependencies lock file is not found` (캐시 오류)

- **증상**: `Supported file patterns: package-lock.json` 안내와 함께 빌드 중단
- **원인**: `cache: 'npm'` 설정 후 `package-lock.json` 파일이 Git 추적에서 누락됨
- **해결**: 로컬에서 `npm install` 실행 후 `package-lock.json`을 Git에 커밋 & 푸시

### 3. Prebuild 중 아이콘 파일 경로 오류 (`ENOENT`)

- **증상**: `Prebuild failed: ENOENT: ... open './assets/images/icon.png'`
- **원인**: `app.json`에 명시된 이미지 경로와 실제 에셋 위치 불일치
- **해결**: `app.json` 파일 내부의 `icon`, `splash`, `adaptiveIcon` 경로를 프로젝트 실제 폴더 구조에 맞게 수정

### 4. GitHub Actions 워크플로우 미작동

- **점검**:

1. `.github/workflows/` 최상위 루트 경로에 YML 파일 위치 여부
2. `on.push.branches`에 명시된 브랜치명과 푸시 브랜치 일치 여부
3. GitHub Repository **Settings ➔ Actions ➔ General**에서 `Allow all actions` 설정 여부

---

## 📱 Testing & Installation

### Android (APK 설치)

1. GitHub Actions 빌드 완료 후 출력되는 링크/QR 코드를 통해 APK 파일 다운로드
2. 브라우저의 **'출처를 알 수 없는 앱 설치 허용'** 토글 활성화
3. Google Play Protect 경고 발생 시 **'무시하고 설치'** 선택
4. _(선택)_ 동일 패키지명 (`android.package`)의 이전 앱이 이미 설치되어 있다면 삭제 후 재설치

### iOS (macOS 실기기 직접 설치)

1. **개발 도구 설치**:

```bash
xcode-select --install
sudo gem install cocoapods

```

2. **iPhone 개발자 모드**: `설정 ➔ 개인정보 보호 및 보안 ➔ 개발자 모드` 켜기 후 재부팅
3. **Prebuild & Xcode 서명**:

```bash
npx expo prebuild --platform ios

```

생성된 `ios/*.xcworkspace`를 Xcode로 연 뒤 `Signing & Capabilities` 탭에서 **Personal Team** 선택 및 자동 서명 체크

4. **실기기 실행**:

```bash
npx expo run:ios --device

```

5. **개발자 신뢰**: iPhone `설정 ➔ 일반 ➔ VPN 및 기기 관리`에서 본인 Apple ID 신뢰 클릭 (7일마다 재갱신 필요)

## 폴더 구조

```text
app/
  _layout.js          # Safe Area와 상태 표시줄 등 공통 레이아웃
  index.js            # 세션 확인 후 홈 또는 로그인
  chat.js             # 선택한 대화의 채팅방 진입점
  info.js             # 대화 상대 정보 진입점
  features/           # 탭·인증 화면의 라우트 진입점
assets/               # 이미지 리소스
android/              # Android 네이티브 프로젝트
src/
  components/         # 공통 UI 및 커뮤니티 컴포넌트
  screens/            # 인증·커뮤니티·채팅 화면 구현
  constants/
    api.js            # API 기본 URL
    color.js          # 색상
    storageKeys.js    # 저장 키
    theme.js          # 테마 상수 재노출
    typography.js     # 폰트
  hooks/
    useColorScheme.js
  services/
    api/
      api.js          # 공통 HTTP 요청
      community/communityApi.js # 커뮤니티 API
    session.js        # 세션 저장·만료
    signupVerification.js # 임시 회원가입 인증
```

Expo Router가 경로로 인식하는 파일과 레이아웃은 `app/`에 둡니다. 화면 구현은
`src/screens/`, UI 컴포넌트는 `src/components/`에 두고 라우트에서 불러옵니다.
채팅 탭은 대화 목록을 표시하고, 선택한 대화는 `/chat`에서 열립니다.

## API 연동

2026-11-28에 확인한 Swagger의 111개 operation과 계약 검증 범위는 [API 연동 문서](docs/api-integration.md)를 참고하세요.

```bash
npm run test:api
npm run lint
npx expo export --platform all
```
