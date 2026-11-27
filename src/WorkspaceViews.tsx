import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  Share,
  Text,
  View,
} from "react-native";
import Icon from "@expo/vector-icons/Ionicons";
import { Client, Meeting, UserContext, message, useResource } from "./api";
import { Action, Notice, ink, lilac, purple, s } from "./ui";
import { AccountPage, LinkRow } from "./Navigation";

export function BookingPage({
  api,
  workspace,
}: {
  api: Client;
  workspace: string;
}) {
  type Profile = {
    name: string;
    url: string;
    enabled: boolean;
    qrImage: string;
  };
  const result = useResource(
    useCallback(
      () => api<{ profile: Profile | null }>("/flo/booking-settings"),
      [api],
    ),
  );
  const [error, setError] = useState("");
  const profile = result.value?.profile;
  async function open(share: boolean) {
    if (!profile?.enabled || !profile.url.startsWith("https://")) return;
    try {
      if (share) await Share.share({ message: profile.url });
      else await Linking.openURL(profile.url);
    } catch (e) {
      setError(message(e));
    }
  }
  return (
    <>
      <Text style={s.title}>Booking page</Text>
      <Text style={s.meta}>Share your availability with a guest.</Text>
      <Notice>{result.error || error}</Notice>
      {result.error && (
        <Action secondary label="Retry" onPress={result.refresh} />
      )}
      {!result.value && !result.error && <ActivityIndicator />}
      {result.value && (
        <View
          style={[
            s.card,
            s.feature,
            { alignItems: "center", paddingVertical: 26 },
          ]}
        >
          {profile?.enabled && profile.qrImage && (
            <Image
              source={{ uri: profile.qrImage }}
              style={{ width: 156, height: 156 }}
              accessibilityLabel="Scan to book a meeting"
            />
          )}
          <Text style={s.heading}>{profile?.name || workspace}</Text>
          <Text style={s.meta}>
            {profile?.enabled
              ? workspace + " · 30 minutes"
              : "Your booking page is private."}
          </Text>
        </View>
      )}
      {profile?.enabled && (
        <>
          <Action label="Share link" onPress={() => void open(true)} />
          <Action
            secondary
            label="Open booking page"
            onPress={() => void open(false)}
          />
        </>
      )}
    </>
  );
}
type Item = {
  _id: string;
  title: string;
  summary?: string;
  body?: string;
  analysis?: { summary?: string };
};
export function AccountContent({
  page,
  context,
  api,
  meetings,
}: {
  page: AccountPage;
  context: UserContext;
  api: Client;
  meetings: Meeting[];
}) {
  const paths: Partial<Record<AccountPage, string>> = {
    Moments: "/flo/moments",
    Outcomes: "/flo/outcomes",
    Notifications: "/notifications",
  };
  const result = useResource(
    useCallback(async (): Promise<Item[]> => {
      if (page === "Memory") {
        const [moments, outcomes] = await Promise.all([
          api<Item[]>("/flo/moments"),
          api<Item[]>("/flo/outcomes"),
        ]);
        return [...moments, ...outcomes, ...meetings];
      }
      const path = paths[page];
      return path ? api<Item[]>(path) : [];
    }, [api, page, meetings]),
  );
  const [expanded, setExpanded] = useState("");
  const [linkError, setLinkError] = useState("");
  const links: Partial<Record<AccountPage, [string, string][]>> = {
    Workspace: [
      ["Team", "/app/team"],
      ["Billing", "/app/billing"],
    ],
    Settings: [["Workspace settings", "/app/settings"]],
    Support: [
      ["Documentation", "/documentation"],
      ["Changelog", "/changelog"],
    ],
  };
  const info: Partial<Record<AccountPage, [string, string][]>> = {
    Profile: [
      [
        "Name",
        context.user.name || context.user.firstName || context.user.email,
      ],
      ["Email", context.user.email],
    ],
    Workspace: [
      ["Workspace", context.workspace.name],
      ["Account", context.user.email],
    ],
    Settings: [
      ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone],
      ["Workspace", context.workspace.name],
    ],
    Support: [
      [
        "Meeting help",
        "Open Meetings, choose a booking, and check your microphone and camera before joining.",
      ],
    ],
  };
  return (
    <>
      <Text style={s.title}>{page}</Text>
      {info[page] ? (
        info[page]?.map(([key, value]) => (
          <View key={key} style={s.card}>
            <Text style={s.label}>{key}</Text>
            <Text style={s.text}>{value}</Text>
          </View>
        ))
      ) : (
        <>
          <Notice>{result.error}</Notice>
          {result.error && <Action label="Retry" onPress={result.refresh} />}
          {!result.value && !result.error && <ActivityIndicator />}
          {result.value?.length === 0 && (
            <Text style={s.meta}>Nothing here yet.</Text>
          )}
          {result.value?.map((row, i) => (
            <View key={row._id + i}>
              <LinkRow
                title={row.title}
                onPress={() => setExpanded(expanded === row._id ? "" : row._id)}
              />
              {expanded === row._id && (
                <Text style={s.meta}>
                  {row.body ||
                    row.summary ||
                    row.analysis?.summary ||
                    row.title}
                </Text>
              )}
            </View>
          ))}
        </>
      )}
      {links[page]?.map(([title, path]) => (
        <LinkRow
          key={path}
          title={title}
          detail="Open in Flo on the web"
          onPress={() =>
            void Linking.openURL(
              "https://taskologic-flo-staging.vercel.app" + path,
            ).catch((e) => setLinkError(message(e)))
          }
        />
      ))}
      <Notice>{linkError}</Notice>
    </>
  );
}
export function Calendar({
  meetings,
  renderMeeting,
}: {
  meetings: Meeting[];
  renderMeeting: (m: Meeting, i: number) => React.ReactNode;
}) {
  const [day, setDay] = useState(() => new Date());
  const year = day.getFullYear(),
    month = day.getMonth(),
    first = new Date(year, month, 1).getDay(),
    days = new Date(year, month + 1, 0).getDate();
  const rows = meetings.filter(
    (m) => new Date(m.startTime).toDateString() === day.toDateString(),
  );
  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {([-1, 0, 1] as const).map((delta) =>
          delta === 0 ? (
            <Text key="month" style={s.heading}>
              {day.toLocaleDateString(undefined, {
                month: "long",
                year: "numeric",
              })}
            </Text>
          ) : (
            <Pressable
              key={delta}
              accessibilityRole="button"
              accessibilityLabel={delta < 0 ? "Previous month" : "Next month"}
              onPress={() => setDay(new Date(year, month + delta, 1))}
              style={{ padding: 12 }}
            >
              <Icon
                name={delta < 0 ? "chevron-back" : "chevron-forward"}
                size={20}
                color={ink}
              />
            </Pressable>
          ),
        )}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {["S", "M", "T", "W", "T", "F", "S"].map((v, i) => (
          <Text
            key={i}
            style={{
              width: "14.28%",
              textAlign: "center",
              color: purple,
              paddingVertical: 8,
            }}
          >
            {v}
          </Text>
        ))}
        {Array.from({ length: first + days }, (_, i) => {
          const n = i - first + 1;
          return n < 1 ? (
            <View key={i} style={{ width: "14.28%" }} />
          ) : (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityState={{ selected: day.getDate() === n }}
              style={{
                width: "14.28%",
                alignItems: "center",
                paddingVertical: 9,
                backgroundColor: day.getDate() === n ? lilac : "transparent",
                borderRadius: 12,
              }}
              onPress={() => setDay(new Date(year, month, n))}
            >
              <Text style={s.text}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.heading}>
        {day.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          weekday: "short",
        })}
      </Text>
      {rows.length ? (
        rows.map(renderMeeting)
      ) : (
        <Text style={s.meta}>No meetings scheduled.</Text>
      )}
    </>
  );
}
