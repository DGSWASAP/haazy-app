import { SEMANTIC } from "../constants/theme/color";
import { Image, StyleSheet, View } from "react-native";

export default function AppLoading() {
  return (
    <View style={styles.container}>
      <Image
        source={require("../../assets/images/loading.png")}
        style={styles.image}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SEMANTIC.background,
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    width: 200,
    height: 200,
  },
});
