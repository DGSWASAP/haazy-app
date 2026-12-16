import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { PALETTE } from "../../../constants/theme/color";
import { FONT_SIZE } from "../../../constants/theme/typography";

export default function Shift({
  icon,
  title,
  subtitle,
  value,
  onPress,
  isSwitch = false,
  switchValue = false,
  onValueChange,
  showChevron = true,
  destructive = false,
  titleNote,
}) {
  const content = (
    <View style={styles.container}>
      <View style={styles.leftContainer}>
        {icon && <View style={styles.iconWrap}>{icon}</View>}
        <View style={styles.textContainer}>
          <Text style={[styles.title, destructive && styles.destructiveText]}>
            {title}
            {titleNote ? <Text style={styles.titleNote}> {titleNote}</Text> : null}
          </Text>
          {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
        </View>
      </View>

      <View style={styles.rightContainer}>
        {value && <Text style={styles.valueText}>{value}</Text>}
        {isSwitch ? (
          <Switch
            value={switchValue}
            onValueChange={onValueChange}
            trackColor={{ false: PALETTE.gray300, true: PALETTE.green }}
            thumbColor={PALETTE.white}
          />
        ) : (
          showChevron && (
            <Ionicons
              name="chevron-forward"
              size={18}
              color={destructive ? "#FF4D4F" : PALETTE.gray400}
            />
          )
        )}
      </View>
    </View>
  );

  if (onPress && !isSwitch) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
        onPress={onPress}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={styles.pressable}>{content}</View>;
}

const styles = StyleSheet.create({
  pressable: {
    width: "100%",
    minHeight: 48,
    paddingVertical: 12,
  },
  pressed: {
    opacity: 0.65,
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  leftContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconWrap: {
    width: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  textContainer: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: "400",
    color: "#111111",
  },
  destructiveText: {
    color: "#FF4D4F",
    fontWeight: "600",
  },
  titleNote: {
    fontSize: 11,
    fontWeight: "400",
    color: "#737373",
  },
  subtitle: {
    fontSize: FONT_SIZE.xs || 12,
    color: "#8E8E93",
    marginTop: 2,
  },
  rightContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  valueText: {
    fontSize: 14,
    color: "#8E8E93",
  },
});
