import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { copy } from "../../lib/copy";
import { useFieldStore } from "../../lib/store";
import { FieldSwitcherView } from "./FieldSwitcher";
import { Header } from "./Header";

vi.mock("../../lib/queries", () => ({
  useFields: () => ({ data: [{ id: "a", name: "North" }] }),
}));
afterEach(() => {
  cleanup();
  useFieldStore.setState(useFieldStore.getInitialState());
});
const props = {
  fields: [
    { id: "a", name: "North" },
    { id: "b", name: "West" },
    { id: "c", name: "South" },
  ],
  selectedId: "a",
  onSelect: vi.fn(),
  onRetry: vi.fn(),
};
test("Add field starts drawing and locks the switcher", async () => {
  const user = userEvent.setup();
  useFieldStore.getState().setSelectedFieldId("a");
  render(<Header />);
  screen.getByText(copy.brand);
  await user.click(screen.getByRole("button", { name: copy.addField }));
  expect(useFieldStore.getState().drawMode).toBe("drawing");
  expect(
    screen.getByRole("button", { name: "North" }).matches(":disabled"),
  ).toBe(true);
});
test("listbox navigates without committing and restores focus on Escape", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  render(<FieldSwitcherView {...props} onSelect={onSelect} />);
  const trigger = screen.getByRole("button");
  expect(trigger.getAttribute("aria-haspopup")).toBe("listbox");
  await user.tab();
  await user.keyboard("{ArrowDown}{End}{ArrowUp}");
  const list = screen.getByRole("listbox");
  expect(list.getAttribute("aria-activedescendant")).toBe(
    screen.getByText("West").id,
  );
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(trigger);
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(onSelect).not.toHaveBeenCalled();
});
test.each(["{Enter}", " "])(
  "Home and Down then %s select and close",
  async (key) => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<FieldSwitcherView {...props} onSelect={onSelect} />);
    await user.click(screen.getByRole("button"));
    await user.keyboard(`{End}{Home}{ArrowDown}${key}`);
    expect(onSelect).toHaveBeenCalledWith("b");
    expect(screen.getByRole("button").getAttribute("aria-expanded")).toBe(
      "false",
    );
  },
);
test("loading is disabled, empty is hidden and errors offer retry", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<FieldSwitcherView {...props} loading />);
  expect(screen.getByRole("button").matches(":disabled")).toBe(true);
  rerender(<FieldSwitcherView {...props} fields={[]} />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<FieldSwitcherView {...props} error />);
  screen.getByText(copy.fieldsError);
  await user.click(screen.getByRole("button", { name: copy.tryAgain }));
  expect(props.onRetry).toHaveBeenCalledOnce();
});
