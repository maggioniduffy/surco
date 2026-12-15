import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test } from "vitest";
import { SegmentedControl } from "./SegmentedControl";

function Example() {
  const [value, setValue] = useState("Vegetation");
  return (
    <SegmentedControl
      label="Season metric"
      options={["Vegetation", "Moisture"]}
      value={value}
      onChange={setValue}
    />
  );
}

test("a single pressed button follows keyboard focus across the group", async () => {
  const user = userEvent.setup();
  render(<Example />);
  const group = within(screen.getByRole("group", { name: "Season metric" }));
  function check(name: string) {
    const selected = group.getByRole("button", { pressed: true });
    expect(selected.textContent).toBe(name);
    expect(selected.tabIndex).toBe(0);
    expect(document.activeElement).toBe(selected);
    expect(group.getByRole("button", { pressed: false }).tabIndex).toBe(-1);
  }
  await user.tab();
  check("Vegetation");
  await user.keyboard("{ArrowRight}");
  check("Moisture");
  await user.keyboard("{ArrowRight}");
  check("Vegetation");
  await user.keyboard("{ArrowLeft}");
  check("Moisture");
  await user.keyboard("{Home}");
  check("Vegetation");
  await user.keyboard("{End}");
  check("Moisture");
  await user.click(group.getByRole("button", { name: "Vegetation" }));
  check("Vegetation");
});
