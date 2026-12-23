import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MyRecordsScreen } from "./MyRecordsScreen";

vi.mock("@/features/auth", () => ({
  useMyStudent: () => ({ data: { id: "st1" } }),
}));
vi.mock("@/features/test-records", () => ({
  MyTestList: ({ studentId }: { studentId: string }) => (
    <p>{`테스트 목록 ${studentId}`}</p>
  ),
}));

describe("MyRecordsScreen", () => {
  it("shows only the test records, with no tabs", () => {
    render(<MyRecordsScreen />);
    expect(screen.getByText("테스트 목록 st1")).toBeInTheDocument();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText("클리닉")).toBeNull();
  });
});
