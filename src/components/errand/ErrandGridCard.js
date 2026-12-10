import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { IMAGES } from "../../constants/images";
import { getErrandStatusLabel } from "../../constants/errands";
import { getLostStatusLabel } from "../../constants/lostFound";
import { getErrandPhotos } from "../../services/api/errand/errandApi";
import LostPhoto from "../lostFound/LostPhoto";
import { ErrandPhoto } from "./ErrandPhoto";

export default function ErrandGridCard({ item, onPress }) {
  const lost = item.board === "lost";
  const photo = lost ? item.photos?.[0] : getErrandPhotos(item)[0];
  const status = lost ? getLostStatusLabel(item) : getErrandStatusLabel(item.status);
  const closed = ["COMPLETED", "CANCELLED", "CLOSED"].includes(item.status);
  const reward = lost
    ? item.type === "FOUND"
      ? "습득물"
      : "분실물"
    : `${item.price.toLocaleString("ko-KR")}P`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${reward}, ${status}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={[styles.artwork, closed && styles.closed]}>
        {lost && photo ? (
          <LostPhoto
            key={`${item.id}:${photo.id}`}
            itemId={item.id}
            photo={photo}
            thumbnailStyle={styles.image}
          />
        ) : photo ? (
          <ErrandPhoto
            photo={photo}
            fallbackSource={IMAGES.LOGO}
            accessibilityLabel=""
            style={styles.image}
          />
        ) : (
          <Image accessible={false} source={IMAGES.LOGO} resizeMode="cover" style={styles.image} />
        )}
      </View>
      <View style={styles.badge}>
        <Text numberOfLines={1} style={styles.title}>
          {item.title}
        </Text>
        <Text style={[styles.reward, lost && styles.lost]}>{reward}</Text>
      </View>
      {closed || status === "상태 확인 필요" ? <Text style={styles.status}>{status}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "47.5%",
    minWidth: 0,
    aspectRatio: 1,
    borderRadius: 20,
    backgroundColor: "#FAF9F6",
    boxShadow: "0 2px 9px rgba(0, 0, 0, 0.16)",
  },
  pressed: { opacity: 0.8 },
  artwork: { flex: 1, borderRadius: 20, overflow: "hidden" },
  closed: { opacity: 0.45 },
  image: { width: "100%", height: "100%" },
  badge: {
    position: "absolute",
    top: 10,
    left: 10,
    maxWidth: "90%",
    minHeight: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.16)",
  },
  title: { flexShrink: 1, fontSize: 10, color: "#3F4145" },
  reward: { fontSize: 10, fontWeight: "600", color: "#3568B8" },
  lost: { color: "#237747" },
  status: {
    position: "absolute",
    bottom: 10,
    alignSelf: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    color: "#555B63",
    fontSize: 11,
  },
});
