import {
  BookOpen,
  CirclePlay,
  ClipboardCheck,
  FolderOpen,
  MessageCircleQuestionMark,
} from "lucide-react";
import type { StudentTabItem } from "@/design-system";

/** 학생 하단 탭 5개. 숙제 전체 보기·내 정보는 나의 수업 안에서 열어요. */
export type StudentTab =
  "mine" | "videos" | "materials" | "records" | "questions";

export const STUDENT_TABS: (StudentTabItem & { value: StudentTab })[] = [
  { value: "mine", label: "나의 수업", href: "/s", icon: BookOpen },
  { value: "videos", label: "강의실", href: "/s/videos", icon: CirclePlay },
  {
    value: "materials",
    label: "자료실",
    href: "/s/materials",
    icon: FolderOpen,
  },
  { value: "records", label: "기록", href: "/s/records", icon: ClipboardCheck },
  {
    value: "questions",
    label: "질문",
    href: "/s/questions",
    icon: MessageCircleQuestionMark,
  },
];

const PREFIXES: [string, StudentTab][] = [
  ["/s/videos", "videos"],
  ["/s/materials", "materials"],
  ["/s/records", "records"],
  ["/s/questions", "questions"],
];

/** /s, /s/homework, /s/me와 모르는 주소는 "나의 수업". */
export function activeTabFor(pathname: string): StudentTab {
  const path = pathname.replace(/\/+$/, "");
  for (const [prefix, tab] of PREFIXES) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return tab;
  }
  return "mine";
}
