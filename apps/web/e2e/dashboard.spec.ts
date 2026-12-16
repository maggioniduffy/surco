import { expect, test } from "@playwright/test";
import type { Field, Observation } from "../lib/api";
import { copy, formatDate } from "../lib/copy";

test("draw a field, backfill and select a clear date", async ({
  page,
  request,
}) => {
  await page.route("**/api/v1/fields", (route) => {
    const url = new URL(route.request().url());
    return /^(localhost|127\.0\.0\.1)$/.test(url.hostname)
      ? route.continue()
      : route.abort();
  });
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.fulfill({
      json: {
        version: 8,
        sources: {
          mock: {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
            attribution:
              "OpenFreeMap © OpenMapTiles © OpenStreetMap contributors",
          },
        },
        layers: [{ id: "empty", type: "line", source: "mock" }],
      },
    }),
  );
  await page.goto("/");
  // The local reference Pivot provides the initial camera position.
  const switcher = page.locator('[aria-haspopup="listbox"]');
  await expect(switcher).toBeEnabled();
  if ((await switcher.innerText()) !== "Pivot") {
    await switcher.click();
    await page.getByRole("option", { name: "Pivot", exact: true }).click();
  }
  await expect(page.locator("time")).toBeVisible();
  await expect(page.locator(".maplibregl-ctrl-attrib-inner")).toContainText(
    "OpenStreetMap",
  );
  const map = page.getByRole("region", { name: copy.map });
  await expect(map.locator("canvas[hidden]")).toHaveCount(1);
  const canvas = map.locator("canvas.maplibregl-canvas");
  await page.getByRole("button", { name: copy.addField }).click();
  await expect(map.getByText(copy.drawHint)).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Missing map canvas");
  const x = box.width / 2;
  const y = box.height / 2;
  const side = Math.min(x, y) / 4;
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    [0, 0],
  ] as const) {
    await canvas.click({
      position: { x: x + dx * side, y: y + dy * side },
      delay: 100,
    });
  }
  const name = `Playwright ${Date.now()}`;
  await map.getByRole("textbox", { name: copy.fieldName }).fill(name);
  const created = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" && r.url().endsWith("/api/v1/fields"),
  );
  await map.getByRole("button", { name: copy.addField }).click();
  const response = await created;
  expect(response.status(), await response.text()).toBe(201);
  const field: Field = await response.json();
  expect(field.name).toBe(name);
  const url = new URL(response.url());
  const endpoint = `${url.href}/${field.id}`;
  console.log("Created", field.id, field.area_ha);
  try {
    await expect
      .poll(
        async () => {
          const status: Field = await (await request.get(endpoint)).json();
          return status.backfill_status;
        },
        { timeout: 180 * 60_000, intervals: [5000, 15000, 30000] },
      )
      .toMatch(/^(done|failed)$/);
    const result: Field = await (await request.get(endpoint)).json();
    expect(result.backfill_status).toBe("done");
    await page.bringToFront();
    const rows: Observation[] = await (
      await request.get(`${endpoint}/observations`)
    ).json();
    const clear = rows.filter((row) => row.usable);
    const latest = clear.at(-1);
    const previous = clear.at(-2);
    if (!latest || !previous)
      throw new Error("Expected two clear observations");
    const date = page.locator("time");
    await expect(date).toHaveText(formatDate(latest.obs_date));
    const metrics = page.locator("dl dd");
    for (const row of [latest, previous]) {
      if (row === previous)
        await page
          .getByRole("group", { name: copy.images })
          .getByRole("button", { pressed: true })
          .press("ArrowLeft");
      await expect(date).toHaveText(formatDate(row.obs_date));
      await expect(metrics.nth(0)).toHaveText(Number(row.ndvi_mean).toFixed(2));
      await expect(metrics.nth(1)).toHaveText(Number(row.ndmi_mean).toFixed(2));
    }
  } finally {
    await expect(await request.delete(endpoint)).toBeOK();
    console.log("Deleted", field.id);
  }
});
