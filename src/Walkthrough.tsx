import React, { useEffect, useRef } from "react";
import { BackHandler, Pressable, StatusBar, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { ink, s } from "./ui";

const previewPage = {
  html: require("../assets/walkthrough.json"),
  baseUrl: "https://flo-demo.invalid/",
};
export function Walkthrough({ exit }: { exit: () => void }) {
  const web = useRef<WebView>(null);
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        web.current?.injectJavaScript(
          "if(typeof demoBack === 'function') demoBack(); else window.ReactNativeWebView.postMessage('exit');true;",
        );
        return true;
      },
    );
    return () => subscription.remove();
  }, []);
  return (
    <SafeAreaView style={s.page}>
      <StatusBar barStyle="dark-content" />
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: 16,
          borderBottomWidth: 1,
          borderColor: "#e2dce2",
        }}
      >
        <Text style={s.label}>Design demo · Sample workspace</Text>
        <Pressable
          accessibilityRole="button"
          onPress={exit}
          style={{ padding: 12 }}
        >
          <Text style={{ color: ink }}>Exit demo</Text>
        </Pressable>
      </View>
      <WebView
        ref={web}
        source={previewPage}
        originWhitelist={["*"]}
        allowFileAccess={false}
        javaScriptCanOpenWindowsAutomatically={false}
        onShouldStartLoadWithRequest={({ url }) =>
          url === previewPage.baseUrl || url === "about:blank"
        }
        onMessage={(event) => {
          if (event.nativeEvent.data === "exit") exit();
        }}
      />
    </SafeAreaView>
  );
}
