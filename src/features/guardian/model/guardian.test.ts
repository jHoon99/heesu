import { describe, expect, it } from "vitest";
import {
  guardianUrl,
  isGuardianLinkError,
  parseGuardianView,
  readTokenFromHash,
} from "./guardian";

const tok = "A".repeat(10) + "b-_".repeat(11);

describe("readTokenFromHash", () => {
  it("reads a valid token", () => {
    expect(tok).toHaveLength(43);
    expect(readTokenFromHash(`#t=${tok}`)).toBe(tok);
    expect(readTokenFromHash(`#x=1&t=${tok}`)).toBe(tok);
  });
  it.each([
    ["empty", ""],
    ["hash only", "#"],
    ["empty t", "#t="],
    ["42 chars", `#t=${tok.slice(1)}`],
    ["44 chars", `#t=${tok}a`],
    ["trailing space", `#t=${tok}%20`],
    ["bad char", `#t=${tok.slice(1)}*`],
  ])("rejects %s", (_n, hash) => {
    expect(readTokenFromHash(hash)).toBeNull();
  });
});

describe("guardianUrl", () => {
  it("uses the fragment only", () => {
    expect(guardianUrl("https://heesu.pages.dev", tok)).toBe(
      `https://heesu.pages.dev/g#t=${tok}`,
    );
  });
});

const raw = {
  name: "김하늘",
  today: "2026-11-04",
  academy_name: "희수영어",
  notices: [
    {
      date: "2026-11-03",
      class_name: "중1 A",
      word: "pass",
      word_attempt: 1,
      homework_grade: "B",
      homework_text: "어순체화 암기",
      attitude_grade: null,
      attitude_text: null,
      homework_word: "day15-17",
      homework_grammar: null,
      homework_reading: null,
      parent_comment: null,
    },
  ],
  records: [
    {
      date: "2026-11-03",
      class_name: "중1 A",
      attendance: "present",
      homework_grade: "B",
    },
  ],
  tests: [{ date: "2026-11-03", kind: "mock", title: "11월 모의", score: 82 }],
};

describe("parseGuardianView", () => {
  it("maps snake_case to camelCase", () => {
    const v = parseGuardianView(raw);
    expect(v.records[0]).toEqual({
      date: "2026-11-03",
      className: "중1 A",
      attendance: "present",
      homeworkGrade: "B",
    });
    expect(v.tests[0]).toEqual({
      date: "2026-11-03",
      kind: "mock",
      title: "11월 모의",
      score: 82,
    });
    expect(v).not.toHaveProperty("totalPoints");
    expect(v).not.toHaveProperty("clinic");
  });
  it("writes each notice in the text the owner sends", () => {
    const [n] = parseGuardianView(raw).notices;
    expect(n).toMatchObject({ date: "2026-11-03", className: "중1 A" });
    expect(n?.text.split("\n").slice(0, 6)).toEqual([
      "안녕하세요, 희수영어입니다.",
      "11/3 학습 후 안내입니다.",
      "< 김하늘 학생 >",
      "[단어 테스트] 1차 통과",
      "[과제 수행]",
      "B : 어순체화 암기",
    ]);
  });
  it("still renders when the view lacks the notice fields", () => {
    const older: Record<string, unknown> = { ...raw };
    delete older.academy_name;
    delete older.notices;
    const v = parseGuardianView(older);
    expect(v.notices).toEqual([]);
    expect(v.records).toHaveLength(1);
  });

  it("throws on a different shape", () => {
    expect(() =>
      parseGuardianView({
        ...raw,
        records: [{ ...raw.records[0], attendance: "weird" }],
      }),
    ).toThrow();
    expect(() => parseGuardianView(null)).toThrow();
  });
});

describe("isGuardianLinkError", () => {
  it("is true only for P0001", () => {
    expect(isGuardianLinkError({ code: "P0001" })).toBe(true);
    expect(isGuardianLinkError({ code: "42501" })).toBe(false);
    expect(isGuardianLinkError(new TypeError("Failed to fetch"))).toBe(false);
  });
});
