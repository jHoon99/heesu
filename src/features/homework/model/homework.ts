import { hasText, type Trio } from "@/features/sessions";

export type HomeworkItem = {
  sessionId: string;
  classId: string;
  className: string;
  date: string;
  /** 단어·문법·독해 숙제 */
  homework: Trio;
  submittedAt: string | null;
};

export type HomeworkSessionRow = {
  id: string;
  class_id: string;
  date: string;
  homework_word: string | null;
  homework_grammar: string | null;
  homework_reading: string | null;
  classes: { name: string } | null;
};

export type HomeworkCheckRow = {
  session_id: string;
  submitted_at: string | null;
};

export const HOMEWORK_SESSION_LIMIT = 40;

/** 최신 날짜 먼저, 같은 날은 반 이름순. */
export function sortHomework(items: HomeworkItem[]): HomeworkItem[] {
  return [...items].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.className.localeCompare(b.className, "ko"),
  );
}

export function buildHomeworkItems(
  sessions: HomeworkSessionRow[],
  checks: HomeworkCheckRow[],
  today: string,
  joinedOn: ReadonlyMap<string, string>,
): HomeworkItem[] {
  const checkBySession = new Map(checks.map((c) => [c.session_id, c]));
  const seen = new Set<string>();
  const items: HomeworkItem[] = [];
  for (const s of sessions) {
    const homework: Trio = {
      word: s.homework_word,
      grammar: s.homework_grammar,
      reading: s.homework_reading,
    };
    if (!hasText(homework) || s.date > today || s.classes === null) continue;
    if (seen.has(s.id)) continue;
    const check = checkBySession.get(s.id);
    // 반에 배정되기 전 수업의 숙제는 기록이 없으면 보이지 않아요.
    const joined = joinedOn.get(s.class_id);
    if (joined !== undefined && s.date < joined && !check) continue;
    seen.add(s.id);
    items.push({
      sessionId: s.id,
      classId: s.class_id,
      className: s.classes.name,
      date: s.date,
      homework,
      submittedAt: check?.submitted_at ?? null,
    });
  }
  return sortHomework(items);
}

/** 반마다 가장 최근 숙제 1개. */
export function pickTodayHomework(items: HomeworkItem[]): HomeworkItem[] {
  const latest = new Map<string, HomeworkItem>();
  for (const i of items) {
    const cur = latest.get(i.classId);
    if (!cur || i.date > cur.date) latest.set(i.classId, i);
  }
  return sortHomework([...latest.values()]);
}

export function canSubmit(item: HomeworkItem): boolean {
  return item.submittedAt === null;
}

const submittedFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** `11/4 15:30`(서울 시각). */
export function formatSubmittedAt(iso: string): string {
  const parts = submittedFormat.formatToParts(new Date(iso));
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return `${Number(p("month"))}/${Number(p("day"))} ${p("hour")}:${p("minute")}`;
}
