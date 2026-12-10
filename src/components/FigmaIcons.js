import { SvgXml } from "react-native-svg";
import {
  homeSwitchIconSvg,
  matchSwitchIconSvg,
  navCompassSvg,
  navHomeSvg,
  navPlusSvg,
  navSendSvg,
  profileSvg,
  searchSvg,
} from "./figmaSvgData";

function recolor(xml, source, color) {
  return xml.replaceAll(source, color);
}

export function HomeGlyph({ size = 20, color = "#111111" }) {
  const xml = recolor(homeSwitchIconSvg, "black", color);
  return <SvgXml xml={xml} width={size} height={size} />;
}

export function MatchGlyph({ width = 21, height = 27, color = "#111111" }) {
  const xml = recolor(matchSwitchIconSvg, "#BEBEBE", color);
  return <SvgXml xml={xml} width={width} height={height} />;
}

export function SearchGlyph({ size = 18 }) {
  return <SvgXml xml={searchSvg} width={size} height={size} />;
}

export function ProfileGlyph({ size = 30, color = "white" }) {
  const xml = recolor(profileSvg, "white", color);
  return <SvgXml xml={xml} width={size} height={size} />;
}

export function CompassGlyph({ size = 28 }) {
  return <SvgXml xml={navCompassSvg} width={size} height={size} />;
}

export function NavHomeGlyph({ size = 26 }) {
  return <SvgXml xml={navHomeSvg} width={size} height={size} />;
}

export function PlusGlyph({ size = 28 }) {
  return <SvgXml xml={navPlusSvg} width={size} height={size} />;
}

export function SendGlyph({ size = 24 }) {
  return <SvgXml xml={navSendSvg} width={size} height={size} />;
}
