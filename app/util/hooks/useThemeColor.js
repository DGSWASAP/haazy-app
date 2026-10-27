import { Colors } from '../theme/theme';
import { useColorScheme } from './useColorScheme';

/**
 * @typedef {import('react-native').ViewStyle['color'] | string} ColorValue
 * @typedef {import('../theme/theme').ColorTokens} ColorTokens
 * @typedef {keyof ColorTokens} ThemeColorName
 *
 * @typedef {Object} ThemeColorProps
 * @property {string} [light] - 라이트 모드에서 강제할 색상 (테마 무시)
 * @property {string} [dark]  - 다크 모드에서 강제할 색상 (테마 무시)
 */

/**
 * 현재 색상 스킴에 맞는 theme color를 반환합니다.
 * props로 light/dark를 넘기면 그 값을 우선 사용합니다.
 *
 * @param {ThemeColorProps} props - 색상 override (선택)
 * @param {ThemeColorName} name   - theme.js의 ColorTokens 키
 * @returns {string} 현재 스킴에 맞는 색상 값
 */
export function useThemeColor(props, name) {
    const scheme = useColorScheme() ?? 'light';
    const fromProps = props?.[scheme];
    if (fromProps) return fromProps;
    return Colors[scheme][name];
}
