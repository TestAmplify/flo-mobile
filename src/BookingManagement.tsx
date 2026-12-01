import React, { useMemo, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Client, Meeting, dateLabel, message } from "./api";
import { canAddTime, timeLabel } from "./bookingTimes";
import { Choice } from "./OneOffTimes";
import { Action, Notice, Page, s } from "./ui";

export type Appointment = {
  id: string;
  guestEmail: string;
  startTime: string;
  revision: number;
  status: string;
  canChange: boolean;
  slots: string[];
};
const endpoint = "/flo/booking-settings/appointments";

export async function readAppointments(api: Client) {
  return (await api<{ bookings: Appointment[] }>(endpoint)).bookings;
}

export function BookingManagement({
  api,
  meeting,
  initial,
  refreshMeetings,
  back,
}: {
  api: Client;
  meeting: Meeting;
  initial: Appointment;
  refreshMeetings: () => void;
  back: () => void;
}) {
  const [booking, setBooking] = useState<Appointment | undefined>(initial);
  const [action, setAction] = useState<"reschedule" | "cancel">();
  const [selected, setSelected] = useState("");
  const [day, setDay] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const days = useMemo(() => {
    const groups = new Map<string, string[]>();
    if (action !== "reschedule" || !booking) return groups;
    const now = Date.now();
    const current = Date.parse(booking.startTime);
    const formatter = new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    for (const slot of booking.slots) {
      const start = Date.parse(slot);
      if (!canAddTime(start, now, []) || start === current) continue;
      const label = formatter.format(start);
      const existing = groups.get(label);
      if (existing) existing.push(slot);
      else groups.set(label, [slot]);
    }
    return groups;
  }, [action, booking]);
  const currentDay = day || days.keys().next().value || "";
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  function reset() {
    setAction(undefined);
    setSelected("");
    setDay("");
  }
  async function reload() {
    const receipt = (await readAppointments(api)).find(
      (row) => row.id === initial.id,
    );
    setBooking(receipt);
    if (!receipt) setError("This booking is no longer available to manage.");
    refreshMeetings();
  }
  async function submit() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      if (!booking || !action) {
        await reload();
        return;
      }
      if (
        action === "reschedule" &&
        !canAddTime(Date.parse(selected), Date.now(), [])
      ) {
        setError("That time is no longer available. Choose another time.");
        await reload();
        return;
      }
      const body =
        action === "reschedule"
          ? { revision: booking.revision, startTime: selected, timeZone: zone }
          : { revision: booking.revision, timeZone: zone };
      const result = await api<Appointment>(
        endpoint + "/" + encodeURIComponent(booking.id) + "/" + action,
        body,
      );
      setBooking(result);
      setNotice(
        result.status === "cancelled"
          ? "Booking cancelled."
          : "Booking rescheduled.",
      );
      refreshMeetings();
    } catch (e) {
      setError(message(e));
      setBooking(undefined);
      if (action) {
        try {
          await reload();
        } catch {
          /* Require a fresh receipt before accepting another change. */
        }
      }
    } finally {
      reset();
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <Page>
      <Action
        secondary
        label="Back to Upcoming"
        onPress={back}
        disabled={busy}
      />
      <Text style={s.title}>{meeting.title}</Text>
      {booking && (
        <View style={s.card}>
          <Text style={s.label}>
            {booking.status === "cancelled" ? "Cancelled" : "Booked time"}
          </Text>
          <Text style={s.heading}>{dateLabel(booking.startTime)}</Text>
          <Text style={s.meta}>{booking.guestEmail}</Text>
        </View>
      )}
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={s.text}>
          {notice}
        </Text>
      )}
      <Notice>{error}</Notice>
      {!booking && (
        <Action
          label="Reload booking"
          onPress={() => void submit()}
          disabled={busy}
        />
      )}
      {booking?.canChange && !action && (
        <>
          <Action
            label="Reschedule booking"
            onPress={() => {
              setNotice("");
              setAction("reschedule");
            }}
          />
          <Action
            secondary
            label="Cancel booking"
            onPress={() => {
              setNotice("");
              setAction("cancel");
            }}
          />
        </>
      )}
      {action === "reschedule" && (
        <>
          <Text style={s.heading}>Choose a new time</Text>
          {days.size ? (
            <>
              <Text style={s.meta}>Times in {zone}</Text>
              <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                {Array.from(days.keys(), (label) => (
                  <Choice
                    key={label}
                    label={label}
                    selected={label === currentDay}
                    onPress={() => {
                      if (!busy) {
                        setDay(label);
                        setSelected("");
                      }
                    }}
                  />
                ))}
              </ScrollView>
              <View style={s.row}>
                {days.get(currentDay)?.map((slot) => (
                  <Choice
                    key={slot}
                    label={timeLabel(Date.parse(slot))}
                    selected={slot === selected}
                    onPress={() => {
                      if (!busy) setSelected(slot);
                    }}
                  />
                ))}
              </View>
              {!!selected && (
                <Text style={s.text}>
                  Move this booking to {dateLabel(selected)}? Flo will notify
                  the guest.
                </Text>
              )}
              <Action
                label="Confirm new time"
                disabled={busy || !days.get(currentDay)?.includes(selected)}
                onPress={() => void submit()}
              />
            </>
          ) : (
            <Text style={s.meta}>
              Add an available time on your booking page to reschedule.
            </Text>
          )}
        </>
      )}
      {action === "cancel" && (
        <>
          <Text style={s.heading}>Cancel this booking?</Text>
          <Text style={s.text}>
            Flo will notify the guest and close the meeting link.
          </Text>
          <Action
            label="Confirm cancellation"
            disabled={busy}
            onPress={() => void submit()}
          />
        </>
      )}
      {action && (
        <Action
          secondary
          label="Keep booking"
          disabled={busy}
          onPress={reset}
        />
      )}
    </Page>
  );
}
