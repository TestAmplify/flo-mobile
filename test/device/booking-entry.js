// Emulator-only entry point. The normal staging build starts at index.js.
let profile = null;
const originalTime = new Date(Date.now() + 2 * 86400000).toISOString();
const newTime = new Date(Date.now() + 3 * 86400000).toISOString();
const invitations = [
  { _id: "team-a", title: "Android planning", startTime: originalTime, read: false },
  { _id: "team-b", title: "Android review", startTime: newTime, read: false },
];
let appointment = { id: "fixture-booking", guestEmail: "guest@example.test",
  status: "confirmed", canChange: true, revision: 1, startTime: originalTime, slots: [newTime] };

global.fetch = async (url, init = {}) => {
  const path = String(url).replace(
    "https://taskologic-staging-api.onrender.com",
    "",
  );
  let status = 200;
  let result;
  switch (path) {
    case "/auth/login":
      result = { access_token: "emulator-fixture" };
      break;
    case "/auth/me":
      result = {
        user: { name: "QA Host", email: "host@example.test" },
        workspace: { name: "Android QA", workspaceMode: "flo_standalone" },
      };
      break;
    case "/flo/meetings?organizer=1":
      result = [{ _id: appointment.id, title: "Android QA booking", bookingManaged: true,
        startTime: appointment.startTime, organizer: { state: appointment.status === "cancelled" ? "cancelled" : "scheduled" } }];
      break;
    case "/flo/booking-settings/appointments":
      result = { bookings: [appointment] };
      break;
    case "/flo/booking-settings/team-invites":
      result = invitations;
      break;
    case "/flo/booking-settings/team-invites/read": {
      if (init.method !== "PATCH") throw new Error("Expected PATCH");
      const { meetingId } = JSON.parse(init.body);
      for (const invite of invitations) {
        if (!meetingId || invite._id === meetingId) invite.read = true;
      }
      result = { ok: true };
      break;
    }
    case "/flo/meetings/team-a":
      result = { ...invitations[0], callMode: "audio" };
      break;
    case "/flo/booking-settings/appointments/fixture-booking/reschedule":
    case "/flo/booking-settings/appointments/fixture-booking/cancel": {
      const body = JSON.parse(init.body);
      if (!body.timeZone || body.revision !== appointment.revision || !appointment.canChange) {
        status = 409;
        result = { message: "This booking changed. Refresh and check the time." };
      } else if (path.endsWith("/reschedule") && appointment.slots.includes(body.startTime)) {
        appointment = { ...appointment, revision: appointment.revision + 1, slots: [appointment.startTime], startTime: body.startTime };
        result = appointment;
      } else if (path.endsWith("/cancel")) {
        appointment = { ...appointment, revision: appointment.revision + 1, canChange: false, status: "cancelled", slots: [] };
        result = appointment;
      } else throw new Error("Invalid time");
      break;
    }
    case "/flo/meetings/access-options":
      result = { recordingAvailable: false };
      break;
    case "/flo/booking-settings":
      if (init.method === "PUT") {
        const body = JSON.parse(init.body);
        profile = { slots: [], weeklyHours: [], url: "https://example.test/book/qa-bookings", ...profile, ...body };
        result = profile;
      } else {
        result = { profile };
      }
      break;
    case "/flo/booking-settings/slots": {
      const { action, startTime, timeZone } = JSON.parse(init.body);
      if (
        init.method !== "POST" ||
        init.headers.Authorization !== "Bearer emulator-fixture" ||
        !timeZone ||
        (action !== "weekly" && !Number.isFinite(Date.parse(startTime)))
      ) {
        status = 400;
        result = { message: "Invalid booking request" };
        break;
      }
      if (action === "weekly") {
        profile.weeklyZone = timeZone;
        profile.weeklyHours = JSON.parse(init.body).ranges;
      } else if (action === "add") profile.slots.push(startTime);
      else if (action === "remove")
        profile.slots = profile.slots.filter((value) => value !== startTime);
      else throw new Error("Unexpected slot action");
      result = profile;
      break;
    }
    default:
      throw new Error("Unexpected emulator request " + path);
  }
  return new Response(JSON.stringify(result), {
    status,
    headers: { "Content-Type": "application/json" },
  });
};
require("../../index");
