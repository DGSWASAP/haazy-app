# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.

PR / 이슈 생성은 [Git 작업 규칙](docs/git-workflow.md)에 따른다.

## 코드베이스 탐색 및 분석 규칙 (Graphify 필수 사용)

프로젝트의 구조 파악, 함수 호출 관계 추적, 기능 위치 검색 시 **일반 파일 탐색(grep, find, 전체 파일 읽기)보다 `graphify` 조회를 최우선으로 실행**할 것.

1. **전체 구조 파악**: 탐색 시작 시 `graphify-out/GRAPH_REPORT.md`를 먼저 확인해 핵심 모듈과 허브 노드를 파악한다.
2. **질의 및 경로 추적**: 
   - 특정 개념이나 기능 위치 질의: `graphify query "<질문>"`
   - 특정 클래스/함수 상세 구조 확인: `graphify explain "<노드명>"`
   - 두 모듈/기능 간의 연결 경로 추적: `graphify path "<출발>" "<도착>"`
3. **최소 파일 읽기**: 그래프 조회로 정확한 파일과 라인 범위가 특정된 후에만 실제 소스 파일을 `Read`한다.
4. **그래프 최신화**: 대규모 코드 수정이나 파일 추가 후에는 `graphify update`를 실행해 그래프를 갱신한다.
