import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Share,
  Text,
  View,
} from "react-native";
import { Client, message, useResource } from "./api";
import { OneOffTimes } from "./OneOffTimes";
import { WeeklyHours, WeeklyRange, clock, weekdays } from "./WeeklyHours";
import { Action, Field, Notice, s } from "./ui";

const path = "/flo/booking-settings";
type Mode = "ask" | "off" | "required";
type Profile = {
  name: string;
  slug: string;
  enabled: boolean;
  url: string;
  qrImage: string;
  recordingMode?: Mode;
  slots: string[];
  weeklyHours?: WeeklyRange[];
  weeklyZone?: string;
};
type Props = { api: Client; workspace: string };

export function BookingPage(props: Props) {
  const { api } = props;
  const loaded = useResource(
    useCallback(() => api<{ profile: Profile | null }>(path), [api]),
  );
  if (!loaded.value)
    return (
      <>
        <Text style={s.title}>Booking page</Text>
        {loaded.error ? (
          <>
            <Notice>{loaded.error}</Notice>
            <Action secondary label="Retry" onPress={loaded.refresh} />
          </>
        ) : (
          <ActivityIndicator />
        )}
      </>
    );
  return <Manager {...props} initial={loaded.value.profile} />;
}

function Manager({
  api,
  workspace,
  initial,
}: Props & { initial: Profile | null }) {
  const [profile, setProfile] = useState(initial);
  const [view, setView] = useState<"overview" | "settings" | "hours">(
    initial ? "overview" : "settings",
  );
  const [name, setName] = useState(initial?.name || "");
  const [slug, setSlug] = useState(initial?.slug || "");
  const [mode, setMode] = useState<Mode | undefined>(initial?.recordingMode);
  const [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const capability = useResource(
    useCallback(async () => {
      try {
        return (
          (
            await api<{ recordingAvailable?: boolean }>(
              "/flo/meetings/access-options",
            )
          ).recordingAvailable === true
        );
      } catch {
        return false;
      }
    }, [api]),
  );
  const defaultZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const recordingMode = mode ?? (capability.value ? "ask" : "off");

  function go(next: typeof view) {
    setError("");
    setNotice("");
    setView(next);
    if (next === "settings") {
      setName(profile?.name || "");
      setSlug(profile?.slug || "");
      setMode(profile?.recordingMode);
    }
  }
  async function write(
    request: () => Promise<Profile>,
    next: typeof view,
    success: string,
  ) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await request();
      setProfile(saved);
      setName(saved.name);
      setSlug(saved.slug);
      setMode(saved.recordingMode);
      setView(next);
      setNotice(success);
    } catch (e) {
      setError(message(e));
      // The server may have committed a write before the connection dropped.
      try {
        const { profile: latest } = await api<{ profile: Profile | null }>(
          path,
        );
        if (latest) {
          setProfile(latest);
          if (!profile) {
            setName(latest.name);
            setSlug(latest.slug);
            setView("overview");
          }
        }
      } catch {
        /* Keep the draft for retry. */
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function savePage() {
    const publicName = name.trim(),
      address = slug.trim();
    if (!publicName || publicName.length > 64) {
      setError("Enter a public name of up to 64 characters.");
      return;
    }
    if (
      !profile &&
      (address.length < 3 ||
        address.length > 48 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(address))
    ) {
      setError(
        "Use 3–48 lowercase letters, numbers or hyphens for your Flo address.",
      );
      return;
    }
    const chosenMode = capability.value ? recordingMode : "off";
    void write(
      () =>
        api<Profile>(
          path,
          {
            slug: profile?.slug || address,
            name: publicName,
            enabled: profile?.enabled ?? false,
            ...(!profile || mode !== profile.recordingMode
              ? { recordingMode: chosenMode }
              : {}),
            ...(!profile && { timeZone: defaultZone }),
          },
          "PUT",
        ),
      profile ? "overview" : "hours",
      profile ? "Page details saved." : "Private page created.",
    );
  }
  function publish() {
    if (!profile) return;
    void write(
      () =>
        api<Profile>(
          path,
          { slug: profile.slug, name: profile.name, enabled: !profile.enabled },
          "PUT",
        ),
      "overview",
      profile.enabled ? "Booking page is private." : "Booking page published.",
    );
  }
  async function open(share: boolean) {
    if (!profile?.enabled || !profile.url.startsWith("https://")) return;
    try {
      if (share) await Share.share({ message: profile.url });
      else await Linking.openURL(profile.url);
    } catch (e) {
      setError(message(e));
    }
  }
  const hours = profile?.weeklyHours || [];
  return (
    <>
      <Text style={s.title}>Booking page</Text>
      <Notice>{error}</Notice>
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={s.label}>
          {notice}
        </Text>
      )}
      {view === "settings" && (
        <View style={s.card}>
          <Text style={s.heading}>
            {profile ? "Page details" : "Create your booking page"}
          </Text>
          <Field
            label="Public name"
            value={name}
            editable={!busy}
            onChangeText={setName}
            maxLength={64}
          />
          {profile ? (
            <Text style={s.meta}>{profile.url}</Text>
          ) : (
            <>
              <Field
                label="Flo address"
                value={slug}
                editable={!busy}
                onChangeText={setSlug}
                maxLength={48}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="your-name"
              />
              <Text style={s.meta}>
                Guests will use /book/{slug || "your-name"}. Your address is
                permanent once saved.
              </Text>
            </>
          )}
          <Text style={s.label}>Recording</Text>
          {capability.value === undefined ? (
            <ActivityIndicator />
          ) : capability.value ? (
            <View style={s.row}>
              {(
                [
                  ["ask", "Ask during meeting"],
                  ["required", "Required to join"],
                  ["off", "Off"],
                ] as const
              ).map(([v, label]) => (
                <Action
                  key={v}
                  label={label}
                  secondary={recordingMode !== v}
                  disabled={busy}
                  onPress={() => setMode(v)}
                />
              ))}
            </View>
          ) : (
            <Text style={s.meta}>
              Recording is unavailable in this workspace.
            </Text>
          )}
          <Action
            label={profile ? "Save page details" : "Create private page"}
            disabled={busy || capability.value === undefined}
            onPress={savePage}
          />
          {profile && (
            <Action
              secondary
              label="Cancel"
              disabled={busy}
              onPress={() => go("overview")}
            />
          )}
        </View>
      )}
      {view === "hours" && profile && (
        <WeeklyHours
          initial={hours}
          zone={profile.weeklyZone || defaultZone}
          busy={busy}
          onSave={(ranges, timeZone) =>
            write(
              () =>
                api<Profile>(path + "/slots", {
                  action: "weekly",
                  ranges,
                  timeZone,
                }),
              "overview",
              "Weekly hours saved.",
            )
          }
          onCancel={() => go("overview")}
        />
      )}
      {view === "overview" && profile && (
        <>
          <View style={[s.card, s.feature]}>
            <Text style={s.label}>
              {profile.enabled ? "Published" : "Private"}
            </Text>
            <Text style={s.heading}>{profile.name || workspace}</Text>
            {profile.enabled ? (
              <>
                <Text selectable style={s.meta}>
                  {profile.url}
                </Text>
                {!!profile.qrImage && (
                  <Image
                    source={{ uri: profile.qrImage }}
                    style={{ width: 140, height: 140, alignSelf: "center" }}
                    accessibilityLabel="Scan to book a meeting"
                  />
                )}
                <View style={s.row}>
                  <Action label="Share link" onPress={() => void open(true)} />
                  <Action
                    secondary
                    label="Open booking page"
                    onPress={() => void open(false)}
                  />
                </View>
              </>
            ) : (
              <Text style={s.meta}>Your booking page is private.</Text>
            )}
            <Action
              secondary
              label="Edit page details"
              disabled={busy}
              onPress={() => go("settings")}
            />
          </View>
          <View style={s.card}>
            <Text style={s.heading}>Weekly hours</Text>
            <Text style={s.meta}>{profile.weeklyZone || defaultZone}</Text>
            {hours.length ? (
              weekdays.map((day, i) => {
                const daily = hours.filter((r) => r.day === i);
                return daily.length ? (
                  <Text key={day} style={s.text}>
                    {day} ·{" "}
                    {daily
                      .map((r) => clock(r.start) + "–" + clock(r.end))
                      .join(", ")}
                  </Text>
                ) : null;
              })
            ) : (
              <Text style={s.meta}>No recurring hours yet.</Text>
            )}
            <Action
              secondary
              label="Edit weekly hours"
              disabled={busy}
              onPress={() => go("hours")}
            />
          </View>
          <Action
            label={
              profile.enabled ? "Make page private" : "Publish booking page"
            }
            secondary={profile.enabled}
            disabled={busy}
            onPress={publish}
          />
          <OneOffTimes
            api={api}
            initial={profile.slots || []}
            onChange={(slots) => setProfile((p) => (p ? { ...p, slots } : p))}
          />
        </>
      )}
    </>
  );
}
