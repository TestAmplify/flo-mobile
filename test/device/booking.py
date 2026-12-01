"""Run on a dedicated emulator with the booking-entry.js fixture build installed."""
import argparse
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET


def run(adb, serial, screenshots, manage=False, invitations=False):
    def device(*args):
        return subprocess.check_output([adb, "-s", serial, *args], timeout=25)

    def nodes():
        filename = "/data/local/tmp/flo-booking-test.xml"
        device("shell", "uiautomator", "dump", filename)
        return list(ET.fromstring(device("exec-out", "cat", filename)).iter("node"))

    def bounds(node):
        return tuple(map(int, re.findall(r"-?\d+", node.get("bounds", ""))))

    def label(node):
        return node.get("content-desc") or node.get("text") or ""

    def locate(pattern, scroll=False):
        for attempt in range(8):
            tree = nodes()
            viewport = next((bounds(node) for node in tree
                             if node.get("class") == "android.widget.ScrollView"), None)
            for node in tree:
                if pattern in ("Email", "Password", "Public name", "Flo address") and node.get("class") != "android.widget.EditText":
                    continue
                if node.get("enabled") != "true" or not re.fullmatch(pattern, label(node)):
                    continue
                left, top, right, bottom = bounds(node)
                if right - left < 12 or bottom - top < 16:
                    continue
                if scroll and viewport and bottom > viewport[3] - 8:
                    continue
                return node
            if scroll and attempt and viewport:
                left, top, right, bottom = viewport
                x = str((left + right) // 2)
                device("shell", "input", "swipe", x, str(bottom - 50),
                       x, str(top + (bottom - top) // 3), "400")
            time.sleep(0.4)
        raise RuntimeError(f"Could not find {pattern!r} on the current screen")

    def tap(pattern, scroll=False):
        left, top, right, bottom = bounds(locate(pattern, scroll))
        device("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))
        time.sleep(0.4)

    def screenshot(name):
        if screenshots:
            screenshots.mkdir(parents=True, exist_ok=True)
            (screenshots / name).write_bytes(device("exec-out", "screencap", "-p"))

    if any(label(node) == "Sign in to Flo" for node in nodes()):
        tap("Email")
        device("shell", "input", "text", "host@example.test")
        tap("Password")
        device("shell", "input", "text", "fixture")
        device("shell", "input", "keyevent", "4")
        tap("Sign in")
    if invitations:
        tap("Meetings")
        tap("Invitations")
        locate("2 unread")
        tap("Open Android planning, .+")
        locate("Before you join")
        locate("Android planning")
        locate("Microphone")
        tap("Back to Meetings")
        locate("1 unread")
        locate("Read")
        locate("Unread")
        tap("Mark all invitations read")
        locate("0 unread")
        tap("Upcoming")
        tap("Invitations")
        locate("0 unread")
        screenshot("invitations-read.png")
        print("PASS: opening the invited room, individual and bulk read state on Android")
        return
    if manage:
        tap("Home")
        locate("QA Host · Android QA")
        tap("Meetings")
        locate("Android QA booking")
        tap("Manage booking", True)
        tap("Reschedule booking")
        tap(r"\d{1,2}:\d{2}.*", True)
        tap("Confirm new time", True)
        locate("Booking rescheduled.")
        tap("Cancel booking")
        tap("Keep booking")
        tap("Cancel booking")
        tap("Confirm cancellation")
        locate("Booking cancelled.")
        tap("Back to Upcoming")
        locate("No upcoming guest bookings.")
        print("PASS: rescheduled, kept and cancelled the fixture booking on Android")
        return
    tap("Meetings")
    tap("Booking page")
    for _ in range(10):
        labels = {label(node) for node in nodes()}
        if labels.intersection({"Create your booking page", "QA booking page"}):
            break
        time.sleep(0.4)
    if "Create your booking page" in labels:
        # Verify the synthetic workspace identity before changing any booking state.
        tap("Home")
        locate("QA Host · Android QA")
        tap("Meetings")
        tap("Booking page")
        tap("Public name")
        device("shell", "input", "text", "QA%sbooking%spage")
        tap("Flo address")
        device("shell", "input", "text", "qa-bookings")
        device("shell", "input", "keyevent", "4")
        tap("Create private page", True)
        tap("Add hours for Monday", True)
        tap("Save weekly hours", True)
        tap("Publish booking page", True)
        tap("Make page private", True)
        tap("Meetings")
        tap("Booking page")
    locate("QA booking page")  # Mutations below are for the fixture only.
    locate("Your booking page is private.")
    tap("Add a one-off time", True)
    tap("Later dates", True)
    tap(r"\d{1,2}:\d{2}.*", True)
    tap("Add time", True)
    locate("Time added.", True)
    screenshot("one-off-added.png")
    tap("Meetings")
    tap("Booking page")
    tap("Remove .+", True)
    tap("Keep time", True)
    tap("Remove .+", True)
    tap("Confirm removal", True)
    locate("Time removed.", True)
    locate("No one-off times scheduled.")
    screenshot("one-off-removed.png")
    print("PASS: private profile, weekly hours, publication and one-off availability on Android")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--adb", default="adb")
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--manage", action="store_true", help="Exercise the synthetic guest appointment")
    parser.add_argument("--invitations", action="store_true", help="Exercise the synthetic team invitations")
    args = parser.parse_args()
    run(args.adb, args.serial, args.screenshots, args.manage, args.invitations)
