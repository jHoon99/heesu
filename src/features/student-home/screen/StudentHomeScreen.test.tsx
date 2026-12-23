import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMyStudent } from "@/features/auth";
import { useMyProfile } from "@/features/student-shell";
import { StudentHomeScreen } from "./StudentHomeScreen";

vi.mock("@/features/auth", () => ({ useMyStudent: vi.fn() }));
vi.mock("@/features/student-shell", () => ({ useMyProfile: vi.fn() }));
vi.mock("@/features/homework", () => ({
  TodayHomeworkCard: () => <div>숙제 카드</div>,
}));

describe("StudentHomeScreen", () => {
  beforeEach(() => {
    vi.mocked(useMyStudent).mockReturnValue({ data: undefined } as never);
    vi.mocked(useMyProfile).mockReturnValue({
      data: {
        id: "st1",
        name: "김하늘",
        grade: "중1",
        loginId: "haneul",
        classes: [{ id: "c", name: "중등 기초반", schedule: [] }],
      },
    } as never);
  });

  it("shows greeting, schedule and homework, without points or new videos", () => {
    render(<StudentHomeScreen />);
    expect(
      screen.getByRole("heading", { name: "하늘아, 오늘도 한 문장씩!" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "수업 일정" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "내 정보" })).toHaveAttribute(
      "href",
      "/s/me",
    );
    expect(screen.getByText("숙제 카드")).toBeInTheDocument();
    expect(screen.queryByText(/포인트|보상|새 영상|명 중/)).toBeNull();
  });

  it("shows only the header until the student is known", () => {
    vi.mocked(useMyProfile).mockReturnValue({ data: undefined } as never);
    render(<StudentHomeScreen />);
    expect(screen.queryByText("숙제 카드")).toBeNull();
  });
});
