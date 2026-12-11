import { describe, expect, it } from "vitest";
import { adminFilterOptions, LAMP_SORTS, mineFilterOptions, pickOf } from "./lampFilters";

describe("lamp list filters", () => {
  it("maps the filter of my lamps to the visibility parameter", () => {
    expect(mineFilterOptions("all")).toEqual({});
    expect(mineFilterOptions("public")).toEqual({ visibility: "public" });
    expect(mineFilterOptions("private")).toEqual({ visibility: "private" });
  });

  it("maps the admin filter to visibility or hidden", () => {
    expect(adminFilterOptions("all")).toEqual({});
    expect(adminFilterOptions("private")).toEqual({ visibility: "private" });
    expect(adminFilterOptions("hidden")).toEqual({ hidden: true });
  });

  it("reads choices back into their type", () => {
    expect(pickOf(LAMP_SORTS, "top")).toBe("top");
    expect(pickOf(LAMP_SORTS, "x")).toBe("new");
  });
});
