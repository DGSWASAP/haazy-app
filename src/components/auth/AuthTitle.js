import { Text, View } from "react-native";
import { styles } from "./styles";

export function AuthTitle({ children }) {
  return (
    <View>
      <Text style={styles.title}>{children}</Text>
    </View>
  );
}
