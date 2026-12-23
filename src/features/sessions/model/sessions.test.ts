import { describe, expect, it } from "vitest";
import { CONTROL_CHAR_MESSAGE } from "@/core/text";
import {
  dayLabelOf,
  formatShortDate,
  hasText,
  isoDayOf,
  monthRange,
  nextScheduleDate,
  parseMonth,
  parseSessionRow,
  sessionFormSchema,
  toLocalDateKey,
} from "./sessions";

const slot = (day: number, start = "17:00", end = "19:00") => ({
  day,
  start,
  end,
});

describe("nextScheduleDate", () => {
  it("finds the next scheduled weekday after the date", () => {
    expect(nextScheduleDate([slot(1), slot(3)], "2026-11-02")).toBe(
      "2026-11-04",
    );
  });
  it("skips the same day and goes to the next scheduled day", () => {
    expect(nextScheduleDate([slot(1), slot(3)], "2026-11-04")).toBe(
      "2026-11-09",
    );
  });
  it("uses a week later for a single weekday", () => {
    expect(nextScheduleDate([slot(1)], "2026-11-02")).toBe("2026-11-09");
  });
  it("handles a date that is not a scheduled day", () => {
    expect(nextScheduleDate([slot(1)], "2026-11-08")).toBe("2026-11-09");
  });
  it("returns null for an empty schedule", () => {
    expect(nextScheduleDate([], "2026-11-02")).toBeNull();
  });
  it("ignores duplicate slots on the same weekday", () => {
    expect(
      nextScheduleDate(
        [slot(1, "17:00", "18:00"), slot(1, "19:00", "20:00")],
        "2026-11-02",
      ),
    ).toBe("2026-11-09");
  });
  it("crosses the year boundary", () => {
    expect(nextScheduleDate([slot(7)], "2026-12-27")).toBe("2027-01-03");
  });
});

describe("date helpers", () => {
  it("reads the ISO weekday", () => {
    expect(isoDayOf("2026-11-08")).toBe(7);
    expect(isoDayOf("2026-11-02")).toBe(1);
  });
  it("formats short dates and labels", () => {
    expect(formatShortDate("2026-11-04")).toBe("11/4");
    expect(dayLabelOf("2026-11-04")).toBe("수");
  });
  it("uses the Seoul date around midnight KST", () => {
    expect(toLocalDateKey(new Date("2026-11-03T14:59:00Z"))).toBe("2026-11-03");
    expect(toLocalDateKey(new Date("2026-11-03T15:00:00Z"))).toBe("2026-11-04");
    expect(toLocalDateKey(new Date("2026-12-31T16:30:00Z"))).toBe("2027-01-01");
  });
});

const blank = { word: "", grammar: "", reading: "" };
const none = { word: null, grammar: null, reading: null };
const base = {
  date: "2026-11-02",
  book: blank,
  content: blank,
  homework: blank,
  parentComment: "",
};

describe("sessionFormSchema", () => {
  it("turns empty values into null", () => {
    expect(
      sessionFormSchema.parse({
        ...base,
        content: { ...blank, grammar: "  " },
      }),
    ).toEqual({
      date: "2026-11-02",
      book: none,
      content: none,
      homework: none,
      parentComment: null,
    });
  });
  it("requires a date", () => {
    const r = sessionFormSchema.safeParse({ ...base, date: "" });
    expect(r.error?.issues[0]?.message).toBe("수업 날짜를 골라 주세요.");
  });
  it("allows newlines in text", () => {
    expect(
      sessionFormSchema.parse({
        ...base,
        homework: { ...blank, grammar: "줄1\n줄2" },
      }).homework.grammar,
    ).toBe("줄1\n줄2");
  });
  it("rejects control characters", () => {
    const r = sessionFormSchema.safeParse({
      ...base,
      book: { ...blank, word: "a\u0007" },
    });
    expect(r.error?.issues.map((i) => i.message)).toEqual([
      CONTROL_CHAR_MESSAGE,
    ]);
  });
  it("limits lengths", () => {
    expect(
      sessionFormSchema.safeParse({
        ...base,
        homework: { ...blank, reading: "a".repeat(2001) },
      }).error?.issues[0],
    ).toMatchObject({
      path: ["homework", "reading"],
      message: "한 칸은 2000자까지 쓸 수 있어요.",
    });
    expect(
      sessionFormSchema.safeParse({ ...base, parentComment: "a".repeat(1001) })
        .error?.issues[0]?.message,
    ).toBe("학부모 코멘트는 1000자까지 쓸 수 있어요.");
  });
});

describe("month helpers", () => {
  it("falls back to this month for a missing or broken value", () => {
    expect(parseMonth("2026-11", "2026-12-23")).toBe("2026-11");
    expect(parseMonth(null, "2026-12-23")).toBe("2026-12");
    expect(parseMonth("2026-13", "2026-12-23")).toBe("2026-12");
  });
  it("gives the first day and the next month's first day", () => {
    expect(monthRange("2026-11")).toEqual({
      from: "2026-11-01",
      to: "2026-12-01",
    });
    expect(monthRange("2026-12")).toEqual({
      from: "2026-12-01",
      to: "2027-01-01",
    });
  });
});

describe("parseSessionRow", () => {
  it("groups the nine columns into book, content and homework", () => {
    expect(
      parseSessionRow({
        id: "s1",
        class_id: "c1",
        date: "2026-12-03",
        book_word: "단어장",
        content_grammar: "시제",
        homework_reading: "지문 3",
        parent_comment: "코멘트",
      }),
    ).toEqual({
      id: "s1",
      classId: "c1",
      date: "2026-12-03",
      book: { word: "단어장", grammar: null, reading: null },
      content: { word: null, grammar: "시제", reading: null },
      homework: { word: null, grammar: null, reading: "지문 3" },
      parentComment: "코멘트",
    });
    expect(hasText({ word: " ", grammar: null, reading: null })).toBe(false);
    expect(hasText({ word: null, grammar: null, reading: "x" })).toBe(true);
  });
});
