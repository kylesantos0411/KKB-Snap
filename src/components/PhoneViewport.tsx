import { PropsWithChildren } from "react";
import {
  Platform,
  SafeAreaView,
  ScrollView,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native";
import { colors } from "./KkbUi";

interface PhoneViewportProps extends PropsWithChildren {
  contentContainerStyle?: StyleProp<ViewStyle>;
}

export function PhoneViewport({ children, contentContainerStyle }: PhoneViewportProps) {
  const { height, width } = useWindowDimensions();
  const showFrame = Platform.OS === "web" && width >= 600;
  const frameHeight = Math.min(844, height - 32);
  const frameWidth = Math.min(430, width - 32);

  return (
    <View style={[styles.stage, Platform.OS === "web" && styles.webStage]}>
      <SafeAreaView
        style={[
          styles.phone,
          showFrame && styles.webPhone,
          showFrame
            ? {
                borderRadius: 30,
                height: frameHeight,
                width: frameWidth,
              }
            : styles.fullScreen,
        ]}
      >
        <ScrollView
          contentContainerStyle={contentContainerStyle}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={showFrame}
          style={styles.scrollView}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreen: {
    flex: 1,
    width: "100%",
  },
  phone: {
    backgroundColor: colors.background,
    overflow: "hidden",
  },
  scrollView: {
    flex: 1,
  },
  stage: {
    backgroundColor: colors.background,
    flex: 1,
  },
  webStage: {
    alignItems: "center",
    backgroundColor: "#dfe4df",
    justifyContent: "center",
  },
  webPhone: {
    borderColor: "#cbd2cc",
    borderWidth: 1,
    shadowColor: "#26352f",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.18,
    shadowRadius: 32,
  },
});
