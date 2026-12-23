import { describe, expect, it } from "vitest";
import { buildNotice, joinNotices, type NoticeInput } from "./notice";

const base: NoticeInput = {
  academyName: "희수영어",
  greeting: null,
  date: "2026-12-03",
  studentName: "김하늘",
  word: "pass",
  wordAttempt: 1,
  homeworkGrade: "B",
  homeworkText: "어순체화 암기",
  attitudeGrade: "A",
  attitudeText: "집중/학습태도 좋았습니다.",
  homework: {
    word: "day15-17",
    grammar:
      "1. 필기 개념 암기 (금요일 test)\n2. ~p.38까지 풀고 채점 후 고쳐오기",
    reading: null,
  },
  parentComment: "어머님 안녕하세요 :)",
};

describe("buildNotice", () => {
  it("원장이 보내던 형식 그대로 만들어요", () => {
    expect(buildNotice(base)).toBe(
      [
        "안녕하세요, 희수영어입니다.",
        "12/3 학습 후 안내입니다.",
        "< 김하늘 학생 >",
        "[단어 테스트] 1차 통과",
        "[과제 수행]",
        "B : 어순체화 암기",
        "[수업 태도]",
        "A : 집중/학습태도 좋았습니다.",
        "",
        "[숙제]",
        "Voca day15-17",
        "Grammar",
        "1. 필기 개념 암기 (금요일 test)",
        "2. ~p.38까지 풀고 채점 후 고쳐오기",
        "Reading",
        "X",
        "",
        "[comment]",
        "어머님 안녕하세요 :)",
      ].join("\n"),
    );
  });

  it("기록이 없는 줄과 빈 코멘트는 빼고, 숙제 빈 칸은 X로 적어요", () => {
    expect(
      buildNotice({
        ...base,
        word: null,
        wordAttempt: null,
        homeworkGrade: null,
        homeworkText: null,
        attitudeGrade: null,
        attitudeText: null,
        homework: { word: " ", grammar: null, reading: null },
        parentComment: "  ",
      }),
    ).toBe(
      [
        "안녕하세요, 희수영어입니다.",
        "12/3 학습 후 안내입니다.",
        "< 김하늘 학생 >",
        "",
        "[숙제]",
        "Voca X",
        "Grammar",
        "X",
        "Reading",
        "X",
      ].join("\n"),
    );
  });

  it("미통과는 차수 없이, 설명 없는 등급은 등급만 적어요", () => {
    const text = buildNotice({
      ...base,
      word: "fail",
      wordAttempt: null,
      homeworkText: null,
    });
    expect(text).toContain("[단어 테스트] 미통과\n[과제 수행]\nB\n[수업 태도]");
  });

  it("2차 통과처럼 차수를 읽어요", () => {
    expect(buildNotice({ ...base, wordAttempt: 2 })).toContain(
      "[단어 테스트] 2차 통과",
    );
  });
});

describe("joinNotices", () => {
  it("안내문 사이에 빈 줄 두 개를 둬요", () => {
    expect(joinNotices(["a", "b"])).toBe("a\n\n\nb");
  });

  it("uses the owner's own first line when there is one", () => {
    expect(
      buildNotice({
        ...base,
        greeting: " 안녕하세요, 희수영어 원장입니다. ",
      }).split("\n")[0],
    ).toBe("안녕하세요, 희수영어 원장입니다.");
  });

  it("greets without a name when the academy name is empty", () => {
    expect(buildNotice({ ...base, academyName: " " }).split("\n")[0]).toBe(
      "안녕하세요.",
    );
  });
});
