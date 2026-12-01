const halfHour = 30 * 60 * 1000;
const bookingWindow = 60 * 24 * 60 * 60 * 1000;

export function canAddTime(start: number, now: number, existing: string[]) {
  return (
    start >= now + halfHour &&
    start <= now + bookingWindow &&
    existing.every((value) => Math.abs(start - Date.parse(value)) >= halfHour)
  );
}

export function dayAtOffset(from: Date, offset: number) {
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset);
}

// Step by elapsed time between local midnights so both instances of a repeated
// hour are selectable and nonexistent spring-forward times never appear.
export function timesForDay(day: Date, now: number, existing: string[]) {
  const end = +dayAtOffset(day, 1);
  const times: number[] = [];
  for (let time = +dayAtOffset(day, 0); time < end; time += halfHour) {
    if (canAddTime(time, now, existing)) times.push(time);
  }
  return times;
}

export function timeLabel(time: number) {
  return new Date(time).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}
