import Svg, { Circle, Line } from "react-native-svg";

/**
 * 포인트 내역 전용 코인/토큰 아이콘
 */
export default function PointIcon() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke="#111111" strokeWidth="2" />
      <Circle cx="12" cy="12" r="4.5" fill="#111111" />
      <Line
        x1="12"
        y1="9.5"
        x2="12"
        y2="14.5"
        stroke="#DCE8FD"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </Svg>
  );
}
