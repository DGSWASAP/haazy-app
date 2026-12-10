# 사진으로 게시글 초안 작성 (#26)

신규 작성 화면에서 사진을 최대 10장 미리 볼 수 있다. 체크한 한 장을 골라 `초안 생성`을 누르고 외부 AI 전송에 동의하면 초안을 받는다. 분실물·습득물·심부름은 생성된 내용을 본문 입력란에 바로 채우고, 커뮤니티는 검토 창에서 제목과 본문 초안을 확인한 뒤 적용한다. 게시글 등록은 작성 화면의 저장 버튼으로 진행한다.

## 계약과 설계

- 배포된 OpenAPI의 `POST /api/ai/post-drafts`를 기존 세션·Bearer 요청 계층으로 호출한다. multipart에는 `image`만 넣고 `postType`, 선택적 `context`(최대 1,000자)는 배포 명세와 Spring `@RequestParam`에 맞게 query로 전달한다. multipart Content-Type과 boundary는 플랫폼이 설정한다.
- ImagePicker에서 JPEG/PNG이고 크기를 확인할 수 있는 1바이트~5MiB 사진만 허용한다. Web은 picker의 `File`을 전송하고, Android/iOS는 선택한 URI를 `expo-file-system`의 `File`로 열어 Expo SDK 58의 multipart 요청에 첨부한다. 실제 이미지 디코딩과 메타데이터 제거는 서버가 담당한다.
- 서버 서비스 소스는 최초 응답 및 언어 재시도를 포함한 브라우저 대기 65초를 명시한다. 공통 요청은 기본 10초를 유지하고 AI 요청만 65초를 사용하며 기존 AbortSignal 전달·정리는 유지한다.
- 응답은 비어 있지 않은 제목(최대 100자)과 본문(최대 2,000자)을 확인한다. 심부름 입력란은 초안과 동일하게 본문 2,000자를 허용한다.
- 공유 `PhotoPostDraft`가 사진 미리보기, 전송할 사진 선택, 초안 생성을 담당한다. 외부 AI 전송과 본문 반영은 동의 창에서 안내한다. 분실물·습득물·심부름은 본문을 채운 뒤에도 선택한 사진을 다시 사용할 수 있다.
- 중복 생성은 ref로 막고, 화면 이탈·계정 변경·제목/내용/유형 변경은 요청을 중단하고 초안을 폐기한다. 동의 창을 닫으면 전송하지 않으며, 검토 창을 닫으면 초안을 적용하지 않는다. 응답 및 적용 시 세션 identity revision을 다시 확인한다. 갱신된 토큰은 같은 계정으로 취급한다. 실패 시 기존 글은 유지한다.
- 401/413/422/429/503/504와 형식 오류를 한국어로 알린다. 재시도와 게시 여부는 사용자가 결정한다. 사진은 게시물 첨부로 저장되지 않는다.

## 구현 순서와 확인

1. multipart API와 입력·출력 검증을 추가한다.
2. 공용 동의·검토 컴포넌트를 만들고 실제 세 작성기에 연결한다.
3. 전송 동의·적용·취소·실패·늦은 응답·세션 종료를 UI 테스트로 확인한다.
4. API 테스트에서 Web/native multipart, Bearer, query, Content-Type 미지정, 길이/형식, timeout 분리, 취소와 세션 변경을 확인한다.
5. lint, Jest, API, Expo SDK 호환성, Android/iOS/Web export를 실행하고 로컬 Web fixture에서 실제 입력·생성·적용을 확인한다.

스크린샷은 가짜 세션과 로컬 응답을 사용하는 Web 미리보기다. 외부 AI 호출과 실제 게시물 저장은 실행하지 않는다. 네이티브 실제 기기 사진 선택과 실제 AI 품질은 별도 확인이 필요하다.

## 화면 검증 자료

- [기존 작성기](../screenshots/issue-26/before.png), [사진 선택](../screenshots/issue-26/after.png), [전송 동의](../screenshots/issue-26/consent.png), [초안 검토](../screenshots/issue-26/review.png), [명시적 적용](../screenshots/issue-26/applied.png).
- SDK54 Web ImagePicker의 파일 입력 이벤트에 fixture PNG를 제공하고 실제 multipart 생성 요청·검토·제목/본문 반영을 확인했다. 동의 전에는 초안 요청이 없고, 적용 후에도 게시 요청은 보내지 않았다. 외부 AI·실제 서버 쓰기 요청은 차단했다.
- 숨겨진 worktree 경로의 초기 Metro 출력은 정적 HTML과 client route context가 달라 신뢰하지 않았다. 동일한 소스를 `/tmp/haazy-ai26-build`에 복사해 의존성을 격리한 전체 export와 실제 client 상호작용으로 재검증했다.
