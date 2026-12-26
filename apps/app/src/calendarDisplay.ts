import type { CalendarAppProps } from "@repo/ui";
import type { ViewWindow } from "../gen/app__calendarView.ts";
import { midnight, type navigation, shownDays } from "./calendar.vibe";
import type { HomeCards } from "./managedReads.vibe";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shortWeekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const shortTime = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const monthYearFmt = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });
const monthLongFmt = new Intl.DateTimeFormat("en-US", { month: "long" });
const monthShortDayFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const weekdayLongFmt = new Intl.DateTimeFormat("en-US", { weekday: "long" });
const longDateFmt = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });

const dateOf = (n: number) => new Date(midnight(n));

export const shortDay = (n: number, today: number) => (n === today ? "Today" : weekdays[(dateOf(n).getDay() + 6) % 7]);

export const shortMonthDay = (n: number) => monthShortDayFmt.format(dateOf(n));

export type HostedAppointment = NonNullable<HomeCards["events"]>[number];

export const appointmentWeekday = (date: Date) => shortWeekday.format(date).toUpperCase();

export function hostedAppointmentDate({ isAllDay, startAt }: HostedAppointment): Date {
  return new Date(isAllDay && startAt.length === 10 ? `${startAt}T12:00:00` : startAt);
}

// spec/app/calendars.md, "Home and the sleep screen show the next saved appointments"
export function nextHostedAppointment(cards: HomeCards | undefined, now: Date): HostedAppointment | undefined {
  return cards?.events?.find(({ isAllDay, endAt }) => Date.parse(isAllDay && endAt.length === 10 ? `${endAt}T00:00:00` : endAt) > now.getTime());
}

export function hostedAppointmentDisplay(event: HostedAppointment) {
  const date = hostedAppointmentDate(event);
  return { date, time: event.isAllDay ? "All day" : shortTime.format(date) };
}

export function formatLongDate(n: number) {
  return longDateFmt.format(new Date(midnight(n)));
}

export function formatRelative(n: number, today: number) {
  const ahead = n - today;
  if (ahead === 0) return "Today";
  if (ahead === 1) return "Tomorrow";
  if (ahead > 1 && ahead < 7) return weekdayLongFmt.format(new Date(midnight(n)));
  return formatLongDate(n);
}

function period(mode: "WeekView" | "MonthView", anchor: number) {
  if (mode === "MonthView") return monthYearFmt.format(dateOf(anchor));
  const days = shownDays(mode, anchor);
  const first = dateOf(days[0]);
  const last = dateOf(days[6]);
  return first.getMonth() === last.getMonth()
    ? `${monthLongFmt.format(first)} ${first.getDate()} – ${last.getDate()}`
    : `${monthShortDayFmt.format(first)} – ${monthShortDayFmt.format(last)}`;
}

export const emptyMonth = { weekdays, days: [] };
export const emptyWeek: CalendarAppProps["week"] = [];

export function calendarGrid(w: ViewWindow, today: number, firstEvent: (from: number, until: number) => { title: string; important?: boolean } | undefined,
  go: (kind: Parameters<typeof navigation>[1], day?: number) => (() => void) | undefined): Pick<CalendarAppProps, "nav" | "week" | "month" | "onSelectDay" | "dayHeading"> {
  const switchMode = go("SwitchMode");
  const isMonth = w.mode === "MonthView";
  const anchorMonth = isMonth ? dateOf(w.anchorDay).getMonth() : -1;
  return {
    nav: {
      period: period(w.mode, w.anchorDay), onPrevious: go("Earlier"), onNext: go("Later"),
      onModeChange: switchMode && ((mode) => { if ((mode === "month") !== isMonth) switchMode(); }),
      previousLabel: isMonth ? "Previous month" : "Previous week", nextLabel: isMonth ? "Next month" : "Next week",
    },
    week: isMonth ? emptyWeek : shownDays("WeekView", w.anchorDay).map((n) => ({
      key: String(n), weekday: shortDay(n, today), day: String(dateOf(n).getDate()), today: n === today, selected: n === w.selectedDay, busy: firstEvent(n, n + 1) !== undefined,
    })),
    month: isMonth ? {
      weekdays,
      days: shownDays("MonthView", w.anchorDay).map((n) => {
        const d = dateOf(n);
        const outside = d.getMonth() !== anchorMonth;
        const first = outside ? undefined : firstEvent(n, n + 1);
        return {
          key: String(n), day: String(d.getDate()), outside, today: n === today, selected: n === w.selectedDay,
          event: first?.title.replace(/’s appointment$| appointment$/, ""), important: first?.important,
        };
      }),
    } : emptyMonth,
    onSelectDay: go("SelectDay", w.selectedDay) && ((key) => go("SelectDay", Number(key))?.()),
    dayHeading: formatRelative(w.selectedDay, today),
  };
}
