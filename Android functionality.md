# Flo Android functionality

Scope is the signed-in staging app, the supplied mobile designs, and the guest journeys those screens open. The design walkthrough uses sample data. A screen appearing there does not establish that it works for a signed-in account.

| Order | Workflow | Available in the native app | Remaining work or evidence |
| --- | --- | --- | --- |
| 1 | One-off availability | Hosts with an existing booking profile can now add a 30-minute time, see the saved time, or confirm its removal. Private pages stay private. | Verify the signed release against a disposable account on hosted staging. |
| 2 | Booking setup and recurring hours | Create a private address, edit the public name, set weekly hours and a time zone, publish or unpublish, and share the public page. Recording choices follow workspace capability. | Complete one uninterrupted first-ever page creation on the release APK with a fresh host in a booking-enabled standalone staging workspace. |
| 3 | Booked meetings and invitations | Hosts can reschedule and cancel eligible bookings. Meetings and Notifications lead to the team invitation inbox. Members can open the invited room setup, mark individual invitations read by opening them, or mark all read. | Verify a populated inbox in the signed APK with two accounts in the same standalone staging workspace. Verify guest identity reuse and re-entry from a confirmation email. |
| 4 | Live and recording | Booked rooms have native media controls, guest admission, leave and end actions, recording controls and status. Instant huddles open on the web. | Connect instant huddles to the native room where supported. Verify recording from a muted host, guest notice and exit, stop and restart, timing on both clients, and workspace recording restrictions. Verify sleep, reconnect, audio routing and permissions on hardware. |
| 5 | Recap and follow-ups | View captured notes, edit and send a guest recap, view Open or Done follow-ups, and mark eligible suggestions done. | Connect the remaining review and editing actions, source detail, ownership and due-date workflows supported by staging. Verify capture-to-recap processing and actual email delivery separately. |
| 6 | Home and Ask Flo | Home shows upcoming meetings and recent recap access. Ask Flo supports weekly bookings, sharing a link and team invitations. | Cover remaining designed Home activity and contextual links. Complete voice input and verify confirmation, cancel and recovery paths for the supported Ask Flo actions. |
| 7 | Memory, Moments, Outcomes and Notifications | Drawer pages can fetch and expand lists. Memory currently combines meetings, moments and outcomes. | Connect search, filters, source navigation, review actions and notification read state to their corresponding services. |
| 8 | Account and release | Sign-in, session restoration, sign-out, profile details and several web account destinations exist. | Complete the designed account editing, settings and sign-in recovery paths. Verify role-specific access and browser handoffs for team, billing and support. Run accessibility, deep-link, upgrade, offline and interrupted-session checks across the completed journeys. |

## Verification for one-off times

The Android emulator exercised signed-in navigation, adding a time, reopening the booking page, keeping a time when prompted and confirming removal. The emulator used a private fixture booking profile. In a separate run, the staging booking service and controller used a temporary local MongoDB. That check verified public guest availability, concurrent adds, conflicts with a scheduled meeting, removal and the 30-minute notice rule. The mobile suite also checks daylight-saving transitions and the 60-day cutoff.

The device test entry is `test/device/booking-entry.js`. It uses synthetic responses and is excluded from the normal app entry. The repeatable UI driver is `test/device/booking.py`.

## Verification for booking setup and weekly hours

The release APK signed into the disposable standalone host on hosted staging, added Monday 09:00–17:00 in America/Chicago, and published. A signed-out guest browser showed 16 half-hour slots on Monday, November 30. The Android host then made the page private and removed the test range. The service confirmed the original hours, zone, name, address, recording preference, one-off times and visibility.

The Android emulator also completed the entire first-time screen sequence with a fresh isolated fixture, from name and permanent address through weekly hours, publication and unpublishing.

First-time creation was tested separately against the hosted shared booking API with an unused disposable host. Its private page returned 404 to guests, then its two Tuesday ranges in America/New_York produced seven guest choices after publication. The test returned the page to private. The newly provisioned standalone QA workspace returned “Booking page unavailable” before setup, and the enabled standalone host already had a permanent address.

The guest journey includes opening a booking or confirmation link on the phone and carrying the verified guest identity into the lobby.

## Verification for host booking changes

The signed Android staging build rescheduled a confirmed December 2, 2026 booking from 8:30 to 9:00 a.m. America/Chicago, then cancelled it. The booking disappeared from Upcoming. The guest received the verification, confirmation, rescheduling and cancellation emails in Gmail. The cancellation email opened a receipt showing “Booking cancelled.”

The public calendar released the original time on reschedule and the replacement time on cancellation. Each valid future room link returned the scheduled-room response (425). Rescheduling revoked the original link and cancellation revoked the replacement (404). The test restored the organizer’s original private page and availability settings.

The guest inbox was verified directly. The disposable organizer’s cancellation email was queued at the time of the calendar check. Organizer inbox delivery remains unverified.

On the Android emulator, a synthetic guest reservation was rescheduled, kept at the cancellation prompt, then cancelled. Upcoming removed the reservation. The renderer test also exercises a stale revision and requires a new confirmation.

An isolated run of the staging booking service verified guest confirmation, host rescheduling and host cancellation against MongoDB. The guest receipt reflected the changed time and cancellation. Public availability restored each released time, and the former guest links returned 404. Email notification checks used a test transport.

## Verification for team invitations

The signed APK opened the disposable standalone member’s empty inbox on hosted staging. On the Android emulator, two synthetic invitations exercised the populated screen. Opening the first displayed the correct meeting setup and reduced the unread count from two to one. Marking all read reduced it to zero, and navigating away and back preserved that result. Run the device driver with `--invitations` against the fixture build to repeat this check.

In the shared disposable staging workspace, an organizer scheduled a team meeting for a second QA account. The recipient fetched the unread invitation, opened the matching meeting, marked it read, and fetched its saved read state. Ending the test meeting removed it from the inbox. An isolated HTTP test against the staging server code and MongoDB also verified individual and bulk reads with two invitations.
