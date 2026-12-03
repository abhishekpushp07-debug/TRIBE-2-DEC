import { View, StyleSheet, Image } from "react-native";

import { useColors } from "@/src/design";

export default function Index() {
  return (
    <View style={[styles.container, { backgroundColor: useColors().ground }]}>
      <Image
        source={require("../assets/images/app-image.png")}
        style={styles.image}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    width: "100%",
    height: "100%",
    resizeMode: "contain",
  },
});
