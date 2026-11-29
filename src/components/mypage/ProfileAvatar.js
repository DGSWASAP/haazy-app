import { Image, Text, View } from "react-native";
import { IMAGES } from "../../constants/images";
import { AVATAR_PRESETS } from "../../constants/profile";

export default function ProfileAvatar({ avatarId, size = 80, source }) {
  const preset = AVATAR_PRESETS.find(item => item.id === avatarId) || AVATAR_PRESETS[0];
  return (
    <View
      accessibilityLabel={`프로필 이미지 ${preset.label}`}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#E6F2E8",
      }}
    >
      {source || !preset.symbol ? (
        <Image
          source={source || IMAGES.PROFILE_DEFAULT}
          style={{ width: size, height: size }}
          resizeMode="cover"
        />
      ) : (
        <Text style={{ fontSize: size * 0.6, color: "#35804B" }}>{preset.symbol}</Text>
      )}
    </View>
  );
}
