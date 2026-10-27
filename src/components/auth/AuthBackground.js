import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { IMAGES } from "../../constants/images";
import { styles } from "./styles";

export default function AuthBackground() {
  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      <View style={{ position: "absolute", top: 0, right: -75 }} pointerEvents="none">
        <Image source={IMAGES.ICON.HEART} style={styles.background_icon} />
      </View>
      <View style={{ position: "absolute", bottom: 50, left: -100 }} pointerEvents="none">
        <Image source={IMAGES.ICON.FLOWER} style={styles.background_icon}></Image>
      </View>
    </View>
  );
}
