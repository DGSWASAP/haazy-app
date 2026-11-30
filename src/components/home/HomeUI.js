import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import { IMAGES } from "../../constants/images";
import { SEMANTIC } from "../../constants/theme/color";
import LiquidGlassBackdrop, { hasNativeLiquidGlass } from "../LiquidGlassBackdrop";
import styles from "./styles";

export function HomeToggle({ options, value, onChange, glass = false }) {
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
      {options.map(({ value: optionValue, label, icon, Icon }) => {
        const selected = value === optionValue;
        const inactiveColor = glass ? SEMANTIC.textSecondary : SEMANTIC.secondaryMuted;
        const color = selected ? SEMANTIC.secondary : inactiveColor;
        return (
          <Pressable
            key={optionValue}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            onPress={() => onChange(optionValue)}
            style={[
              styles.toggleTab,
              selected && (glass ? styles.glassToggleSelected : styles.toggleSelected),
            ]}
          >
            {Icon ? (
              <Icon width={18} height={24} color={color} accessible={false} />
            ) : (
              <Ionicons name={icon} size={21} color={color} accessible={false} />
            )}
          </Pressable>
        );
      })}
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

export function PreviewCard({ title, subtitle, status, matched = false, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}${status ? `, ${status}` : ""}`}
      onPress={onPress}
      style={({ pressed }) => [styles.previewCard, pressed && styles.pressed]}
    >
      <Image source={IMAGES.LOGO} resizeMode="contain" style={styles.previewLogo} />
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
          <Text style={styles.statusText}>{status}</Text>
        </View>
      )}
    </Pressable>
  );
}
