import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Client, message } from "./api";
import {
  canAddTime,
  dayAtOffset,
  timeLabel,
  timesForDay,
} from "./bookingTimes";
import { Action, Notice, ink, lilac, s } from "./ui";

export function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        padding: 12,
        minHeight: 44,
        borderRadius: 12,
        justifyContent: "center",
        backgroundColor: selected ? ink : lilac,
      }}
    >
      <Text style={{ color: selected ? "white" : ink }}>{label}</Text>
    </Pressable>
  );
}

const shortDay = (day: Date) =>
  day.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

export function OneOffTimes({
  api,
  initial,
  onChange,
}: {
  api: Client;
  initial: string[];
  onChange: (slots: string[]) => void;
}) {
  const [slots, setSlots] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState(() => dayAtOffset(new Date(), 0));
  const [selected, setSelected] = useState<number>();
  const [removing, setRemoving] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    if (!editing) return;
    const timer = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [editing]);
  const now = clock;
  const today = dayAtOffset(new Date(now), 0);
  const lastDay = dayAtOffset(new Date(now + 60 * 86400000), 0);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const choices = editing ? timesForDay(day, now, slots) : [];
  async function change(action: "add" | "remove", startTime: string) {
    if (pending.current) return;
    setNotice("");
    setError("");
    if (
      action === "add" &&
      !canAddTime(Date.parse(startTime), Date.now(), slots)
    ) {
      setSelected(undefined);
      setError("That time is no longer available. Choose another time.");
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      const result = await api<{ slots: string[] }>(
        "/flo/booking-settings/slots",
        { action, startTime, timeZone: zone },
      );
      setSlots(result.slots);
      onChange(result.slots);
      setEditing(false);
      setRemoving("");
      setSelected(undefined);
      setNotice(action === "add" ? "Time added." : "Time removed.");
    } catch (e) {
      setError(message(e));
      // A timeout can occur after the write succeeds. Reconcile before retry.
      try {
        const result = await api<{ profile: { slots: string[] } | null }>(
          "/flo/booking-settings",
        );
        if (result.profile) {
          setSlots(result.profile.slots);
          onChange(result.profile.slots);
        }
      } catch {
        /* Keep the list and allow another attempt after reconnecting. */
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const [week, setWeek] = useState(0);
  const days = Array.from({ length: 7 }, (_, i) =>
    dayAtOffset(today, week * 7 + i),
  ).filter((value) => value <= lastDay);
  function pickDay(value: Date) {
    setDay(value);
    setSelected(undefined);
    setError("");
  }
  return (
    <View style={s.card}>
      <Text style={s.heading}>One-off times</Text>
      <Text style={s.meta}>30-minute meetings · {zone}</Text>
      {!slots.length && <Text style={s.text}>No one-off times scheduled.</Text>}
      {slots.map((slot) => {
        const label =
          shortDay(new Date(slot)) + " · " + timeLabel(Date.parse(slot));
        return (
          <View key={slot} style={{ gap: 6 }}>
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Text style={s.text}>{label}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={"Remove " + label}
                disabled={busy}
                style={{ padding: 12 }}
                onPress={() => {
                  setRemoving(slot);
                  setEditing(false);
                  setError("");
                  setNotice("");
                }}
              >
                <Text style={s.label}>Remove</Text>
              </Pressable>
            </View>
            {removing === slot && (
              <View style={s.row}>
                <Action
                  label="Confirm removal"
                  disabled={busy}
                  onPress={() => void change("remove", slot)}
                />
                <Action
                  label="Keep time"
                  secondary
                  disabled={busy}
                  onPress={() => setRemoving("")}
                />
              </View>
            )}
          </View>
        );
      })}
      {!editing && (
        <Action
          secondary
          label="Add a one-off time"
          disabled={busy || slots.length >= 24}
          onPress={() => {
            setEditing(true);
            setRemoving("");
            setSelected(undefined);
            setClock(Date.now());
            setWeek(0);
            setDay(dayAtOffset(new Date(), 0));
            setError("");
            setNotice("");
          }}
        />
      )}
      {slots.length >= 24 && (
        <Text style={s.meta}>You can offer up to 24 one-off times.</Text>
      )}
      {editing && (
        <>
          <Text style={s.label}>Date</Text>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Action
              secondary
              label="Earlier dates"
              disabled={busy || week === 0}
              onPress={() => {
                setWeek(week - 1);
                pickDay(dayAtOffset(today, (week - 1) * 7));
              }}
            />
            <Action
              secondary
              label="Later dates"
              disabled={busy || +dayAtOffset(today, (week + 1) * 7) > +lastDay}
              onPress={() => {
                setWeek(week + 1);
                pickDay(dayAtOffset(today, (week + 1) * 7));
              }}
            />
          </View>
          <ScrollView
            horizontal
            contentContainerStyle={{ gap: 8, paddingBottom: 6 }}
          >
            {days.map((value) => (
              <Choice
                key={+value}
                label={shortDay(value)}
                selected={+day === +value}
                onPress={() => {
                  if (!busy) pickDay(value);
                }}
              />
            ))}
          </ScrollView>
          <Text style={s.label}>Start time</Text>
          {choices.length ? (
            <ScrollView
              horizontal
              contentContainerStyle={{ gap: 8, paddingBottom: 6 }}
            >
              {choices.map((time) => (
                <Choice
                  key={time}
                  label={timeLabel(time)}
                  selected={selected === time}
                  onPress={() => {
                    if (!busy) setSelected(time);
                  }}
                />
              ))}
            </ScrollView>
          ) : (
            <Text style={s.meta}>
              No times available on this date. Choose another day.
            </Text>
          )}
          <Text style={s.meta}>Guests need at least 30 minutes’ notice.</Text>
          <View style={s.row}>
            <Action
              label="Add time"
              disabled={
                busy || selected === undefined || !choices.includes(selected)
              }
              onPress={() =>
                selected !== undefined &&
                void change("add", new Date(selected).toISOString())
              }
            />
            <Action
              secondary
              label="Cancel"
              disabled={busy}
              onPress={() => {
                setEditing(false);
                setError("");
              }}
            />
          </View>
        </>
      )}
      <Notice>{error}</Notice>
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={s.meta}>
          {notice}
        </Text>
      )}
    </View>
  );
}
