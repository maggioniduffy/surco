import { expect, it } from "vitest";
import {
  copy,
  formatDate,
  formatShortDate,
  numberWord,
  statusHeadline,
} from "./copy";

it.each([
  [-1.25, "Drier than usual for this time of year", "1.3"],
  [-1, "Drier than usual for this time of year", "1.0"],
  [-0.75, "Slightly drier than usual", "0.8"],
  [-0.5, "Slightly drier than usual", "0.5"],
] as const)("describes dry conditions at %s", (z, headline, value) => {
  const paragraph = `Canopy moisture is ${value} standard deviations below the same week in the last two seasons.`;
  expect(statusHeadline(z, 2)).toEqual({
    headline,
    color: "dry-text",
    paragraph,
  });
  expect(statusHeadline(z, 2, "north-east").paragraph).toBe(
    `${paragraph} The north-east sector is driest.`,
  );
});
it("describes the usual range above the threshold", () => {
  expect(statusHeadline(-0.49, 4, "west")).toEqual({
    headline: "Within the usual range",
    color: "ink",
    paragraph:
      "Canopy moisture is close to the same week in the last four seasons.",
  });
});
it.each([0, 1])("skips comparison with %i past seasons", (n) => {
  expect(statusHeadline(-2, n, "west")).toEqual({
    headline: "Not enough history to compare yet",
    color: "ink",
    paragraph:
      "Surco compares each week with past seasons. Once this field has two seasons of images, you'll see how this one compares.",
  });
});
it("spells zero through nine", () => {
  expect(Array.from({ length: 11 }, (_, i) => numberWord(i)).join(" ")).toBe(
    "zero one two three four five six seven eight nine 10",
  );
});
it("formats selected and short calendar dates", () => {
  expect(formatDate("2026-12-11")).toBe("Dec 11, 2026");
  expect(formatShortDate("2026-12-11")).toBe("Dec 11");
});

it("rounds field area to whole hectares except below ten", () => {
  expect([129.34670784442815, 51.9, 10, 3.47].map(copy.area)).toEqual([
    "129 ha",
    "52 ha",
    "10 ha",
    "3.5 ha",
  ]);
});

it("provides accessible missing and pending labels", () => {
  expect(copy).toMatchObject({
    missing: "—",
    unavailable: "Not available yet",
    status: {
      empty: "Field status unavailable",
      loading: "Loading field status",
    },
  });
});
