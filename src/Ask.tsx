import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import Icon from "@expo/vector-icons/Ionicons";
import { Client, message } from "./api";
import { Action, Field, Notice, ink, s } from "./ui";

type Member = { id: string; name: string };
type Week = {
  bookings: { guestEmail: string; localTime: string }[];
  total: number;
  timeZone: string;
};
type ShareDraft = {
  recipientEmail: string;
  subject: string;
  message: string;
  confirmationToken: string;
};
type TeamDraft = {
  status: "awaiting_confirmation";
  invitees: Member[];
  localTime: string;
  startTime: string;
  timeZone: string;
  confirmationToken: string;
};
export function Ask({ api }: { api: Client }) {
  const [input, setInput] = useState(""),
    [address, setAddress] = useState(""),
    [date, setDate] = useState(""),
    [time, setTime] = useState("");
  const [form, setForm] = useState<"email" | "team">(),
    [week, setWeek] = useState<Week>(),
    [draft, setDraft] = useState<ShareDraft>(),
    [team, setTeam] = useState<TeamDraft>();
  const [choices, setChoices] = useState<Member[]>([]),
    [ids, setIds] = useState<string[]>([]),
    [receipt, setReceipt] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  function clear() {
    setError("");
    setWeek(undefined);
    setDraft(undefined);
    setTeam(undefined);
    setChoices([]);
    setIds([]);
    setReceipt("");
    setForm(undefined);
  }
  async function run(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(message(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  function previewLink(email: string) {
    void run(async () => {
      setDraft(
        await api<ShareDraft>("/flo/booking-settings/share-link/preview", {
          recipientEmail: email.trim(),
        }),
      );
      setForm(undefined);
    });
  }
  function ask(q: string) {
    clear();
    setInput(q);
    if (/team|invite/i.test(q)) {
      setDate(
        q.match(/\b(today|tomorrow|\d{4}-\d{2}-\d{2})\b/i)?.[1].toLowerCase() ??
          "",
      );
      const when = q.match(
        /\bat\s+(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)?/i,
      );
      let clock = "";
      if (when) {
        const hour = Number(when[1]);
        const suffix = when[3]?.toLowerCase();
        if (suffix ? hour >= 1 && hour <= 12 : !!when[2] && hour < 24) {
          const normalized = suffix
            ? (hour % 12) + (suffix.startsWith("p") ? 12 : 0)
            : hour;
          clock = String(normalized).padStart(2, "0") + ":" + (when[2] || "00");
        }
      }
      setTime(clock);
      setForm("team");
      return;
    }
    if (/link/i.test(q)) {
      const email = q.match(/[^\s<>]+@[^\s<>]+\.[a-z]+/i)?.[0];
      if (email) previewLink(email);
      else setForm("email");
      return;
    }
    if (/week|booked|bookings/i.test(q)) {
      void run(async () => {
        setWeek(
          await api<Week>("/flo/booking-settings/this-week", {
            offset: 0,
            fallbackTimeZone: tz,
          }),
        );
      });
      return;
    }
    setError(
      "Try a weekly booking question, a booking link, or a team meeting.",
    );
  }
  function previewTeam() {
    void run(async () => {
      const r = await api<
        TeamDraft | { status: "choose_members"; candidates: Member[] }
      >("/flo/booking-settings/team-invites/preview", {
        date,
        time,
        fallbackTimeZone: tz,
        ...(ids.length ? { inviteeIds: ids } : {}),
      });
      if (r.status === "choose_members") {
        setChoices(r.candidates);
      } else {
        setTeam(r);
        setChoices([]);
        setForm(undefined);
      }
    });
  }
  const suggestions = [
    "Who booked this week?",
    "Send my booking link",
    "Meet with my team",
  ];
  return (
    <View style={{ gap: 16, paddingTop: 36 }}>
      <Text
        style={[s.title, { textAlign: "center", fontSize: 42, lineHeight: 50 }]}
      >
        Ask Flo
      </Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: "white",
          borderColor: "#ddd4e0",
          borderWidth: 1,
          borderRadius: 28,
          padding: 5,
          gap: 8,
        }}
      >
        <Image
          source={require("../assets/flo-waveform.png")}
          style={{ width: 24, height: 24, marginLeft: 8 }}
        />
        <TextInput
          accessibilityLabel="Ask Flo"
          value={input}
          editable={!busy}
          placeholder="Ask about your meetings…"
          placeholderTextColor="#756e79"
          onChangeText={(v) => {
            clear();
            setInput(v);
          }}
          returnKeyType="send"
          onSubmitEditing={() => input.trim() && ask(input)}
          style={{ flex: 1, color: ink, fontSize: 15 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Submit question"
          disabled={busy || !input.trim()}
          onPress={() => ask(input)}
          style={{
            backgroundColor: ink,
            opacity: input.trim() ? 1 : 0.4,
            borderRadius: 24,
            padding: 10,
          }}
        >
          <Icon name="arrow-up" size={20} color="white" />
        </Pressable>
      </View>
      {!form && !week && !draft && !team && !receipt && !busy && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 6,
          }}
        >
          {suggestions.map((q) => (
            <Pressable
              key={q}
              accessibilityRole="button"
              onPress={() => ask(q)}
              style={{
                borderWidth: 1,
                borderColor: "#d8cedd",
                borderRadius: 24,
                padding: 10,
              }}
            >
              <Text style={s.meta}>{q}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {busy && <ActivityIndicator />}
      <Notice>{error}</Notice>
      {form === "email" && (
        <View style={s.card}>
          <Field
            label="Recipient email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={address}
            onChangeText={setAddress}
          />
          <Action
            label="Review email"
            disabled={busy || !address.trim()}
            onPress={() => previewLink(address)}
          />
        </View>
      )}
      {form === "team" && (
        <View style={s.card}>
          <Text style={s.heading}>Schedule a team meeting</Text>
          <Field
            label="Date"
            placeholder="Tomorrow or YYYY-MM-DD"
            value={date}
            onChangeText={setDate}
          />
          <Field
            label={"Time · " + tz}
            placeholder="15:00"
            value={time}
            onChangeText={setTime}
          />
          {choices.map((m) => (
            <Action
              key={m.id}
              secondary={!ids.includes(m.id)}
              label={m.name}
              onPress={() =>
                setIds((old) =>
                  old.includes(m.id)
                    ? old.filter((v) => v !== m.id)
                    : [...old, m.id],
                )
              }
            />
          ))}
          <Action
            label="Review invitation"
            disabled={
              busy ||
              !date.trim() ||
              !time.trim() ||
              (!!choices.length && !ids.length)
            }
            onPress={previewTeam}
          />
        </View>
      )}
      {week && (
        <View style={[s.card, s.feature]}>
          <Text style={s.heading}>Your bookings this week</Text>
          <Text style={s.meta}>
            {week.total} confirmed · {week.timeZone}
          </Text>
          {week.bookings.map((b, i) => (
            <View key={i}>
              <Text style={s.text}>{b.guestEmail}</Text>
              <Text style={s.meta}>{b.localTime}</Text>
            </View>
          ))}
        </View>
      )}
      {draft && (
        <View style={s.card}>
          <Text style={s.heading}>Review booking link</Text>
          <Text style={s.meta}>To {draft.recipientEmail}</Text>
          <Text style={s.text}>{draft.message}</Text>
          <Action
            label="Confirm and send"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await api("/flo/booking-settings/share-link/confirm", {
                  recipientEmail: draft.recipientEmail,
                  confirmationToken: draft.confirmationToken,
                });
                clear();
                setReceipt("Email accepted for delivery.");
              })
            }
          />
          <Action secondary label="Cancel" disabled={busy} onPress={clear} />
        </View>
      )}
      {team && (
        <View style={s.card}>
          <Text style={s.heading}>Review team invitation</Text>
          <Text style={s.text}>
            {team.invitees.map((m) => m.name).join(", ")}
          </Text>
          <Text style={s.meta}>
            {team.localTime} · {team.timeZone}
          </Text>
          <Action
            label="Confirm and invite"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await api("/flo/booking-settings/team-invites/confirm", {
                  startTime: team.startTime,
                  timeZone: team.timeZone,
                  inviteeIds: team.invitees.map((m) => m.id),
                  confirmationToken: team.confirmationToken,
                });
                clear();
                setReceipt("Invitations sent.");
              })
            }
          />
          <Action secondary label="Cancel" disabled={busy} onPress={clear} />
        </View>
      )}
      {!!receipt && (
        <Text accessibilityLiveRegion="polite" style={s.heading}>
          {receipt}
        </Text>
      )}
    </View>
  );
}
