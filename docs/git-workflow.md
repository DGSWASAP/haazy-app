# Development

- **개발 흐름**: 기능/오류 개발/개선 전에 모든 각 기능에 대해서 Issue 및 브랜치 생성 후 개발하며, 개발 완료 시 PR 등록 후 해당 PR을 검토 및 리뷰하고 개선된 기능이 의도대로 정상적으로 작동할 때까지 개발과 검토를 반복.

# GitHub Issue Body Format

이 프로젝트에서 GitHub 이슈 본문을 작성할 때는 아래 형식을 따른다. 답이 없는 섹션은 `_No response_`로 채운다.


## 템플릿
- `.github/workflows/ISSUE_TEMPLATE`에 따른다.
  - `feature_request`: 기능 구현
  - `enhancement`: 기능 개선
  - `bug_report`: 예기치 못한 동작이나 오류


# GitHub Pull Request Body Format

## PR 작성 템플릿

- 제목 예시: `[Feature] Swagger 전체 API 연동 및 인증·커뮤니티·심부름 화면 구현`
- PR 본문 작성 예시는 `.github/workflows/PULL_REQEST_TEMPLATE.md`에 따릅니다.

## PR 규칙

### 1. PR 제목 규칙

- **형식**: `[태그] 작업 요약` (필요 시 `#이슈번호` 추가)
  - 예시: `[Feature] Swagger 전체 API 연동 및 인증·커뮤니티·심부름 화면 구현`
  - 예시: `[Fix] 세션 만료 시 로그인 화면 무한 리다이렉트 현상 수정 (#5)`
- **태그 목록**:
  - `[Feature]`: 새로운 기능 구현
  - `[Fix]`: 버그 수정
  - `[Enchancement]`: 동작 변경 없는 코드 리팩토링 및 구조 개선
  - `[Style]`: 코드 포맷팅, 세미콜론 수정 등 (로직 변경 없음)
  - `[Docs]`: 문서 작성 및 수정 (README, docs 등)
  - `[Test]`: 테스트 코드 추가 및 수정
  - `[Chore]`: 빌드 설정, 의존성 업데이트, 환경 설정 변경 등
  - `[CI]`: GitHub Actions 등 CI/CD 워크플로우 수정
- 제목은 작업의 목적과 범위를 명확히 알 수 있도록 서술어/명사형으로 간결하게 작성합니다.

### 2. PR 본문 작성 규칙

- **변경 내용**: 해당 브랜치에서 작업한 기능을 10이내의 하이픈을 이용한 문장형으로 작성합니다.
- **빈 섹션 처리**: 작성할 내용이 없거나 해당되지 않는 섹션은 비워두지 않고 `_No response_`로 명시합니다.
- **이슈 연결 (필수)**: `### 개요`에 관련 이슈 번호와 자동 종료 키워드(`Closes #이슈번호`, `Fixes #이슈번호`, `See also #이슈번호`)를 반드시 명시합니다.
- **테스트 방법**: 해당 브랜치에서 테스트한 방법을 선택합니다.
- **스크린샷 / 시연 영상**:
  - 중요 UI 변경만 업로드하며, PR 본문에 사용된 screenshot을 로컬에 저장하거나, github에 업로드하지 않습니다.
  - UI와 무관한 로직/API/설정 변경인 경우 `_No response_`로 작성합니다.
- **체크리스트**: 지켜진 체크리스트를 표시합니다.
- **리뷰어 전달 사항**:
  - 중점 리뷰 요청 사항(상태 관리, 보안 취약점, 성능 고려 사항 등)이나 특정 테스트/재현 방법이 있다면 자세히 공유합니다.

### 3. 브랜치 전략 및 타겟 브랜치

- **브랜치 네이밍 컨벤션**:
  - 기능 개발: `feature/#{issue-number}-{feature-name}` (예: `feature/#5-auth-UI-enhance`)
  - 버그 수정: `fix/#{issue-number}-{bug-name}` 또는 `fix/{description}` (예: `fix/development-audit`)
  - 기타: `refactor/...`, `docs/...`, `chore/...`
- **타겟 (Base) 브랜치**:
  - 일반 작업 PR의 기본 타겟 브랜치는 항상 **`develop`** 브랜치입니다.
  - 프로덕션 배포/릴리즈 목적의 PR에 한해서만 `develop` -> **`main`**으로 생성합니다.
- **최신 상태 유지 및 충돌 해결**:
  - PR 제출 전(또는 리뷰 중) 최신 `develop` 브랜치를 작업 브랜치로 병합(merge 또는 rebase)하여 충돌(Conflict)이 없는 상태를 유지해야 합니다.

### 4. PR 전 로컬 검증 (CI 통과 필수 조건)

GitHub Actions 품질 검사 파이프라인 통과를 위해, PR을 올리기 전 로컬에서 아래 검증을 반드시 수행하고 통과해야 합니다.

```bash
npm run lint -- --no-cache        # ESLint 린트 검사
npm test -- --runInBand           # Jest 회귀/단위 테스트
npm run test:api                  # Swagger API 연동 및 계약 테스트
npx expo install --check          # Expo SDK 호환성 검증
npx expo export --platform all    # Android/iOS/Web 번들 빌드 검증
```

- 불필요한 `console.log`, 미사용 import, 임시 주석 및 테스트용 코드가 남아있지 않은지 `git diff`로 최종 확인합니다.

### 5. PR 크기 및 리뷰·머지 원칙

- **단일 목적 (Single Responsibility)**: 하나의 PR은 하나의 이슈/목적에 집중합니다. 연관 없는 여러 작업을 하나의 PR에 묶지 않습니다.
- **리뷰 및 승인 기준**:
  - GitHub Actions CI (Quality and EAS Android Build) 검사가 모두 성공(Green)해야 합니다.
  - 최소 1명 이상의 팀원 승인(Approve)을 획득한 후 머지합니다.
- **머지 방식**:
  - 커밋 히스토리를 깔끔하게 유지하기 위해 기본적으로 **Squash and Merge**를 권장합니다. 머지 커밋 메시지에는 PR 번호와 핵심 요약이 포함되어야 합니다.
