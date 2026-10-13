import { useWindowDimensions } from "react-native";

/**
 * 레이아웃 상수
 * useLayout 훅을 통해 동적으로 window 크기 접근 가능
 */
export const LAYOUT = {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 12,
    borderRadiusSm: 8,
    borderRadiusLg: 16,
    headerHeight: 56,
    tabBarHeight: 80,
    inputHeight: 48,
    buttonHeight: 52,
    iconSm: 20,
    iconMd: 24,
    iconLg: 32,
    spacing: {
        xs: 4,
        sm: 8,
        md: 16,
        lg: 24,
        xl: 32,
    },
};

/**
 * window 크기를 동적으로 가져오는 훅
 * @returns {{windowWidth: number, windowHeight: number, isLandscape: boolean, paddingHorizontal: number, paddingVertical: number, borderRadius: number, borderRadiusSm: number, borderRadiusLg: number, headerHeight: number, tabBarHeight: number, inputHeight: number, buttonHeight: number, iconSm: number, iconMd: number, iconLg: number, spacing: {xs: number, sm: number, md: number, lg: number, xl: number}}}
 */
export function useLayout() {
    const { width, height } = useWindowDimensions();
    return {
        windowWidth: width,
        windowHeight: height,
        isLandscape: width > height,
        ...LAYOUT,
    };
}

/**
 * 고정된 레이아웃 값만 필요할 때 사용 (초기 렌더링 등)
 * 주의: 앱 초기화 전 호출 시 기본값 반환
 */
export function getStaticLayout() {
    // Dimensions.get('window')는 초기화 후 사용 가능
    // 여기서는 기본값 제공
    return {
        windowWidth: 375,
        windowHeight: 812,
        isLandscape: false,
        ...LAYOUT,
    };
}
