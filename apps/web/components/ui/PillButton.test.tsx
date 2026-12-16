import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { PillButton } from "./PillButton";

test("pills expose their name, skip disabled actions and activate from the keyboard", async () => {
  const user = userEvent.setup();
  const activate = vi.fn();
  render(
    <>
      <PillButton variant="secondary" disabled onClick={activate}>
        Fields
      </PillButton>
      <PillButton variant="primary" onClick={activate}>
        Add field
      </PillButton>
    </>,
  );
  const disabled = screen.getByRole("button", { name: "Fields" });
  expect(disabled.matches(":disabled")).toBe(true);
  expect(disabled.classList.contains("disabled:opacity-disabled")).toBe(true);
  await user.click(disabled);
  expect(activate).not.toHaveBeenCalled();
  await user.tab();
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Add field" }),
  );
  await user.keyboard("{Enter} ");
  expect(activate).toHaveBeenCalledTimes(2);
});
