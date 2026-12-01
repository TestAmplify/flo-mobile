import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import ts from "typescript";
import React from "react";
import renderer, { act } from "react-test-renderer";

const require = createRequire(import.meta.url);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("Maya creates and publishes a booking page, sets weekly hours, manages a time, and completes the booked meeting", async () => {
  const meeting = {
    _id: "meeting-leo",
    title: "Design review with Leo",
    bookingManaged: true,
    startTime: "2026-11-24T15:30:00Z",
    organizer: { state: "scheduled", canPrepare: true, roomOpen: false },
  };
  const credentials = {
    accessToken: "fake-media",
    controlToken: "fake-control",
    sessionId: "session-leo",
    serverUrl: "wss://media.invalid",
    canPublish: true,
  };
  let state = "off",
    agreed = false,
    preparing = true,
    canStartAlone = false,
    waitingGuest = false,
    hasGuest = false,
    ended = false,
    done = false,
    sent;
  let persisted;
  let awakeRooms = 0;
  const mediaProps = [],
    calls = [];
  const captures = {
    captures: [
      { state: "ready", analysis: { summary: "Leo approved the new finish." } },
    ],
    outcomes: [
      {
        _id: "next",
        captureId: "capture",
        type: "commitment",
        title: "Send sample Friday",
        meetingReview: { status: "suggested" },
      },
    ],
  };
  const replacement = new Date(Date.now() + 3 * 86400000).toISOString();
  const bookingId = "future-appointment";
  let appointment = { id: bookingId, revision: 1, guestEmail: "guest@example.test", startTime: new Date(Date.now() + 2 * 86400000).toISOString(), slots: [replacement], canChange: true, status: "confirmed" };
  const invites = ["Design sync", "Staff review"].map((title, i) => ({
    _id: "invited-" + i, title, startTime: replacement, read: false,
  }));
  let bookingProfile = null;
  let slotWrites = 0;
  const route = (path, body, method) => {
    switch (path) {
      case "/auth/login":
        return { access_token: "fake-host" };
      case "/auth/me":
        return {
          user: { name: "Maya Rivera" },
          workspace: { name: "Forma Studio", workspaceMode: "flo_standalone" },
        };
      case "/flo/moments": return [];
      case "/flo/meetings/access-options": return {recordingAvailable:false};
      case "/flo/booking-settings":
        if (method === "GET") return {profile:bookingProfile};
        assert.equal(method, "PUT");
        bookingProfile = {slots:[], weeklyHours:[], url:"https://example.test/book/maya-studio", ...bookingProfile, ...body};
        return bookingProfile;
      case "/flo/booking-settings/slots": {
        assert.ok(body.timeZone);
        if (body.action === "weekly") {
          assert.equal(method, "POST");
          bookingProfile.weeklyZone = body.timeZone;
          bookingProfile.weeklyHours = body.ranges;
        } else if (body.action === "add") {
          slotWrites++;
          if (slotWrites === 1) throw new Error("That time is no longer available.");
          bookingProfile.slots = [body.startTime];
        } else {
          assert.equal(body.action, "remove");
          assert.deepEqual(bookingProfile.slots, [body.startTime]);
          bookingProfile.slots = [];
        }
        return bookingProfile;
      }
      case "/flo/booking-settings/this-week": return {bookings:[],total:0,timeZone:"America/Chicago"};
      case "/flo/meetings?organizer=1":
        return [meeting, { _id: bookingId, bookingManaged: true, title: "Guest appointment", startTime: appointment.startTime,
          organizer: { state: appointment.status === "confirmed" ? "scheduled" : "cancelled" } }];
      case "/flo/booking-settings/team-invites": return invites;
      case "/flo/booking-settings/team-invites/read":
        assert.equal(method, "PATCH");
        for (const invite of invites) if (!body.meetingId || invite._id === body.meetingId) invite.read = true;
        return {read:true};
      case "/flo/meetings/invited-0": return {...invites[0], callMode:"audio", capabilities:{canManage:false}};
      case "/flo/booking-settings/appointments": return {bookings:[appointment]};
      case "/flo/booking-settings/appointments/future-appointment/reschedule":
        assert.equal(body.revision, appointment.revision);
        assert.ok(body.timeZone);
        assert.equal(body.startTime, replacement);
        if (appointment.revision === 1) {
          appointment = {...appointment, revision:2};
          throw new Error("That time is no longer available.");
        }
        appointment = {...appointment, revision:3, startTime:replacement, slots:[]};
        return appointment;
      case "/flo/booking-settings/appointments/future-appointment/cancel":
        assert.equal(body.revision, 3);
        appointment = {...appointment, revision:4, status:"cancelled", canChange:false};
        return appointment;
      case "/flo/meetings/meeting-leo/media/join":
        assert.equal(body.recordingConsent, false);
        return credentials;
      case "/flo/meetings/meeting-leo/captures":
        return {
          ...captures,
          outcomes: captures.outcomes.map((o) => ({
            ...o,
            status: done ? "resolved" : "open",
          })),
        };
      case "/flo/booking-settings/recap/meeting-leo":
        assert.equal(ended, true);
        if (body) sent = body;
        return {
          canSend: true,
          recipient: "leo@example.test",
          draft: {
            notes: "Leo approved the new finish.",
            followups: "Send sample Friday",
          },
          emails: sent ? [{ state: "queued" }] : [],
        };
      case "/flo/meetings/meeting-leo/captures/capture/outcomes/next/review":
        assert.equal(body.action, "resolve");
        done = true;
        return {};
    }
    const prefix = "/flo/media-sessions/session-leo/control/";
    assert.ok(path.startsWith(prefix), path);
    switch (path.slice(prefix.length)) {
      case "open-booking-early":
        preparing = false;
        break;
      case "capture-request":
        state = "consent";
        break;
      case "capture-consent":
        agreed = body.accepted;
        break;
      case "capture-start":
        assert.equal(agreed, true);
        state = "recording";
        break;
      case "capture-stop":
        state = "off";
        canStartAlone = true;
        break;
      case "capture-start-early":
        assert.equal(hasGuest, false);
        state = "starting";
        waitingGuest = true;
        break;
      case "guest-decision":
        assert.deepEqual(body, { requestId: "guest-leo", decision: "approve" });
        waitingGuest = false;
        hasGuest = true;
        state = "recording";
        break;
      case "end":
        ended = true;
        meeting.organizer.state = "ended";
        break;
      case "status":
        return {
          isHost: true,
          bookingRoom: preparing ? "preparing" : "open",
          admissions: waitingGuest ? [{ id: "guest-leo", name: "Leo", state: "requested", verified: true }] : [],
          capture: {
            enabled: true,
            canManage: true,
            state,
            accepted: agreed,
            waiting: [],
            canStartAlone: canStartAlone && !hasGuest,
            waitingForAudio: state === "starting",
            ...(state === "recording" ? { elapsedMs: 12_000 } : {}),
          },
        };
      default:
        assert.fail(path);
    }
    return {};
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const { origin, pathname, search } = new URL(url);
    assert.equal(origin, "https://taskologic-staging-api.onrender.com");
    const path = pathname + search;
    if (!path.includes("login"))
      assert.equal(
        init.headers.Authorization,
        path.includes("/control/") ? "Bearer fake-control" : "Bearer fake-host",
      );
    calls.push(path);
    try {
      return Response.json(route(path, init.body ? JSON.parse(init.body) : undefined, init.method));
    } catch (error) {
      if (error.message !== "That time is no longer available.") throw error;
      return Response.json({message:error.message}, {status:409});
    }
  };
  const hosts = Object.fromEntries(
    [
      "View",
      "Text",
      "TextInput",
      "Image",
      "ScrollView",
      "ActivityIndicator",
      "Pressable",
      "Switch",
      "StatusBar",
      "KeyboardAvoidingView",
    ].map((k) => [k, k]),
  );
  const mocks = {
    "react-native-webview": {WebView:"WebView"},
    "@expo/vector-icons/Ionicons": "Icon",
    "expo-keep-awake": {
      useKeepAwake() {
        React.useEffect(() => {
          awakeRooms += 1;
          return () => { awakeRooms -= 1; };
        }, []);
      },
    },
    "react-native": {
      ...hosts,
      Platform: { OS: "ios" },
      BackHandler: { addEventListener: () => ({ remove() {} }) },
      StyleSheet: { create: (v) => v, absoluteFill: {} },
      Modal: "Modal",
    },
    "expo-secure-store": {
      getItemAsync: async () => persisted,
      setItemAsync: async (_, v) => {
        persisted = v;
      },
    },
    "react-native-safe-area-context": {
      SafeAreaProvider: "SafeAreaProvider",
      SafeAreaView: "SafeAreaView",
    },
    "livekit-client": { Track: { Source: { Camera: "camera" } } },
    "@livekit/react-native": {
      AudioSession: {
        startAudioSession: async () => {},
        stopAudioSession: async () => {},
      },
      LiveKitRoom: (p) => {
        React.useEffect(() => {
          mediaProps.push([p.audio, p.video]);
          p.onConnected();
        }, []);
        return p.children;
      },
      useLocalParticipant: () => ({
        localParticipant: {},
        isMicrophoneEnabled: false,
        isCameraEnabled: false,
      }),
      useTracks: () => [
        { participant: { identity: "maya", name: "Maya Rivera", isLocal: true, isMicrophoneEnabled: false }, publication: { isMuted: true } },
        ...(hasGuest ? [{ participant: { identity: "leo", name: "Leo", isLocal: false, isMicrophoneEnabled: true }, publication: { isMuted: false } }] : []),
      ],
      isTrackReference: (track) => Boolean(track.publication),
      VideoTrack: "VideoTrack",
    },
  };
  const cache = new Map();
  function load(name) {
    if (name in mocks) return mocks[name];
    if (name.endsWith(".png")) return 1;
    if (name.endsWith("walkthrough.json")) return "<html></html>";
    if (!name.startsWith("./")) return require(name);
    if (cache.has(name)) return cache.get(name);
    const base = new URL("../src/" + name.slice(2), import.meta.url);
    const file = [".tsx", ".ts"]
      .map((ext) => base.href + ext)
      .find((f) => fs.existsSync(new URL(f)));
    const code = ts.transpileModule(fs.readFileSync(new URL(file), "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    const mod = { exports: {} };
    new Function("require", "module", "exports", code)(load, mod, mod.exports);
    cache.set(name, mod.exports);
    return mod.exports;
  }
  const App = load("./App").default;
  let tree;
  const press = async (label) => {
    const node = tree.root.findAll(
      (n) =>
        n.type === "Pressable" &&
        (n.props.accessibilityLabel === label ||
          n.findAllByType("Text").some((t) => t.props.children === label)),
    )[0];
    assert.ok(node, label);
    assert.ok(!node.props.disabled, label + " disabled");
    await act(async () => {
      node.props.onPress();
    });
  };
  const edit = async (label, value) => {
    await act(async () => {
      tree.root
        .findAllByType("TextInput")
        .find((n) => n.props.accessibilityLabel === label)
        .props.onChangeText(value);
    });
  };
  try {
    await act(async () => {
      tree = renderer.create(React.createElement(App));
    });
    await edit("Email", "maya@example.test");
    await edit("Password", "test");
    await press("Sign in");
    assert.equal(persisted, "fake-host");
    await press("Open account menu");
    await press("Moments");
    await press("Back to Home");
    await press("Design walkthrough");
    assert.equal(tree.root.findAllByType("WebView").length,1);
    await press("Exit demo");
    await press("Ask Flo");
    await press("Who booked this week?");
    assert.ok(calls.includes("/flo/booking-settings/this-week"));
    await press("Meetings");
    await press("Invitations");
    await press("Open meeting");
    assert.equal(tree.root.findAllByType("Switch").length, 1);
    await press("Back to Meetings");
    assert.deepEqual(invites.map(item => item.read), [true, false]);
    await press("Mark all invitations read");
    assert.deepEqual(invites.map(item => item.read), [true, true]);
    await press("Calendar");
    await press("Next month");
    await press("Upcoming");
    await press("Manage booking");
    const slotLabel = load("./bookingTimes").timeLabel(Date.parse(replacement));
    for (let i = 0; i < 2; i++) {
      await press("Reschedule booking");
      await press(slotLabel);
      await press("Confirm new time");
    }
    assert.equal(appointment.startTime,replacement);
    await press("Cancel booking");
    await press("Keep booking");
    assert.equal(appointment.status,"confirmed");
    await press("Cancel booking");
    await press("Confirm cancellation");
    assert.equal(appointment.status,"cancelled");
    await press("Back to Upcoming");
    await press("Booking page");
    await edit("Public name", "Maya Studio");
    await edit("Flo address", "maya-studio");
    await press("Create private page");
    assert.equal(bookingProfile.enabled,false);
    assert.equal(bookingProfile.recordingMode,"off");
    await press("Add hours for Monday");
    await press("Add another range");
    await edit("Monday start 2","16:30");
    await press("Save weekly hours");
    assert.equal(bookingProfile.weeklyHours.length,0);
    assert.ok(tree.root.findAllByType("Text").some(n=>n.props.children==="Monday has overlapping hours."));
    await edit("Monday start 2","18:00");
    await edit("Monday end 2","20:00");
    await press("Change time zone");
    await edit("Time zone","America/New_York");
    await press("Copy Monday to Tue–Fri");
    await press("Save weekly hours");
    assert.equal(bookingProfile.weeklyHours.length,10);
    assert.equal(bookingProfile.weeklyZone,"America/New_York");
    await press("Publish booking page");
    assert.equal(bookingProfile.enabled,true);
    await press("Back to Meetings");
    await press("Booking page");
    await press("Make page private");
    assert.equal(bookingProfile.enabled,false);
    assert.equal(bookingProfile.weeklyHours.length,10);
    await press("Add a one-off time");
    await press("Later dates");
    const time = tree.root.findAllByType("Pressable").find(n =>
      n.props.accessibilityState?.selected === false && /\d[:.]\d{2}/.test(n.props.accessibilityLabel));
    assert.ok(time);
    await press(time.props.accessibilityLabel);
    await press("Add time");
    assert.ok(tree.root.findAllByType("Text").some(n => n.props.children === "That time is no longer available."));
    await press("Add time");
    assert.equal(bookingProfile.slots.length, 1);
    await press("Back to Meetings");
    await press("Booking page");
    const remove = tree.root.findAllByType("Pressable").find(n => n.props.accessibilityLabel?.startsWith("Remove ")).props.accessibilityLabel;
    await press(remove);
    await press("Keep time");
    assert.equal(bookingProfile.slots.length, 1);
    await press(remove);
    await press("Confirm removal");
    assert.equal(bookingProfile.slots.length, 0);
    await press("Back to Meetings");
    await press("Enter room early");
    assert.equal(awakeRooms, 0);
    assert.deepEqual(tree.root.findAllByType("Switch").map(n => n.props.value), [false, false]);
    await press("Enter room early");
    assert.equal(awakeRooms, 1);
    await press("Leave meeting options");
    await press("Leave room");
    assert.equal(awakeRooms, 0);
    await press("Enter room early");
    await press("Enter room early");
    assert.deepEqual(mediaProps, [
      [false, false],
      [false, false],
    ]);
    assert.equal(awakeRooms, 1);
    await press("Open meeting early");
    await press("Recording options");
    await press("Request recording consent");
    await press("OK");
    assert.equal(tree.root.findAllByProps({ accessibilityLabel: "Recorded time 00:12" }).length, 0);
    await press("Start audio recording");
    assert.ok(tree.root.findAllByProps({ accessibilityLabel: "Recorded time 00:12" }).length > 0);
    assert.equal(tree.root.findAllByType("Modal").length, 0);
    await press("Recording options");
    await press("Stop recording");
    await press("Recording options");
    await press("Start recording");
    assert.ok(calls.some(path => path.endsWith("/capture-start-early")));
    assert.ok(tree.root.findAllByType("Text").some(node => node.props.children === "Ready to record · Waiting for audio"));
    assert.equal(tree.root.findAllByProps({ accessibilityLabel: "Recorded time 00:12" }).length, 0);
    await press("1 guest waiting");
    await press("Admit guest");
    assert.ok(tree.root.findAllByProps({ accessibilityLabel: "Recorded time 00:12" }).length > 0);
    const guestVideo = tree.root.findByType("VideoTrack");
    assert.equal(guestVideo.props.objectFit, "contain");
    assert.ok(tree.root.findAllByProps({ accessibilityLabel: "Leo, microphone on" }).length > 0);
    assert.equal(guestVideo.parent.findAllByProps({ accessibilityLabel: "Leo, microphone on" }).length, 0);
    await press("Focus You · Host, microphone off");
    assert.ok(tree.root.findAllByProps({ accessibilityLabel: "Focus Leo, microphone on" }).length > 0);
    await press("Leave meeting options");
    await press("Keep meeting");
    assert.equal(awakeRooms, 1);
    await press("Leave meeting options");
    await press("End for everyone");
    await press("Review & send");
    assert.equal(awakeRooms, 0);
    const input = tree.root
      .findAllByType("TextInput")
      .find((n) => n.props.accessibilityLabel === "Meeting notes");
    assert.equal(input.props.value, "Leo approved the new finish.");
    assert.equal(sent, undefined);
    await edit("Meeting notes", "Leo approved brushed aluminium.");
    await press("Send email");
    assert.deepEqual(sent, {
      notes: "Leo approved brushed aluminium.",
      followups: "Send sample Friday",
    });
    await press("View follow-ups");
    await press("Mark done");
    assert.equal(done, true);
  } finally {
    if (tree) await act(async () => tree.unmount());
    globalThis.fetch = originalFetch;
  }
});
