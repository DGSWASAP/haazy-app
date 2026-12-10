import { View } from 'react-native';

/**
 * 화면이 공통으로 사용하는 최상위 컨테이너입니다.
 */
export default function ScreenContainer({ children, style }) {
    return <View style={[{ flex: 1 }, style]}>{children}</View>;
}
