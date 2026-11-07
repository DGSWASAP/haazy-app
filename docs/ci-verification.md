# Git 파일만으로 재현한 품질 검사

2026-11-08, 소스 커밋 `6fe2ce9`를 `git archive`로 임시 폴더에 추출해 검사했다. 환경은 macOS arm64, Node **22.23.4**, npm **10.9.10**, Expo SDK 54다. GitHub Actions의 Node 22·npm 10 계열과 같은 명령을 사용했다. Ubuntu의 실제 원격 실행이나 EAS 네이티브 빌드 결과는 아니다.

## 확인한 범위

- 개인 `.env*`, 기존 `node_modules`, 미커밋 파일 없이 `npm ci`로 설치했다.
- `wordmark-deco.svg`는 Git에 포함돼 있다. 사용자 작업 중인 `src/screens/ErrandsScreen.js` 이동은 사본에 포함되지 않으며, Git에 기록된 원래 화면이 있는 상태로 검사했다.
- export에 쓰는 공개 API 주소는 EAS production과 같은 `https://haazy-aws.duckdns.org`로 명시했다. 토큰·비밀번호·개인 환경 값을 복사하지 않았다.

| 명령                                             | 결과                                               |
| ------------------------------------------------ | -------------------------------------------------- |
| `npm ci`                                         | 성공                                               |
| `npm run lint -- --no-cache`                     | 오류·경고 없음                                     |
| `npm test -- --runInBand`                        | 19 suites, 141 tests 통과                          |
| `npm run test:api`                               | 64 tests 통과                                      |
| `CI=1 EXPO_OFFLINE=0 npx expo install --check`   | 호환성 검사 통과                                   |
| `npx expo export --platform all --max-workers 2` | Android·iOS·Web export 성공                        |
| `npm audit --audit-level=critical --json`        | exit 0, critical 0 / high 5 / moderate 26 / low 10 |

남은 41건은 전파된 패키지 수를 포함하며 안전성 전체를 보증하지 않는다. [감사 기록](development-audit.md)에 영향과 후속 조치를 정리했다. 계약 테스트는 mock 응답을 사용하고 실계정의 데이터는 변경하지 않았다.

## 재현

Node 22·npm 10 환경에서 아래 명령을 실행한다. 작업 트리의 미커밋 파일은 복사되지 않는다. 임시 폴더를 지우기 전에 필요한 결과를 보관한다.

```sh
(
  set -euo pipefail
  ci_dir=$(mktemp -d)
  git archive HEAD | tar -x -C "$ci_dir"
  cd "$ci_dir"
  npm ci
  npm run lint -- --no-cache
  npm test -- --runInBand
  npm run test:api
  CI=1 EXPO_OFFLINE=0 npx expo install --check
  EXPO_PUBLIC_API_BASE_URL=https://haazy-aws.duckdns.org npx expo export --platform all --max-workers 2
  npm audit --audit-level=critical
)
```

## 남은 실행 증거

현재 선택된 Apple 개발 경로는 `/Library/Developer/CommandLineTools`이며 `xcrun simctl`을 찾지 못했다. `adb`도 현재 PATH에 없다. 이 환경에서 실기기·시뮬레이터 검증을 실행했다고 표시하지 않는다. 네이티브 도구/기기와 안전한 테스트 계정이 준비되면 [20개 이슈 추적표](issue-status.md)의 권한·네트워크·키보드·화면 전환·푸시·정산 통합 검증을 수행한다.

현재 변경을 원격으로 푸시하거나 workflow를 실행하지 않았다. 과거 원격 `quality` 성공과 이번 소스의 깨끗한 로컬 재현을 구분한다.
