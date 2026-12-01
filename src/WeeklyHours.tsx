import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Action, Field, Notice, ink, lilac, s } from "./ui";

export const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export type WeeklyRange = { day: number; start: number; end: number };
type Draft = { day: number; start: string; end: string };
export const clock = (minutes: number) =>
  String(Math.floor(minutes / 60)).padStart(2, "0") +
  ":" +
  String(minutes % 60).padStart(2, "0");

function minutes(text: string) {
  const match = /^(\d{1,2}):(00|30)$/.exec(text.trim());
  if (!match) return NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function readHours(values: Draft[]) {
  const ranges = values
    .map((r) => ({ day: r.day, start: minutes(r.start), end: minutes(r.end) }))
    .sort((a, b) => a.day - b.day || a.start - b.start);
  for (const [i, r] of ranges.entries()) {
    if (
      !Number.isFinite(r.start) ||
      !Number.isFinite(r.end) ||
      r.end > 1440 ||
      r.start >= r.end
    )
      throw new Error(
        "Check " +
          weekdays[r.day] +
          ". Use half-hour times with the end after the start.",
      );
    if (i && ranges[i - 1].day === r.day && ranges[i - 1].end > r.start)
      throw new Error(weekdays[r.day] + " has overlapping hours.");
  }
  return ranges;
}

export function WeeklyHours({
  initial,
  zone: initialZone,
  busy,
  onSave,
  onCancel,
}: {
  initial: WeeklyRange[];
  zone: string;
  busy: boolean;
  onSave: (ranges: WeeklyRange[], zone: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [ranges, setRanges] = useState<Draft[]>(() =>
    initial.map((r) => ({ ...r, start: clock(r.start), end: clock(r.end) })),
  );
  const [zone, setZone] = useState(initialZone);
  const [editingZone, setEditingZone] = useState(false);
  const [day, setDay] = useState(1);
  const [error, setError] = useState("");
  const hours = ranges.filter((r) => r.day === day);
  function replace(next: Draft[]) {
    setError("");
    setRanges(next);
  }
  function add() {
    const ends = hours.map((r) => minutes(r.end)).filter(Number.isFinite);
    const last = ends.length ? Math.max(...ends) : 540;
    const free = Array.from({ length: 48 }, (_, i) => i * 30).find((t) =>
      hours.every((r) => t + 30 <= minutes(r.start) || t >= minutes(r.end)),
    );
    const start = last < 1440 ? last : free;
    if (start === undefined) {
      setError("There is no space for another range on " + weekdays[day] + ".");
      return;
    }
    replace([
      ...ranges,
      {
        day,
        start: clock(start),
        end: clock(hours.length ? Math.min(start + 30, 1440) : 1020),
      },
    ]);
  }
  async function save() {
    try {
      const timeZone = zone.trim();
      if (!timeZone) throw new Error("Choose a time zone.");
      try {
        new Intl.DateTimeFormat("en", { timeZone });
      } catch {
        throw new Error("Enter a valid time zone, such as America/Chicago.");
      }
      const values = readHours(ranges);
      setError("");
      await onSave(values, timeZone);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save weekly hours.");
    }
  }
  return (
    <View style={s.card}>
      <Text style={s.heading}>Weekly hours</Text>
      <Text style={s.meta}>
        Guests can book 30-minute meetings during these hours for the next 60
        days.
      </Text>
      {!editingZone ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change time zone"
          disabled={busy}
          onPress={() => setEditingZone(true)}
          style={{ paddingVertical: 10 }}
        >
          <Text style={s.label}>Time zone</Text>
          <Text style={s.text}>{zone}</Text>
          <Text style={s.label}>Change time zone</Text>
        </Pressable>
      ) : (
        <Field
          label="Time zone"
          value={zone}
          editable={!busy}
          onChangeText={setZone}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="America/Chicago"
        />
      )}
      <View style={[s.row, { gap: 6 }]}>
        {weekdays.map((name, index) => (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityLabel={name}
            accessibilityState={{ selected: day === index }}
            disabled={busy}
            onPress={() => setDay(index)}
            style={{
              backgroundColor: day === index ? ink : lilac,
              paddingHorizontal: 12,
              paddingVertical: 13,
              borderRadius: 14,
            }}
          >
            <Text style={{ color: day === index ? "white" : ink }}>
              {name.slice(0, 3)}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.heading}>{weekdays[day]}</Text>
      {!hours.length && <Text style={s.meta}>Unavailable</Text>}
      {!!hours.length && (
        <Text style={s.meta}>
          Use 24-hour time in half-hour steps. Midnight at the end of the day is
          24:00.
        </Text>
      )}
      {hours.map((r, i) => (
        <View key={day + "-" + i} style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {(["start", "end"] as const).map((key) => (
              <View key={key} style={{ flex: 1 }}>
                <Field
                  label={weekdays[day] + " " + key + " " + (i + 1)}
                  value={r[key]}
                  editable={!busy}
                  maxLength={5}
                  placeholder="09:00"
                  autoCorrect={false}
                  onChangeText={(v) =>
                    replace(
                      ranges.map((item) =>
                        item === r ? { ...r, [key]: v } : item,
                      ),
                    )
                  }
                />
              </View>
            ))}
          </View>
          <Action
            secondary
            label={"Remove range " + (i + 1)}
            disabled={busy}
            onPress={() => replace(ranges.filter((item) => item !== r))}
          />
        </View>
      ))}
      <Action
        secondary
        label={
          hours.length ? "Add another range" : "Add hours for " + weekdays[day]
        }
        disabled={busy}
        onPress={add}
      />
      {day === 1 && !!hours.length && (
        <Action
          secondary
          label="Copy Monday to Tue–Fri"
          disabled={busy}
          onPress={() =>
            replace([
              ...ranges.filter((r) => r.day < 2 || r.day > 5),
              ...[2, 3, 4, 5].flatMap((d) =>
                hours.map((r) => ({ ...r, day: d })),
              ),
            ])
          }
        />
      )}
      <Notice>{error}</Notice>
      <Action
        label="Save weekly hours"
        disabled={busy}
        onPress={() => void save()}
      />
      <Action secondary label="Cancel" disabled={busy} onPress={onCancel} />
    </View>
  );
}
