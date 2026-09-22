/**
 * 색상 시스템 단일 소스
 * - PALETTE: 원시 색상 (브랜드/무채색)
 * - SEMANTIC: 역할 기반 시맨틱 토큰 (컴포넌트에서 직접 사용)
 * - GRADIENTS: 그라데이션 프리셋
 * - LIGHT/DARK: 라이트/다크 모드 토큰 (useColorScheme에서 사용)
 */

// 1. 원시 색상 (Palette) - 로고에서 추출한 고유 Hex 코드
export const PALETTE = {
    // 브랜드 색상
    purple: "#4614B7", // 로고 좌측 하단 (보라)
    royalBlue: "#2C4FE2", // 로고 중앙 (로열 블루)
    electricBlue: "#2A81F6", // 로고 우측 상단 (밝은 파랑)

    // 무채색계열 (기본 UI용)
    white: "#FFFFFF",
    black: "#111111",
    gray100: "#F4F5F7",
    gray200: "#E4E7EC",
    gray300: "#E2E8F0",
    gray400: "#94A3B8",
    gray500: "#64748B",
    gray600: "#475569",
    gray700: "#334155",
    gray800: "#1E293B",
    gray900: "#0F172A",
};

// 2. 시맨틱 색상 토큰 (Semantic Tokens) - 컴포넌트에서 가져다 쓰는 색상
export const SEMANTIC = {
    // 브랜드/액션
    primary: PALETTE.royalBlue,
    primaryPurple: PALETTE.purple,
    primaryBlue: PALETTE.electricBlue,

    // UI 표면/배경
    background: PALETTE.white,
    surface: PALETTE.gray100,
    surfaceElevated: PALETTE.white,

    // 텍스트
    textPrimary: PALETTE.gray900,
    textSecondary: PALETTE.gray600,
    textDisabled: PALETTE.gray400,
    textInverse: PALETTE.white,

    // 보더/구분선
    border: PALETTE.gray300,
    borderStrong: PALETTE.gray400,

    // 상태
    error: "#FF4D4F",
    errorLight: "#FFF1F0",
    success: "#52C41A",
    successLight: "#F6FFED",
    warning: "#FAAD14",
    warningLight: "#FFFBE6",
    info: "#1890FF",
    infoLight: "#E6F7FF",

    // 상호작용
    overlay: "rgba(0, 0, 0, 0.5)",
    disabled: PALETTE.gray300,
    placeholder: PALETTE.gray400,
};

// 3. 그라데이션 프리셋
export const GRADIENTS = {
    primary: [PALETTE.purple, PALETTE.royalBlue, PALETTE.electricBlue],
    primaryHorizontal: [PALETTE.purple, PALETTE.royalBlue, PALETTE.electricBlue],
    subtle: [PALETTE.gray100, PALETTE.gray200],
};

// 4. 라이트/다크 모드 토큰 (useColorScheme 훅에서 사용)
export const LIGHT_COLORS = {
    text: SEMANTIC.textPrimary,
    background: SEMANTIC.background,
    tint: SEMANTIC.primary,
    icon: SEMANTIC.textSecondary,
    tabIconDefault: SEMANTIC.textSecondary,
    tabIconSelected: SEMANTIC.primary,
    // 추가 시맨틱 토큰들
    surface: SEMANTIC.surface,
    surfaceElevated: SEMANTIC.surfaceElevated,
    textPrimary: SEMANTIC.textPrimary,
    textSecondary: SEMANTIC.textSecondary,
    textDisabled: SEMANTIC.textDisabled,
    border: SEMANTIC.border,
    error: SEMANTIC.error,
    success: SEMANTIC.success,
    warning: SEMANTIC.warning,
    info: SEMANTIC.info,
    placeholder: SEMANTIC.placeholder,
    disabled: SEMANTIC.disabled,
};

export const DARK_COLORS = {
    text: "#ECEDEE",
    background: "#151718",
    tint: "#fff",
    icon: "#9BA1A6",
    tabIconDefault: "#9BA1A6",
    tabIconSelected: "#fff",
    // 추가 시맨틱 토큰들 (다크 모드용 조정)
    surface: "#1E1E1E",
    surfaceElevated: "#2C2C2C",
    textPrimary: "#F5F5F5",
    textSecondary: "#ADADAD",
    textDisabled: "#6E6E6E",
    border: "#3A3A3A",
    error: "#FF6B6B",
    success: "#69DB7C",
    warning: "#FFD43B",
    info: "#40A9FF",
    placeholder: "#6E6E6E",
    disabled: "#3A3A3A",
};

// 5. 통합 Colors 객체 (기존 theme.js의 Colors와 호환)
export const Colors = {
    light: LIGHT_COLORS,
    dark: DARK_COLORS,
};
