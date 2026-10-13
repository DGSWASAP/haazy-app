# haazy-app

React Native (Expo) 기반의 cross-platform 애플리케이션 프로젝트입니다. GitHub Actions와 EAS Build를 연동하여 자동화된 CI/CD 파이프라인이 구축되어 있습니다.

---

## 🛠️ Tech Stack

- **Framework**: React Native (Expo Managed Workflow)
- **Language**: JavaScript (Node.js v22)
- **Package Manager**: npm (`package-lock.json` 기반)
- **CI/CD Platform**: GitHub Actions
- **Build Engine**: EAS Build (Expo Application Services)

---

## 🚀 Getting Started

### 1. Repository Clone & Dependency Install

```bash
git clone https://github.com/your-org/haazy-app.git
cd haazy-app
npm install

```

### 2. Environment Variables (`.env`)

프로젝트 루트에 `.env` 또는 `.env.local` 파일을 생성하고 아래 환경 변수를 설정합니다.

```bash
# API Base URL
EXPO_PUBLIC_API_BASE_URL=https://api.example.com
EXPO_PUBLIC_API_ENV=development
EXPO_PUBLIC_USE_MOCK_API=false

# Feature Flags & Analytics
EXPO_PUBLIC_ANALYTICS_ENABLED=false
EXPO_PUBLIC_APP_VARIANT=haazy-rn

# EAS Project ID
EXPO_PUBLIC_EAS_PROJECT_ID=your-eas-project-id-here

```

### 3. Local Development

```bash
# Expo 개발 서버 실행 (캐시 초기화 포함)
npx expo start -c

```

---

## ⚙️ CI/CD Workflow & Automation

본 프로젝트는 `main` 브랜치에 코드 `push` 시 GitHub Actions가 이를 감지하여 **Android Preview APK**를 자동으로 빌드합니다.

### Workflow Configuration (`.github/workflows/android-build.yml`)

```yaml
name: Android EAS Build

on:
    push:
        branches:
            - main

jobs:
    build:
        runs-on: ubuntu-latest
        steps:
            - name: Checkout repository
              uses: actions/checkout@v4

            - name: Setup Node.js
              uses: actions/setup-node@v4
              with:
                  node-version: 22
                  cache: "npm"

            - name: Setup Expo and EAS
              uses: expo/expo-github-action@v8
              with:
                  eas-version: latest
                  token: ${{ secrets.EXPO_TOKEN }}
                  eas-cache: true
                  packager: npm

            - name: Install dependencies
              run: npm ci

            - name: Build Android App
              run: eas build --platform android --profile preview --non-interactive
```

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
  index.js            # 커뮤니티 화면
assets/               # 이미지 리소스
android/              # Android 네이티브 프로젝트
src/
  components/         # 공통 UI 및 커뮤니티 컴포넌트
  constants/
    api.js            # API 기본 URL
    color.js          # 색상
    storageKeys.js    # 저장 키
    theme.js          # 테마 상수 재노출
    typography.js     # 폰트
  hooks/
    useColorScheme.js
  services/
    api.js            # 공통 HTTP 요청
    communityApi.js   # 커뮤니티 API
```

화면 파일은 `app/`, 재사용 코드는 `src/`에 둡니다.

## API 연동

현재 Swagger의 36개 API와 화면 연결, 소셜 로그인 SDK 연결 방법, 검증 범위는 [API 연동 문서](docs/api-integration.md)를 참고하세요.

```bash
npm run test:api
npm run lint
npx expo export --platform all
```
