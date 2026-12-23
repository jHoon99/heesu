import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMyVideos } from "../state/useMyVideos";
import { StudentVideoListScreen } from "./StudentVideoListScreen";

let search = new URLSearchParams();
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => search,
}));
vi.mock("@/features/auth", () => ({
  useMyStudent: () => ({ data: { id: "st1" } }),
}));
vi.mock("../state/useMyVideos");
const videos = vi.mocked(useMyVideos);

const v = (over: Record<string, unknown>) => ({
  id: "v1",
  classId: "c1",
  className: "A반",
  title: "1단원",
  storagePath: "c1/x.mp4",
  durationSeconds: 600,
  publishedAt: "2020-11-04T00:00:00+09:00",
  school: null,
  watchedSeconds: 0,
  positionSeconds: 0,
  ...over,
});

function setData(data: unknown) {
  videos.mockReturnValue({
    data,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof useMyVideos>);
}

describe("StudentVideoListScreen", () => {
  beforeEach(() => {
    videos.mockReset();
    replace.mockReset();
    search = new URLSearchParams();
  });

  it("links rows to the player and shows progress", () => {
    setData([
      v({ id: "v1", watchedSeconds: 600 }),
      v({ id: "v2", title: "2단원", watchedSeconds: 300 }),
    ]);
    render(<StudentVideoListScreen />);
    expect(screen.getByRole("link", { name: /1단원/ })).toHaveAttribute(
      "href",
      "/s/videos/watch?id=v1",
    );
    expect(screen.getByText("다 봤어요")).toBeInTheDocument();
    expect(screen.getByText("50% 봤어요")).toBeInTheDocument();
  });

  it("has two tabs, 본수업 first, and switches through the address", async () => {
    setData([]);
    render(<StudentVideoListScreen />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "본수업",
      "내신",
    ]);
    expect(screen.getByRole("tab", { name: "본수업" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("영상 없음")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "내신" }));
    expect(replace).toHaveBeenCalledWith("/s/videos?tab=school", {
      scroll: false,
    });
  });

  it("shows class videos in 본수업 and school-tagged ones in 내신", () => {
    setData([
      v({ id: "v1", title: "1단원" }),
      v({ id: "v2", title: "양현고 기출", school: "양현고" }),
    ]);
    const { unmount } = render(<StudentVideoListScreen />);
    expect(screen.getByRole("link", { name: /1단원/ })).toBeInTheDocument();
    expect(screen.queryByText(/양현고 기출/)).toBeNull();
    unmount();
    search = new URLSearchParams("tab=school");
    render(<StudentVideoListScreen />);
    expect(
      screen.getByRole("link", { name: /양현고 기출/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /1단원/ })).toBeNull();
  });
});
