export type ParsedClass = {
  courseCode: string;
  title: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  location: string | null;
};

export type TimetableParseResult = {
  classes: ParsedClass[];
  errors: string[];
};

const DAY_NAMES: Record<string, number> = {
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  weds: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
  sun: 7,
  sunday: 7,
};

export const DAY_LABELS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function parseDay(value: string): number | null {
  const key = value.trim().toLowerCase();
  if (key in DAY_NAMES) return DAY_NAMES[key];
  const numeric = Number(key);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 7) return numeric;
  return null;
}

/** Accepts "09:00", "9:00", "9.00", "0900", "9:00 AM". */
export function parseTimeToMinutes(value: string): number | null {
  const raw = value.trim().toLowerCase();
  if (!raw) return null;
  const meridiem = raw.endsWith("am") ? "am" : raw.endsWith("pm") ? "pm" : null;
  const digits = raw.replace(/[ap]m$/, "").trim().replace(/[.]/g, ":");
  let hours: number;
  let minutes: number;
  if (digits.includes(":")) {
    const [h, m] = digits.split(":");
    hours = Number(h);
    minutes = Number(m);
  } else if (/^\d{3,4}$/.test(digits)) {
    hours = Number(digits.slice(0, digits.length - 2));
    minutes = Number(digits.slice(-2));
  } else {
    return null;
  }
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (meridiem === "pm" && hours < 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatMinutes(minute: number): string {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

/**
 * Parses a timetable CSV with header columns:
 * course_code, title, day, start, end, location (location optional).
 */
export function parseTimetableCsv(csv: string): TimetableParseResult {
  const lines = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return { classes: [], errors: ["The file is empty."] };

  const header = splitCsvLine(lines[0]).map((cell) => cell.toLowerCase().replace(/\s+/g, "_"));
  const columnOf = (...names: string[]) => {
    for (const name of names) {
      const index = header.indexOf(name);
      if (index !== -1) return index;
    }
    return -1;
  };
  const codeCol = columnOf("course_code", "course", "code");
  const titleCol = columnOf("title", "name", "subject");
  const dayCol = columnOf("day", "day_of_week", "weekday");
  const startCol = columnOf("start", "start_time", "from");
  const endCol = columnOf("end", "end_time", "to");
  const locationCol = columnOf("location", "room", "venue");

  if (codeCol === -1 || dayCol === -1 || startCol === -1 || endCol === -1) {
    return {
      classes: [],
      errors: ["CSV header must contain course_code, day, start and end columns."],
    };
  }

  const classes: ParsedClass[] = [];
  const errors: string[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const courseCode = cells[codeCol] ?? "";
    const dayOfWeek = parseDay(cells[dayCol] ?? "");
    const startMinute = parseTimeToMinutes(cells[startCol] ?? "");
    const endMinute = parseTimeToMinutes(cells[endCol] ?? "");
    if (!courseCode || dayOfWeek === null || startMinute === null || endMinute === null) {
      errors.push(`Row ${i + 1}: could not read course code, day, start or end time.`);
      continue;
    }
    if (endMinute <= startMinute) {
      errors.push(`Row ${i + 1}: end time must be after start time.`);
      continue;
    }
    classes.push({
      courseCode: courseCode.toUpperCase(),
      title: (titleCol === -1 ? "" : cells[titleCol]) || courseCode.toUpperCase(),
      dayOfWeek,
      startMinute,
      endMinute,
      location: (locationCol === -1 ? "" : cells[locationCol]) || null,
    });
  }
  return { classes, errors };
}

export type ClassLike = {
  courseCode: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
};

export type Break = {
  /** Course that ends as the break starts, i.e. what frees the student up. */
  afterCourse: string;
  /** Course that starts when the break ends, null when it is the last class of the day. */
  beforeCourse: string | null;
  startMinute: number;
  endMinute: number;
};

const OPEN_UNTIL_MINUTE = 18 * 60;
/** A gap shorter than this is not usable for a canteen pickup. */
export const MIN_BREAK_MINUTES = 10;
/** Gaps longer than this are treated as "free afternoon" rather than a break. */
const MAX_BREAK_MINUTES = 240;

/** Finds usable gaps between consecutive classes on a given day. */
export function findBreaks(classes: ClassLike[], dayOfWeek: number): Break[] {
  const day = classes
    .filter((c) => c.dayOfWeek === dayOfWeek)
    .sort((a, b) => a.startMinute - b.startMinute);
  if (day.length === 0) return [];

  const breaks: Break[] = [];
  for (let i = 0; i < day.length; i++) {
    const current = day[i];
    const next = day[i + 1];
    const start = current.endMinute;
    const end = next ? next.startMinute : Math.max(current.endMinute, OPEN_UNTIL_MINUTE);
    const length = end - start;
    if (length < MIN_BREAK_MINUTES) continue;
    breaks.push({
      afterCourse: current.courseCode,
      beforeCourse: next ? next.courseCode : null,
      startMinute: start,
      endMinute: next ? end : Math.min(end, start + MAX_BREAK_MINUTES),
    });
  }
  return breaks;
}

export type PickupSlot = {
  label: string;
  afterCourse: string;
  beforeCourse: string | null;
  /** Minutes since midnight for the earliest sensible pickup in this break. */
  pickupMinute: number;
  breakStartMinute: number;
  breakEndMinute: number;
  minutesUntilBreak: number;
};

/**
 * Turns today's breaks into orderable pickup slots. A slot is only offered when the
 * kitchen can plausibly have the food ready before the break ends.
 */
export function buildPickupSlots(
  classes: ClassLike[],
  now: Date,
  minPrepMinutes: number,
): PickupSlot[] {
  const dayOfWeek = ((now.getDay() + 6) % 7) + 1;
  const nowMinute = now.getHours() * 60 + now.getMinutes();
  return findBreaks(classes, dayOfWeek)
    .filter((gap) => gap.endMinute > nowMinute)
    .map((gap) => {
      const earliestReady = Math.max(nowMinute + minPrepMinutes, gap.startMinute);
      return {
        label:
          gap.beforeCourse === null
            ? `After ${gap.afterCourse} (${formatMinutes(gap.startMinute)} onwards)`
            : `${gap.afterCourse} \u2192 ${gap.beforeCourse} break (${formatMinutes(gap.startMinute)}\u2013${formatMinutes(gap.endMinute)})`,
        afterCourse: gap.afterCourse,
        beforeCourse: gap.beforeCourse,
        pickupMinute: earliestReady,
        breakStartMinute: gap.startMinute,
        breakEndMinute: gap.endMinute,
        minutesUntilBreak: gap.startMinute - nowMinute,
      };
    })
    .filter((slot) => slot.pickupMinute <= slot.breakEndMinute);
}

export function minuteToDate(minute: number, reference: Date): Date {
  const date = new Date(reference);
  date.setHours(0, 0, 0, 0);
  date.setMinutes(minute);
  return date;
}
