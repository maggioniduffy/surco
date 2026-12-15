import { expect, it } from "vitest";
import { backfillInterval } from "./queries";

it("backs off while pending or running, up to thirty seconds", () => {
  expect(backfillInterval("pending", 1)).toBe(1000);
  expect(backfillInterval("running", 2)).toBe(2000);
  expect(backfillInterval("running", 10)).toBe(30000);
});
it.each(["done", "failed"])("stops when %s", (status) => {
  expect(backfillInterval(status, 3)).toBe(false);
});
