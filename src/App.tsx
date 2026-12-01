import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Pressable,
  Text,
  View,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  ApiError,
  Client,
  Meeting,
  UserContext,
  client,
  dateLabel,
  history,
  message,
  pathFor,
  useResource,
} from "./api";
import { Join, MeetingRoom } from "./Room";
import { RoomSetup, type RoomDevices } from "./RoomView";
import { AfterMeeting } from "./Recap";
import { Action, Brand, Field, Notice, Page, ink, lilac, s } from "./ui";

import { BookingManagement, type Appointment, readAppointments } from "./BookingManagement";
import { TeamInvitations } from "./TeamInvitations";
import { Walkthrough } from "./Walkthrough";
import { Ask } from "./Ask";
import { BookingPage, AccountContent, Calendar } from "./WorkspaceViews";
import {
  AccountPage,
  Section,
  Drawer,
  TabBar,
  ProfileButton,
  FilterBar,
  LinkRow,
} from "./Navigation";

const emptyMeetings: Meeting[] = [];
const storage = "flo.staging.session.v1";
type Session = { token: string; context: UserContext };
async function identify(token: string): Promise<Session> {
  const context = await client(token)<UserContext>("/auth/me");
  if (context.workspace?.workspaceMode !== "flo_standalone")
    throw new Error("Choose a standalone Flo staging account.");
  return { context, token };
}
export default function App() {
  return (
    <SafeAreaProvider>
      <Entry />
    </SafeAreaProvider>
  );
}
function Entry() {
  const [demo, setDemo] = useState(false);
  const [session, setSession] = useState<Session>(),
    [checking, setChecking] = useState(true);
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await SecureStore.getItemAsync(storage);
        if (token) {
          const saved = await identify(token);
          if (active) setSession(saved);
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 401)
          await SecureStore.deleteItemAsync(storage);
        if (active) setError(message(e));
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const logout = useCallback(async () => {
    await SecureStore.deleteItemAsync(storage);
    setSession(undefined);
    setPassword("");
  }, []);
  async function login() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const auth = await client()<{ access_token: string }>("/auth/login", {
        email: email.trim(),
        password,
      });
      const next = await identify(auth.access_token);
      await SecureStore.setItemAsync(storage, next.token, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
      setPassword("");
      setSession(next);
    } catch (e) {
      setError(message(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (demo) return <Walkthrough exit={() => setDemo(false)} />;
  if (checking)
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#faf8f5",
        }}
      >
        <Brand />
      </View>
    );
  if (session)
    return (
      <Workspace session={session} logout={logout} demo={() => setDemo(true)} />
    );
  return (
    <Page>
      <Brand />
      <View style={{ flex: 0.25, minHeight: 56 }} />
      <Text style={s.label}>Staging workspace</Text>
      <Text style={s.title}>Sign in to Flo</Text>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoComplete="email"
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={() => {
          if (email.trim() && password) void login();
        }}
      />
      <Notice>{error}</Notice>
      <Action
        label={busy ? "Signing in…" : "Sign in"}
        disabled={busy || !password || !email.trim()}
        onPress={() => void login()}
      />
      <Action
        secondary
        label="Explore the design demo"
        onPress={() => setDemo(true)}
      />
    </Page>
  );
}
function Workspace({
  session,
  logout,
  demo,
}: {
  session: Session;
  demo: () => void;
  logout: () => Promise<void>;
}) {
  const [section, setSection] = useState<Section>("Home");
  const [tab, setTab] = useState<"Upcoming" | "Calendar" | "History" | "Invitations">(
      "Upcoming",
    ),
    [screen, setScreen] = useState<
      "list" | "manage" | "setup" | "room" | "recap" | "follow"
    >("list");
  const [drawer, setDrawer] = useState(false),
    [panel, setPanel] = useState<AccountPage | "Booking page">();
  const [followId, setFollowId] = useState<string>();
  const [selected, setSelected] = useState<Meeting>(),
    [join, setJoin] = useState<Join>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [roomDevices, setRoomDevices] = useState<RoomDevices>({
    mic: false,
    camera: false,
  });
  const lock = useRef(false);
  const api = useMemo<Client>(() => {
    const call = client(session.token);
    return async <T,>(path: string, body?: unknown, method?: "PUT" | "PATCH") => {
      try {
        return await call<T>(path, body, method);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) await logout();
        throw e;
      }
    };
  }, [session, logout]);
  const list = useResource(
    useCallback(() => api<Meeting[]>("/flo/meetings?organizer=1"), [api]),
    15000,
  );
  const [appointment, setAppointment] = useState<Appointment>();
  const showManagement = section === "Meetings" && tab === "Upcoming" && screen === "list" && !panel;
  const upcomingKey = showManagement
    ? list.value?.filter((m) => m.bookingManaged && !history(m))
        .map((m) => m._id + "/" + m.startTime + "/" + m.organizer?.state).join(",")
    : "";
  const appointments = useResource(useCallback(
    () => upcomingKey ? readAppointments(api) : Promise.resolve([]),
    [api, upcomingKey],
  ));
  const back = () => {
    setJoin(undefined);
    setSelected(undefined);
    setError("");
    setScreen("list");
    list.refresh();
  };
  async function enter(devices: RoomDevices) {
    if (!selected || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const ticket = await api<Join>(pathFor(selected) + "/media/join", {
        recordingConsent: selected.recordingMode === "required",
      });
      if (
        !ticket.controlToken ||
        !ticket.accessToken ||
        !ticket.serverUrl?.startsWith("wss://")
      )
        throw new Error(
          "This room is unavailable. Refresh Meetings and try again.",
        );
      setJoin(ticket);
      setRoomDevices(devices);
      setScreen("room");
    } catch (e) {
      setError(message(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen === "room") return false;
      if (screen !== "list") {
        if (!lock.current) back();
        return true;
      }
      if (panel) {
        setPanel(undefined);
        return true;
      }
      if (section !== "Home") {
        setSection("Home");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [screen, panel, section, list.refresh]);
  if (selected && screen === "manage" && appointment)
    return <BookingManagement key={selected._id} api={api} meeting={selected}
      initial={appointment} refreshMeetings={list.refresh} back={back} />;
  if (selected && screen === "room" && join)
    return (
      <MeetingRoom
        meeting={selected}
        join={join}
        devices={roomDevices}
        onLeave={back}
        onEnd={() => {
          setJoin(undefined);
          setTab("History");
          setScreen("recap");
          list.refresh();
        }}
      />
    );
  if (selected && (screen === "recap" || screen === "follow"))
    return (
      <AfterMeeting
        key={selected._id + screen}
        api={api}
        meeting={selected}
        back={back}
        initialFollow={screen === "follow"}
        outcomeId={followId}
      />
    );
  if (selected && screen === "setup")
    return (
      <RoomSetup
        key={selected._id}
        meeting={selected}
        busy={busy}
        error={error}
        back={back}
        join={(devices) => void enter(devices)}
      />
    );
  const meetings = list.value ?? emptyMeetings;
  const bookings = meetings
    .filter((m) => m.bookingManaged)
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
  const upcoming = bookings.filter((m) => !history(m));
  const past = bookings.filter(history).reverse();
  const name =
    session.context.user.name ||
    session.context.user.firstName ||
    session.context.user.email;
  function navigate(next: Section) {
    setPanel(undefined);
    setSection(next);
    setScreen("list");
    setError("");
  }
  function choose(m: Meeting, view: "setup" | "recap" | "follow", id?: string) {
    setFollowId(id);
    setSelected(m);
    setError("");
    setScreen(view);
  }
  function meetingCard(m: Meeting, index: number) {
    const ended = history(m),
      available = m.organizer?.canPrepare || m.organizer?.roomOpen;
    const label = m.organizer?.hasJoined
      ? "Rejoin room"
      : m.organizer?.canPrepare
        ? "Enter room early"
        : "Join room";
    const manageable = showManagement && !ended
      ? appointments.value?.find((a) => a.id === m._id && a.canChange && a.status === "confirmed")
      : undefined;
    return (
      <View key={m._id} style={[s.card, index === 0 && !ended && s.feature]}>
        <Text style={s.label}>
          {ended
            ? "Meeting history"
            : m.organizer?.roomOpen
              ? "●  Room open"
              : "Upcoming meeting"}
        </Text>
        <Text style={s.heading}>{m.title}</Text>
        <Text style={s.meta}>{dateLabel(m.startTime)}</Text>
        {ended && m.organizer?.state === "ended" && (
          <Action
            secondary
            label="Recap & actions"
            onPress={() => choose(m, "recap")}
          />
        )}
        {!ended && available && (
          <Action label={label} onPress={() => choose(m, "setup")} />
        )}
        {manageable && (
          <Action label="Manage booking" secondary onPress={() => {
            setAppointment(manageable);
            setSelected(m);
            setScreen("manage");
          }} />
        )}
        {!ended && !available && (
          <Text style={s.meta}>
            Join opens when the host opens the room or at the scheduled time.
          </Text>
        )}
      </View>
    );
  }
  const footer = <TabBar current={section} go={navigate} />;
  const header = (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 12,
      }}
    >
      <ProfileButton name={name} onPress={() => setDrawer(true)} />
      {section === "Meetings" && !panel ? (
        <Pressable
          accessibilityRole="button"
          style={{
            borderWidth: 1,
            borderColor: "#d8d0dd",
            borderRadius: 24,
            padding: 11,
          }}
          onPress={() => setPanel("Booking page")}
        >
          <Text style={s.label}>Booking page</Text>
        </Pressable>
      ) : (
        <Brand />
      )}
    </View>
  );
  const menu = drawer && (
    <Drawer
      name={name}
      workspace={session.context.workspace.name}
      close={() => setDrawer(false)}
      select={(page) => {
        setDrawer(false);
        setPanel(page);
      }}
      logout={() => {
        setDrawer(false);
        void logout().catch((e) => setError(message(e)));
      }}
      demo={() => {
        setDrawer(false);
        demo();
      }}
    />
  );
  if (section === "Follow-ups" && !panel)
    return (
      <>
        {menu}
        <FollowupsList
          api={api}
          footer={footer}
          header={header}
          name={name}
          meetings={meetings}
          onSelect={(m, id) => choose(m, "follow", id)}
        />
      </>
    );
  const resources = (
    <>
      <Notice>{list.error || error}</Notice>
      {list.error && <Action label="Retry" secondary onPress={list.refresh} />}
      {!list.value && !list.error && <ActivityIndicator />}
    </>
  );
  return (
    <>
      {menu}
      <Page key={panel || section} footer={footer}>
        {panel ? (
          <LinkRow
            title={"Back to " + section}
            onPress={() => setPanel(undefined)}
          />
        ) : (
          header
        )}
        {panel === "Booking page" ? (
          <BookingPage api={api} workspace={session.context.workspace.name} />
        ) : panel ? (
          <>
          {panel === "Notifications" && <LinkRow title="Team invitations" onPress={() => {
            navigate("Meetings");
            setTab("Invitations");
          }} />}
          <AccountContent
            key={panel}
            page={panel}
            context={session.context}
            api={api}
            meetings={meetings}
          />
          </>
        ) : section === "Ask Flo" ? (
          <Ask api={api} />
        ) : section === "Meetings" ? (
          <>
            <Text style={s.meta}>
              {new Date().toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </Text>
            <Text style={s.title}>Meetings</Text>
            <FilterBar
              items={["Upcoming", "Calendar", "Invitations", "History"] as const}
              value={tab}
              select={setTab}
            />
            {tab !== "Invitations" && resources}
            {showManagement && appointments.error && <>
              <Notice>{appointments.error}</Notice>
              <Action secondary label="Reload booking controls" onPress={appointments.refresh} />
            </>}
            {tab === "Invitations" ? (
              <TeamInvitations api={api} open={(m) => choose(m, "setup")} />
            ) : tab === "Calendar" ? (
              <Calendar meetings={bookings} renderMeeting={meetingCard} />
            ) : (tab === "History" ? past : upcoming).length ? (
              (tab === "History" ? past : upcoming).map(meetingCard)
            ) : (
              list.value && (
                <Text style={s.meta}>
                  {tab === "Upcoming"
                    ? "No upcoming guest bookings."
                    : "No past guest bookings."}
                </Text>
              )
            )}
          </>
        ) : section === "Live" ? (
          <>
            <Text style={s.meta}>{session.context.workspace.name}</Text>
            <Text style={s.title}>Live</Text>
            {resources}
            <Text style={s.heading}>Meeting rooms</Text>
            {upcoming
              .filter((m) => m.organizer?.roomOpen || m.organizer?.canPrepare)
              .map(meetingCard)}
            {list.value &&
              !upcoming.some(
                (m) => m.organizer?.roomOpen || m.organizer?.canPrepare,
              ) && (
                <Text style={s.meta}>
                  Your booked rooms appear here when they open.
                </Text>
              )}
            <LinkRow
              title="Meetings"
              detail="View your calendar"
              onPress={() => navigate("Meetings")}
            />
            <LinkRow
              title="Start a huddle"
              detail="Open Flo Live in your browser"
              onPress={() =>
                void Linking.openURL(
                  "https://taskologic-flo-staging.vercel.app/app/live",
                ).catch((e) => setError(message(e)))
              }
            />
          </>
        ) : (
          <>
            <Text style={s.meta}>
              {new Date().toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </Text>
            <Text style={s.title}>Home</Text>
            <Text style={s.meta}>
              {name} · {session.context.workspace.name}
            </Text>
            {resources}
            <Text style={s.heading}>Up next</Text>
            {upcoming.length
              ? meetingCard(upcoming[0], 0)
              : list.value && (
                  <View style={[s.card, s.feature]}>
                    <Text style={s.heading}>Your calendar is clear</Text>
                    <LinkRow
                      title="Booking page"
                      onPress={() => setPanel("Booking page")}
                    />
                  </View>
                )}
            <LinkRow
              title="Ask Flo"
              detail="Who booked this week?"
              onPress={() => navigate("Ask Flo")}
            />
            <LinkRow
              title="Follow-ups"
              detail="Review your commitments"
              onPress={() => navigate("Follow-ups")}
            />
            {past[0] && past[0].organizer?.state === "ended" && (
              <LinkRow
                title="Latest recap"
                detail={past[0].title}
                onPress={() => choose(past[0], "recap")}
              />
            )}
            <LinkRow
              title="Design walkthrough"
              detail="Explore a sample meeting from booking to recap"
              onPress={demo}
            />
          </>
        )}
      </Page>
    </>
  );
}

function FollowupsList({
  api,
  footer,
  header,
  name,
  meetings,
  onSelect,
}: {
  api: Client;
  footer: React.ReactNode;
  header: React.ReactNode;
  name: string;
  meetings: Meeting[];
  onSelect: (m: Meeting, id: string) => void;
}) {
  const [filter, setFilter] = useState<"Open" | "Done">("Open");
  const result = useResource(
    useCallback(
      () =>
        api<
          {
            _id: string;
            sessionId?: string;
            title: string;
            type: string;
            status: string;
            dueDate?: string;
            meetingReview?: { status: string };
          }[]
        >("/flo/outcomes"),
      [api],
    ),
    10000,
  );
  const rows = result.value?.filter(
    (o) =>
      o.sessionId &&
      ["commitment", "follow_up"].includes(o.type) &&
      (o.status === "resolved") === (filter === "Done") &&
      o.status !== "archived" &&
      o.meetingReview?.status !== "rejected" &&
      meetings.some((m) => m._id === o.sessionId && m.bookingManaged),
  );
  return (
    <Page footer={footer}>
      {header}
      <Text style={s.meta}>{name}</Text>
      <Text style={s.title}>Follow-ups</Text>
      <FilterBar
        items={["Open", "Done"] as const}
        value={filter}
        select={setFilter}
      />
      <Text style={s.heading}>
        {filter === "Done" ? "Completed by you" : "Your commitments"}
      </Text>
      <Notice>{result.error}</Notice>
      {!rows && !result.error && <ActivityIndicator />}
      {rows && !rows.length && (
        <Text style={s.meta}>
          {filter === "Done"
            ? "Completed follow-ups will appear here."
            : "No open follow-ups from booked meetings."}
        </Text>
      )}
      {rows?.map((o) => {
        const meeting = meetings.find((m) => m._id === o.sessionId)!;
        return (
          <View key={o._id} style={s.card}>
            <Text style={s.label}>{meeting.title}</Text>
            <Text style={s.heading}>{o.title}</Text>
            <Text style={s.meta}>
              {o.status === "resolved"
                ? "Done"
                : o.dueDate
                  ? "Due " + new Date(o.dueDate).toLocaleDateString()
                  : "No due date"}
            </Text>
            <Action
              secondary
              label="View follow-up"
              onPress={() => onSelect(meeting, o._id)}
            />
          </View>
        );
      })}
    </Page>
  );
}
