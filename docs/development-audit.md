# 개발 점검 및 수정 기록

2026-11-07 갱신. Expo SDK 54를 유지한다. 이전 점검 이후 추가된 인증·프로필·심부름·채팅·분실물 변경과 검증 범위는 [현재 개발 현황](development-progress.md), 제품 정책·작업 순서는 [구현 로드맵](superpowers/plans/2026-11-07-implementation-roadmap.md)을 따른다.

## 현재 CI와 검사 범위

PR과 main/develop push에서 Node 22·npm ci·lint·Jest·Node API 테스트·Expo 호환성·Android/iOS/Web export·critical audit를 실행한다. main push에서만 이후 EAS Android preview APK를 빌드한다. quality 통과와 네이티브 바이너리/스토어 배포를 구분한다.

계약 테스트는 2026-11-07 AWS Swagger snapshot의 54개 operation 전체를 실제 서비스/이동 URL과 비교한다. HTTP 응답은 mock이며 실제 권한·메일·정산·푸시 검증이 아니다. 자세한 범위와 원본 근거는 [API 연동](api-integration.md)을 확인한다. 사용자 데이터 변경·원격 배포는 실행하지 않았다.

```sh
npm ci
npm run lint -- --no-cache
npm test -- --runInBand
npm run test:api
CI=1 EXPO_OFFLINE=0 npx expo install --check
EXPO_PUBLIC_API_BASE_URL=https://haazy-aws.duckdns.org npx expo export --platform all --max-workers 2
npm audit --json
npm audit --audit-level=critical
```

## SDK 54 호환 보안 패치

실행 시점의 npm audit 결과를 기준으로 상위 패키지가 이미 허용한 범위 안에서 lockfile만 갱신했다. package.json·Expo/React/React Native 버전 범위는 바꾸지 않았고 새 override나 SDK 강제 변경도 없다. npm ci로 실제 설치를 재구성하고 Expo 온라인 호환성 검사를 통과했다.

| 패키지          | 이전 → 적용 버전 | 소비 경로                       |
| --------------- | ---------------- | ------------------------------- |
| body-parser     | 2.3.0 → 2.4.0    | RN CLI 개발 서버 요청 처리      |
| launch-editor   | 2.14.1 → 2.14.2  | RN CLI 개발 도구의 편집기 실행  |
| node-forge      | 1.4.0 → 1.4.3    | Expo CLI 인증서·코드 서명       |
| qs              | 6.16.0 → 6.17.1  | body-parser query 처리          |
| undici          | 6.28.1 → 6.29.1  | Expo CLI HTTP/TLS/WebSocket     |
| brace-expansion | 2.1.4 → 2.1.7    | Expo CLI minimatch              |
| brace-expansion | 5.0.9 → 5.0.12   | fingerprint 및 lint의 minimatch |

재감사 결과는 **47건 → 41건: critical 0, high 5, moderate 26, low 10**이다. 상위 의존성에 전파된 패키지 수를 포함하므로 독립 취약점 41개를 뜻하지 않는다. 남은 직접 advisory 출처와 영향은 다음과 같다.

| 패키지               | 영향·후속 작업                                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| decode-uri-component | Router → query-string의 잘못된 URL 디코딩에 따른 서비스 거부, 런타임 영향 가능. 현재 0.2.x 소비는 CommonJS이며 패치 계열은 ESM이다. 상위 Router의 호환 변경 없이 강제 교체하지 않는다. [권고](https://github.com/advisories/GHSA-qr28-fpjm-wq7f) |
| image-size           | Metro 이미지 파서의 무한 루프. 수정 버전은 2.x이며 현재 Metro의 1.x API 소비와 호환 검증이 필요하다. 빌드 입력에 신뢰할 수 없는 이미지를 추가하지 않는다. [권고](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr)                              |
| deepmerge            | Expo 설정 도구의 객체 병합 시 prototype 오염. 현재 상위 버전 및 호환 패치 범위를 추적한다. [권고](https://github.com/advisories/GHSA-gcqx-w48m-w2h4)                                                                                             |
| glob                 | 빌드 도구 파일 탐색에서 취소 후 추가 탐색 가능. 현재 13.x의 호환 패치 범위를 추적한다. [권고](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4)                                                                                                 |
| minimatch            | Expo/lint 파일 패턴 처리에서 서비스 거부. 현재 9.x/10.x와 수정된 11.x 사이의 호환 변경이 필요하다. [권고](https://github.com/advisories/GHSA-g3hv-75wg-m249)                                                                                     |
| uuid                 | xcode 도구 등의 v3/v5/v6 버퍼 경계 검사. 기존 xcode 호출은 v4이며 취약 함수 사용을 확인하지 못했다. 상위 패키지 갱신으로 해소한다. [권고](https://github.com/advisories/GHSA-w5hq-g745-h8pq)                                                     |

기존 `postcss`·1.x `brace-expansion` override는 유지한다. 상위 의존성이 패치를 포함하면 제거한 뒤 설치·lint·테스트·번들을 검증한다. 현재 CI 차단 기준은 critical이며 high/moderate 해결을 뜻하지 않는다. `npm audit fix --force`가 제안하는 SDK 변경은 적용하지 않는다.

## 실제 기능의 남은 조건

채팅 송신·실시간·읽음, 실제 푸시, 공개 프로필·정확한 통계, 보상 확보·정산·가입 포인트, 사진·완료 상태 변경, 신고·차단·탈퇴는 [서버 담당자 전달 사항](backend-handoff.md)의 계약과 통합 검증이 필요하다. 미구현 기능의 성공·문의 접수·잔액을 앱에서 합성하지 않는다. 랜덤 매칭 UI/UX와 보관 기간·운영 책임은 별도 결정 사항이다.
