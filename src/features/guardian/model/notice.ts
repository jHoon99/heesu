/** 학부모 안내문 한 통의 재료. 원장 화면(출결·숙제)과 학부모 링크 화면이 같이 써요. */
export type NoticeInput = {
  academyName: string;
  /** 원장이 직접 쓴 첫 줄. 비우면 defaultGreeting(academyName). */
  greeting: string | null;
  /** 수업 날짜 `yyyy-MM-dd` */
  date: string;
  studentName: string;
  word: "pass" | "fail" | null;
  wordAttempt: number | null;
  homeworkGrade: string | null;
  homeworkText: string | null;
  attitudeGrade: string | null;
  attitudeText: string | null;
  homework: {
    word: string | null;
    grammar: string | null;
    reading: string | null;
  };
  parentComment: string | null;
};

const filled = (v: string | null) => {
  const t = (v ?? "").trim();
  return t === "" ? "X" : t;
};

const graded = (grade: string, text: string | null) => {
  const t = (text ?? "").trim();
  return t === "" ? grade : `${grade} : ${t}`;
};

/**
 * 원장이 엑셀로 만들어 보내던 형식 그대로.
 * 단어·과제 수행·수업 태도는 기록이 없으면 줄을 빼고, 숙제의 빈 칸은 "X", 코멘트가 비면 [comment]를 빼요.
 */
/** 첫 줄 기본값: 학원 명칭이 있으면 "안녕하세요, <명칭>입니다." */
export function defaultGreeting(academyName: string): string {
  const academy = academyName.trim();
  return academy === "" ? "안녕하세요." : `안녕하세요, ${academy}입니다.`;
}

export function buildNotice(n: NoticeInput): string {
  const [, m, d] = n.date.split("-").map(Number);
  const greeting = (n.greeting ?? "").trim();
  const lines = [
    greeting === "" ? defaultGreeting(n.academyName) : greeting,
    `${m}/${d} 학습 후 안내입니다.`,
    `< ${n.studentName} 학생 >`,
  ];
  if (n.word === "pass") {
    lines.push(`[단어 테스트] ${n.wordAttempt ?? 1}차 통과`);
  } else if (n.word === "fail") {
    lines.push("[단어 테스트] 미통과");
  }
  if (n.homeworkGrade) {
    lines.push("[과제 수행]", graded(n.homeworkGrade, n.homeworkText));
  }
  if (n.attitudeGrade) {
    lines.push("[수업 태도]", graded(n.attitudeGrade, n.attitudeText));
  }
  lines.push(
    "",
    "[숙제]",
    `Voca ${filled(n.homework.word)}`,
    "Grammar",
    filled(n.homework.grammar),
    "Reading",
    filled(n.homework.reading),
  );
  const comment = (n.parentComment ?? "").trim();
  if (comment !== "") lines.push("", "[comment]", comment);
  return lines.join("\n");
}

/** 반 전체 복사: 학생별 안내문 사이에 빈 줄 두 개. */
export function joinNotices(notices: string[]): string {
  return notices.join("\n\n\n");
}
