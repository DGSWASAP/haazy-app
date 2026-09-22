import { useColorScheme as useRNColorScheme } from "react-native";

/**
 * @typedef {'light' | 'dark' | null | undefined} ColorScheme
 */

/**
 * OS / 사용자 설정에 따른 현재 색상 스킴을 반환합니다.
 * React Native 표준 `useColorScheme`을 re-export 합니다.
 *
 * @returns {ColorScheme} 'light' | 'dark' | null (시스템이 색상 스킴을 알 수 없는 경우)
 */
export function useColorScheme() {
    return useRNColorScheme();
}
