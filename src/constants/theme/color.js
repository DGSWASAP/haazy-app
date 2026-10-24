/**
 * 색상 시스템 단일 소스
 * - PALETTE: 원시 색상 (브랜드/무채색 - logo-char.svg 및 wordmark-deco.svg 기반)
 * - SEMANTIC: 역할 기반 시맨틱 토큰 (컴포넌트에서 직접 사용)
 * - GRADIENTS: 그라데이션 프리셋
 * - LIGHT/DARK: 라이트/다크 모드 토큰 (useColorScheme에서 사용)
 */

// 1. 원시 색상 (Palette) - logo-char.svg 및 브랜드 에셋에서 추출한 고유 Hex 코드
export const PALETTE = {
  // 브랜드 시그니처 색상 (Primary: logo-char의 스파클 & 워드마크 데코 그린)
  green: "#05BA6B", // 시그니처 스타 그린 (Sparkle / Deco)
  greenDark: "#049354", // 누름/호버 상태용 딥 그린
  greenLight: "#E6F8F0", // 배경/배지용 연한 틴트 그린
  softGreen: "#6FCF97", // 소프트 그린 (아이콘용)

  // 캐릭터 본체 색상 (Secondary: logo-char 본체 딥 차콜 & 섀도우)
  charcoal: "#1C1C1C", // 캐릭터 본체 딥 차콜 (Secondary 메인)
  charcoalLight: "#2C2C2C", // 캐릭터 명암 하이라이트
  shadowGray: "#979797", // 캐릭터 발밑 그림자 (Muted)

  // 서브 악센트 (아이콘 에셋용)
  skyBlue: "#56CCF2", // 서브 아이콘 블루 (Heart)

  // 레거시 호환
  royalBlue: "#05BA6B", // 이전 참조 코드 호환
  electricBlue: "#05BA6B",
  purple: "#1C1C1C",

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
  primary: PALETTE.green, // #05BA6B (시그니처 그린)
  primaryDark: PALETTE.greenDark, // #049354
  primaryLight: PALETTE.greenLight, // #E6F8F0
  secondary: PALETTE.charcoal, // #1C1C1C (캐릭터 본체 딥 차콜)
  secondaryLight: PALETTE.charcoalLight, // #2C2C2C
  secondaryMuted: PALETTE.shadowGray, // #979797 (그림자)

  // 서브 악센트
  accentBlue: PALETTE.skyBlue,
  accentGreen: PALETTE.softGreen,

  // 레거시 호환
  primaryPurple: PALETTE.charcoal,
  primaryBlue: PALETTE.green,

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
  border: PALETTE.gray500,
  borderStrong: PALETTE.black,

  // 상태
  error: "#FF4D4F",
  errorLight: "#FFF1F0",
  success: PALETTE.green,
  successLight: PALETTE.greenLight,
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
  primary: [PALETTE.green, PALETTE.softGreen],
  primaryHorizontal: [PALETTE.green, PALETTE.softGreen],
  accent: [PALETTE.green, PALETTE.skyBlue],
  charcoal: [PALETTE.charcoal, PALETTE.charcoalLight],
  subtle: [PALETTE.gray100, PALETTE.gray200],
};

// 4. 라이트/다크 모드 토큰 (useColorScheme 훅에서 사용)
export const LIGHT_COLORS = {
  text: SEMANTIC.textPrimary,
  background: SEMANTIC.background,
  tint: SEMANTIC.primary,
  primary: SEMANTIC.primary,
  secondary: SEMANTIC.secondary,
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
  tint: PALETTE.green,
  primary: PALETTE.green,
  secondary: PALETTE.charcoalLight,
  icon: "#9BA1A6",
  tabIconDefault: "#9BA1A6",
  tabIconSelected: PALETTE.green,
  // 추가 시맨틱 토큰들 (다크 모드용 조정)
  surface: "#1E1E1E",
  surfaceElevated: "#2C2C2C",
  textPrimary: "#F5F5F5",
  textSecondary: "#ADADAD",
  textDisabled: "#6E6E6E",
  border: "#3A3A3A",
  error: "#FF6B6B",
  success: PALETTE.green,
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
