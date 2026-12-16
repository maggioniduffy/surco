import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { QueryProvider } from "../../lib/queries";
import { useFieldStore } from "../../lib/store";
import { Actions } from "./Actions";
import { StatusHeadline } from "./StatusHeadline";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useFieldStore.setState(useFieldStore.getInitialState());
});
test("saved alerts follow the latest observation independently of the selected date", async () => {
  // jsdom lacks native dialog methods. Only emulate the open attribute.
  const user = userEvent.setup();

  let settings = { enabled: false, threshold: "drier" };
  const fetch = vi.fn((url: string, options?: RequestInit) => {
    if (url.endsWith("/alerts")) {
      if (options?.method === "PUT")
        settings = JSON.parse(String(options.body));
      return Promise.resolve(
        Response.json({
          ...settings,
          state: { triggered: settings.enabled, category: "drier" },
        }),
      );
    }
    if (url.includes("/status?"))
      return Promise.resolve(
        Response.json({
          headline_key: "usual",
          past_seasons: 4,
          z: 0,
          driest_sector: null,
        }),
      );
    return Promise.resolve(
      Response.json(
        url.endsWith("/observations") ? [] : { backfill_status: "done" },
      ),
    );
  });
  vi.stubGlobal("fetch", fetch);
  useFieldStore.getState().setSelectedDate("2026-10-23");
  render(
    <QueryProvider>
      <StatusHeadline fieldId="north" />
      <Actions fieldId="north" />
    </QueryProvider>,
  );
  await screen.findByText("Within the usual range");
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(/north\/status\?date=2026-10-23$/),
    undefined,
  );
  const trigger = screen.getByRole("button", { name: "Set a dryness alert" });
  const modal = document.querySelector("dialog");
  if (!modal) throw new Error("Missing dialog");
  modal.showModal = () => {
    modal.open = true;
  };
  modal.close = () => {
    modal.open = false;
  };
  await user.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Set a dryness alert" });
  expect(dialog.contains(document.activeElement)).toBe(true);
  expect(
    screen.getByRole("radio", { name: "Off", checked: true }),
  ).toBeTruthy();
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Cancel" }),
  );
  await user.tab();
  expect(document.activeElement).toBe(
    screen.getByRole("radio", { name: "Off" }),
  );
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
  await user.click(trigger);
  await user.click(
    screen.getByRole("radio", { name: "Slightly drier than usual" }),
  );
  await user.click(screen.getByRole("button", { name: "Set alert" }));
  await screen.findByText("Alert set");
  expect(settings).toEqual({ enabled: true, threshold: "slightly_drier" });
  await screen.findByText(
    "Dryness alert: Drier than usual for this time of year",
  );
  await waitFor(() =>
    expect(
      fetch.mock.calls.filter(([url]) => url.includes("/status?")).length,
    ).toBeGreaterThan(1),
  );
  await user.click(trigger);
  await user.click(screen.getByRole("radio", { name: "Off" }));
  await user.click(screen.getByRole("button", { name: "Set alert" }));
  await waitFor(() => expect(screen.queryByText(/^Dryness alert:/)).toBeNull());
  expect(settings).toEqual({ enabled: false, threshold: "slightly_drier" });
});
