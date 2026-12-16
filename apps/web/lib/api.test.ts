import { expect, it, vi } from "vitest";
import { api } from "./api";

it("deletes a field without reading JSON from the empty 204 response", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  try {
    await expect(api.deleteField("field")).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/fields\/field$/),
      { method: "DELETE" },
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
