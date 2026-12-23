import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MonthNav, formatMonth, shiftMonth } from "./MonthNav";

describe("shiftMonth", () => {
  it("해를 넘겨 앞뒤로 옮겨요", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-11", 0)).toBe("2026-11");
  });
});

describe("MonthNav", () => {
  it("달 이름을 보여 주고 화살표로 앞뒤 달을 알려 줘요", async () => {
    const onChange = vi.fn();
    render(<MonthNav value="2026-12" onChange={onChange} />);
    expect(screen.getByText(formatMonth("2026-12"))).toHaveTextContent(
      "2026년 12월",
    );
    await userEvent.click(screen.getByRole("button", { name: "이전 달" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-11");
    await userEvent.click(screen.getByRole("button", { name: "다음 달" }));
    expect(onChange).toHaveBeenLastCalledWith("2027-01");
  });
});
