import Svg, { Circle, Path } from "react-native-svg";
import { View } from "react-native-web";
import { styles } from "./style";

/**
 * 아바타 우측 상단에 표시되는 실버 크라운(왕관) 뱃지
 */
export default function CrownBadge() {
  return (
    <View style={styles.crownContainer}>
      <Svg width={28} height={24} viewBox="0 0 28 24" fill="none">
        <Path
          d="M3 19L5.5 7.5L10.5 12.5L14 3.5L17.5 12.5L22.5 7.5L25 19H3Z"
          fill="#BFC3CB"
          stroke="#999EA8"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <Circle cx="14" cy="3.5" r="1.8" fill="#D6DAE2" />
        <Circle cx="5.5" cy="7.5" r="1.5" fill="#D6DAE2" />
        <Circle cx="22.5" cy="7.5" r="1.5" fill="#D6DAE2" />
      </Svg>
    </View>
  );
}
