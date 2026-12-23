export type PeriodPreset =
  | "today"
  | "this_week"
  | "this_month"
  | "previous_month";

export interface DateRange {
  start: string;
  end: string;
}

function formatLocalDate(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function getPeriodRange(
  preset: PeriodPreset,
  today = new Date(),
): DateRange {
  const end = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  if (preset === "today") {
    const date = formatLocalDate(end);
    return { start: date, end: date };
  }

  if (preset === "this_week") {
    const start = new Date(end);
    const dayOfWeek = start.getDay();
    start.setDate(start.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    return { start: formatLocalDate(start), end: formatLocalDate(end) };
  }

  if (preset === "previous_month") {
    const start = new Date(end.getFullYear(), end.getMonth() - 1, 1);
    const monthEnd = new Date(end.getFullYear(), end.getMonth(), 0);
    return {
      start: formatLocalDate(start),
      end: formatLocalDate(monthEnd),
    };
  }

  const start = new Date(end.getFullYear(), end.getMonth(), 1);
  return { start: formatLocalDate(start), end: formatLocalDate(end) };
}

export function getCurrentMonthRange(today = new Date()): DateRange {
  return getPeriodRange("this_month", today);
}

export function getCurrentWeekRange(today = new Date()): DateRange {
  return getPeriodRange("this_week", today);
}

export function getTodayLocalDate(today = new Date()): string {
  return formatLocalDate(today);
}

export function getMonthLabel(date = new Date()): string {
  const label = date.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}
