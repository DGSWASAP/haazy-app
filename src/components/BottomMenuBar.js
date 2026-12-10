import { BlurView } from "expo-blur";
import { useEffect, useState } from "react";
import { Image, Keyboard, Platform, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import LiquidGlassBackdrop from "../../modules/liquid-glass-backdrop";
import { CompassGlyph, NavHomeGlyph, PlusGlyph, SendGlyph } from "./FigmaIcons";

const BRAND = require("../../assets/figma/brand.png");

const ITEMS = [
  { routeName: "home/Home", label: "커뮤니티", center: 54, icon: "plus", size: 28, top: 19 },
  { routeName: "errands", label: "대신해요", center: 130, icon: "compass", size: 28, top: 19 },
  { routeName: "chat", label: "채팅", center: 195, icon: "send", size: 24, top: 22 },
  { routeName: "main", label: "홈", center: 265, icon: "home", size: 26, top: 20 },
  { routeName: "my-page", label: "마이페이지", center: 338, icon: "brand", size: 35, top: 16 },
];

function MenuIcon({ item, size }) {
  if (item.icon === "brand") {
    return <Image source={BRAND} resizeMode="cover" style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  if (item.icon === "compass") return <CompassGlyph size={size} />;
  if (item.icon === "plus") return <PlusGlyph size={size} />;
  if (item.icon === "send") return <SendGlyph size={size} />;
  return <NavHomeGlyph size={size} />;
}

export default function BottomMenuBar({ state, descriptors, navigation }) {
  const { width } = useWindowDimensions();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardVisible(true),
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const activeName = state.routes[state.index]?.name;
  if (keyboardVisible || activeName === "random-matching") return null;

  const visibleItems = ITEMS.map(item => ({
    item,
    route: state.routes.find(candidate => candidate.name === item.routeName),
  })).filter(entry => entry.route);
  const scale = Math.min(width / 402, 1);
  const selected = ITEMS.find(item => item.routeName === activeName);
  const s = value => value * scale;
  const left = (width - s(380)) / 2;
  const refreshKey = `${activeName}:${state.index}`;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { left, bottom: s(23), width: s(380), height: s(65) }]}
    >
      {Platform.OS === "android" ? (
        <>
          <View pointerEvents="none" style={[styles.glassBase, { left: s(10), width: s(370), height: s(65), borderRadius: s(50) }]} />
          <LiquidGlassBackdrop
            pointerEvents="none"
            cornerRadius={s(50)}
            refreshKey={refreshKey}
            glassOpacity={0.1}
            tintOpacity={0.52}
            blurRadius={0}
            lensSize={0}
            lensDepth={0}
            style={[styles.backdropGlass, { left: s(10), width: s(370), height: s(65) }]}
          />
        </>
      ) : (
        <BlurView
          intensity={0}
          tint="light"
          experimentalBlurMethod="dimezisBlurView"
          pointerEvents="none"
          style={[styles.glassBase, { left: s(10), width: s(370), height: s(65), borderRadius: s(50) }]}
        />
      )}

      {selected ? (
        <View
          pointerEvents="none"
          style={[
            styles.selectedPill,
            { left: s(selected.center - 40.5), top: s(3), width: s(81), height: s(59), borderRadius: s(50) },
          ]}
        />
      ) : null}

      {visibleItems.map(({ item, route }) => {
        const options = descriptors[route.key]?.options || {};
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={options.tabBarAccessibilityLabel || item.label}
            accessibilityState={{ selected: activeName === route.name }}
            onPress={() => {
              const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (activeName !== route.name && !event.defaultPrevented) navigation.navigate(route.name, route.params);
            }}
            onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
            style={({ pressed }) => [
              styles.item,
              { left: s(item.center - 38), width: s(76), height: s(65) },
              pressed && styles.pressed,
            ]}
          >
            <View
              pointerEvents="none"
              style={[
                styles.icon,
                {
                  left: s(38 - item.size / 2),
                  top: s(item.top),
                  width: s(item.size),
                  height: s(item.size),
                  borderRadius: item.icon === "brand" ? s(item.size / 2) : 0,
                },
              ]}
            >
              <MenuIcon item={item} size={s(item.size)} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: undefined,
    alignSelf: "center",
    overflow: "visible",
    zIndex: 20,
  },
  glassBase: {
    position: "absolute",
    top: 0,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.52)",
  },
  backdropGlass: {
    position: "absolute",
    top: 0,
    backgroundColor: "transparent",
  },
  selectedPill: {
    position: "absolute",
    backgroundColor: "rgba(205,205,205,0.26)",
  },
  item: {
    position: "absolute",
    top: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.65 },
});
