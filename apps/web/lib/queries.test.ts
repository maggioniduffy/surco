import { act, cleanup, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { backfillInterval, QueryProvider, useObservations } from "./queries";

it("backs off while pending or running, up to thirty seconds", () => {
  expect(backfillInterval("pending", 1)).toBe(1000);
  expect(backfillInterval("running", 2)).toBe(2000);
  expect(backfillInterval("running", 10)).toBe(30000);
});
it.each(["done", "failed"])("stops when %s", (status) => {
  expect(backfillInterval(status, 3)).toBe(false);
});

it("polls a running field and loads observations while the document stays hidden", async () => {
  vi.useFakeTimers();
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ backfill_status: "running" }))
    .mockResolvedValueOnce(Response.json({ backfill_status: "done" }))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal("fetch", fetch);
  try {
    const { result } = renderHook(() => useObservations("pivot"), {
      wrapper: QueryProvider,
    });
    const advance = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    await advance(999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await advance(100);
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/\/fields\/pivot$/),
      undefined,
    );
    expect(fetch).toHaveBeenNthCalledWith(
      3,
      expect.stringMatching(/\/fields\/pivot\/observations$/),
      undefined,
    );
    expect(result.current.isSuccess).toBe(true);
    await advance(30_000);
    expect(fetch).toHaveBeenCalledTimes(3);
  } finally {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
