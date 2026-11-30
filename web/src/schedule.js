import { useEffect, useState } from "react";
import { dayHeading, dayKey } from "./format.js";

// Re-renders every `intervalMs` so items move from "upcoming" to "past" as their start time passes.
export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

const startMs = (slot) => new Date(slot.start).getTime();

// Upcoming: soonest first. Past: most recent first.
export function splitByTime(slots, now) {
  const upcoming = [];
  const past = [];
  for (const s of slots) (startMs(s) > now ? upcoming : past).push(s);
  upcoming.sort((a, b) => startMs(a) - startMs(b));
  past.sort((a, b) => startMs(b) - startMs(a));
  return { upcoming, past };
}

// Groups already-sorted slots into [{ key, heading, slots }] by local calendar day, keeping order.
export function groupByDay(slots) {
  const map = new Map();
  for (const slot of slots) {
    const key = dayKey(slot.start);
    if (!map.has(key)) map.set(key, { key, heading: dayHeading(slot.start), slots: [] });
    map.get(key).slots.push(slot);
  }
  return [...map.values()];
}

// Relative label for a day group heading: "Today", "Tomorrow", "Yesterday" or null.
export function relativeDay(iso, now = Date.now()) {
  const d = new Date(iso);
  const today = new Date(now);
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((a - b) / 86400000);
  return { "-1": "Yesterday", 0: "Today", 1: "Tomorrow" }[diff] || null;
}

export const DAYS_PER_PAGE = 7;
export const PAST_PER_PAGE = 10;
