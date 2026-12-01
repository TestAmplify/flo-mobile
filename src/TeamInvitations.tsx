import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import {
  Client,
  Meeting,
  dateLabel,
  message,
  pathFor,
  useResource,
} from "./api";
import { Action, Notice, s } from "./ui";

type Invite = Pick<Meeting, "_id" | "title" | "startTime"> & { read: boolean };
const endpoint = "/flo/booking-settings/team-invites";

export function TeamInvitations({
  api,
  open,
}: {
  api: Client;
  open: (meeting: Meeting) => void;
}) {
  const list = useResource(
    useCallback(() => api<Invite[]>(endpoint), [api]),
    15000,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function act(invite?: Invite) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const meeting = invite ? await api<Meeting>(pathFor(invite)) : undefined;
      if (!mounted.current) return;
      if (meeting?.endTime) throw new Error("This meeting has ended.");
      if (!invite?.read) {
        await api(
          endpoint + "/read",
          invite ? { meetingId: invite._id } : {},
          "PATCH",
        );
      }
      if (!mounted.current) return;
      if (meeting) open(meeting);
    } catch (e) {
      if (mounted.current) setError(message(e));
    } finally {
      pending.current = false;
      if (mounted.current) {
        setBusy(false);
        list.refresh();
      }
    }
  }

  const unread = list.value?.filter((invite) => !invite.read).length ?? 0;
  return (
    <>
      <Text style={s.heading}>Team invitations</Text>
      <Notice>{error || list.error}</Notice>
      {list.error && (
        <Action secondary label="Retry invitations" onPress={list.refresh} />
      )}
      {!list.value && !list.error && <ActivityIndicator />}
      {list.value?.length === 0 && (
        <Text style={s.meta}>No upcoming team invitations.</Text>
      )}
      {!!list.value?.length && (
        <View style={s.row}>
          <Text style={s.meta} accessibilityLiveRegion="polite">
            {unread} unread
          </Text>
          {unread > 0 && (
            <Action
              secondary
              label="Mark all invitations read"
              disabled={busy}
              onPress={() => void act()}
            />
          )}
        </View>
      )}
      {list.value?.map((invite) => (
        <View key={invite._id} style={[s.card, !invite.read && s.feature]}>
          <Text style={s.label}>{invite.read ? "Read" : "Unread"}</Text>
          <Text style={s.heading}>{invite.title}</Text>
          <Text style={s.meta}>{dateLabel(invite.startTime)}</Text>
          <Action
            label="Open meeting"
            accessibilityLabel={`Open ${invite.title}, ${dateLabel(invite.startTime)}`}
            disabled={busy}
            onPress={() => void act(invite)}
          />
        </View>
      ))}
    </>
  );
}
