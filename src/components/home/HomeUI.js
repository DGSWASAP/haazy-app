import Ionicons from "@expo/vector-icons/Ionicons";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import RandomMatchIcon from "../../../assets/images/figma/rmicon.svg";
import { IMAGES } from "../../constants/images";
import { SEMANTIC } from "../../constants/theme/color";
import { GlassSelectionGlyph, GlassSelectionIndicator, useReducedMotion } from "../GlassSelection";
import LiquidGlassBackdrop, { hasNativeLiquidGlass } from "../LiquidGlassBackdrop";
import ErrandStatusHint from "./ErrandStatusHint";
import styles, { TOGGLE_TAB_WIDTH } from "./styles";

export const HOME_VIEW_OPTIONS = [
  { value: "home", label: "홈", icon: "home-outline" },
  { value: "matching", label: "랜덤 매칭", Icon: RandomMatchIcon },
];

export function HomeToggle({ options, value, onChange, glass = false }) {
  const selectedIndex = options.findIndex(option => option.value === value);
  const animateSelection = selectedIndex >= 0;
  const reduceMotion = useReducedMotion(animateSelection);
  const inactiveColor = glass ? SEMANTIC.textSecondary : SEMANTIC.secondaryMuted;

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.toggle,
        glass ? styles.glassToggle : styles.toggleTrack,
        glass && !hasNativeLiquidGlass && styles.glassToggleFallback,
      ]}
    >
      {glass && <LiquidGlassBackdrop style={styles.toggleGlass} />}
      <View style={styles.toggleRow}>
        {animateSelection && (
          <GlassSelectionIndicator
            index={selectedIndex}
            itemWidth={TOGGLE_TAB_WIDTH}
            reduceMotion={reduceMotion}
            style={[styles.toggleSelected, glass && styles.glassToggleSelected]}
          />
        )}
        {options.map(({ value: optionValue, label, icon, Icon }, index) => {
          const selected = index === selectedIndex;
          const renderGlyph = active => {
            const color = active ? SEMANTIC.secondary : inactiveColor;
            return Icon ? (
              <Icon width={18} height={24} color={color} accessible={false} />
            ) : (
              <Ionicons name={icon} size={21} color={color} accessible={false} />
            );
          };

          return (
            <Pressable
              key={optionValue}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => onChange(optionValue)}
              style={styles.toggleTab}
            >
              {animateSelection ? (
                <GlassSelectionGlyph
                  width={Icon ? 18 : 21}
                  index={index}
                  selectedIndex={selectedIndex}
                  reduceMotion={reduceMotion}
                  style={styles.toggleGlyph}
                  renderGlyph={renderGlyph}
                />
              ) : (
                renderGlyph(selected)
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function SectionHeading({ title, onAll }) {
  return (
    <View style={styles.sectionHeading}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {onAll && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title} 전체보기`}
          onPress={onAll}
          style={styles.allButton}
        >
          <Text style={styles.allText}>전체보기</Text>
        </Pressable>
      )}
    </View>
  );
}

export function PreviewState({ loading, error, empty, onRetry }) {
  if (loading)
    return (
      <ActivityIndicator
        accessibilityLabel="목록 불러오는 중"
        style={styles.state}
        color={SEMANTIC.primary}
      />
    );
  if (error)
    return (
      <View style={styles.state}>
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="목록 다시 불러오기"
          onPress={onRetry}
          style={styles.retry}
        >
          <Text style={styles.body}>다시 불러오기</Text>
        </Pressable>
      </View>
    );
  return empty ? <Text style={styles.state}>{empty}</Text> : null;
}

export function PreviewCard({
  title,
  subtitle,
  status,
  matched = false,
  statusHint,
  thumbnail,
  onPress,
}) {
  const card = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}${status ? `, ${status}` : ""}`}
      onPress={onPress}
      style={({ pressed }) => [styles.previewCard, pressed && styles.pressed]}
    >
      {thumbnail ?? (
        <Image
          source={IMAGES.LOGO}
          resizeMode="contain"
          style={styles.previewLogo}
          accessible={false}
        />
      )}
      <View style={styles.previewText}>
        <Text style={styles.body} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.previewSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {status && (
        <View style={styles.statusBadge}>
          <View style={[styles.statusDot, matched && { backgroundColor: SEMANTIC.warning }]} />
        </View>
      )}
    </Pressable>
  );
  return statusHint === undefined ? (
    card
  ) : (
    <View style={styles.previewHintAnchor}>
      {card}
      <ErrandStatusHint visible={statusHint} />
    </View>
  );
}
