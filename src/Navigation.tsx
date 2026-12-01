import React from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Icon from "@expo/vector-icons/Ionicons";
import { Brand, ink, lilac, paper, purple, s } from "./ui";

const icons = {
  Home: "home-outline",
  "Ask Flo": "pulse",
  Meetings: "calendar-outline",
  Live: "radio-outline",
  "Follow-ups": "chatbox-ellipses-outline",
} as const;
export type Section = keyof typeof icons;
export const accountPages = [
  "Profile",
  "Moments",
  "Outcomes",
  "Memory",
  "Notifications",
  "Settings",
  "Support",
  "Workspace",
] as const;
export type AccountPage = (typeof accountPages)[number];
export function TabBar({
  current,
  go,
}: {
  current: Section;
  go: (page: Section) => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        borderTopWidth: 1,
        borderColor: "#ded8df",
        backgroundColor: paper,
      }}
    >
      {(Object.keys(icons) as Section[]).map((label) => (
        <Pressable
          key={label}
          accessibilityRole="tab"
          accessibilityState={{ selected: label === current }}
          onPress={() => go(label)}
          style={{ flex: 1, alignItems: "center", paddingVertical: 8, gap: 4 }}
        >
          <View
            style={{
              borderRadius: 20,
              paddingHorizontal: 12,
              paddingVertical: 3,
              backgroundColor: label === current ? lilac : "transparent",
            }}
          >
            <Icon
              name={icons[label]}
              color={label === current ? purple : "#6d6571"}
              size={20}
            />
          </View>
          <Text
            style={{
              color: label === current ? purple : "#6d6571",
              fontSize: 11,
              fontWeight: label === current ? "700" : "500",
            }}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function LinkRow({
  title,
  detail,
  onPress,
}: {
  title: string;
  detail?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderColor: "#e5dfe4",
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={[s.text, { fontWeight: "600" }]}>{title}</Text>
        {detail && <Text style={s.meta}>{detail}</Text>}
      </View>
      <Icon name="arrow-forward" size={18} color={purple} />
    </Pressable>
  );
}
export function ProfileButton({
  name,
  onPress,
}: {
  name: string;
  onPress: () => void;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open account menu"
      onPress={onPress}
      style={{
        borderRadius: 24,
        width: 44,
        height: 44,
        backgroundColor: lilac,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={s.label}>{initials}</Text>
    </Pressable>
  );
}
export function Drawer({
  name,
  workspace,
  close,
  select,
  logout,
  demo,
}: {
  name: string;
  workspace: string;
  close: () => void;
  select: (page: AccountPage) => void;
  logout: () => void;
  demo: () => void;
}) {
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View
        style={{ flex: 1, flexDirection: "row", backgroundColor: "#231b294f" }}
      >
        <SafeAreaView
          style={{
            width: "82%",
            maxWidth: 390,
            backgroundColor: paper,
            paddingHorizontal: 20,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingVertical: 12,
            }}
          >
            <Pressable
              onPress={() => select("Profile")}
              accessibilityRole="button"
              style={{ flex: 1 }}
            >
              <Text style={s.heading}>{name}</Text>
              <Text style={s.meta}>{workspace}</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Close menu"
              accessibilityRole="button"
              onPress={close}
              style={{ padding: 10 }}
            >
              <Icon name="close" size={24} color={ink} />
            </Pressable>
          </View>
          <ScrollView>
            {accountPages.slice(1).map((page) => (
              <LinkRow key={page} title={page} onPress={() => select(page)} />
            ))}
          </ScrollView>
          <LinkRow title="Design walkthrough" onPress={demo} />
          <LinkRow title="Sign out" onPress={logout} />
          <View style={{ paddingVertical: 14 }}>
            <Brand />
          </View>
        </SafeAreaView>
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Dismiss menu"
          style={{ flex: 1 }}
        />
      </View>
    </Modal>
  );
}
export function FilterBar<T extends string>({
  items,
  value,
  select,
}: {
  items: readonly T[];
  value: T;
  select: (item: T) => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        columnGap: 16,
        flexWrap: "wrap",
        borderBottomWidth: 1,
        borderColor: "#dfd9e1",
      }}
    >
      {items.map((t) => (
        <Pressable
          key={t}
          onPress={() => select(t)}
          accessibilityRole="tab"
          accessibilityState={{ selected: t === value }}
          style={{
            paddingVertical: 12,
            borderBottomWidth: 2,
            borderColor: t === value ? purple : "transparent",
          }}
        >
          <Text style={t === value ? s.label : s.meta}>{t}</Text>
        </Pressable>
      ))}
    </View>
  );
}
