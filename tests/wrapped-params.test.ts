// C1 (crew): /wrapped?crew=CODE trebuie să ducă înapoi la crew după story.
import { describe, expect, it } from "vitest";
import { crewFromSearch } from "@/lib/wrappedParams";

describe("crewFromSearch", () => {
  it("reads and normalizes a valid crew code", () => {
    expect(crewFromSearch("?crew=ab3d5f")).toBe("AB3D5F");
    expect(crewFromSearch("?ref=x&crew=AB3D5F&qa")).toBe("AB3D5F");
  });
  it("ignores missing or invalid codes (no open redirect to /crew/<anything>)", () => {
    expect(crewFromSearch("")).toBeNull();
    expect(crewFromSearch("?crew=")).toBeNull();
    expect(crewFromSearch("?crew=../../x")).toBeNull();
    expect(crewFromSearch("?crew=%2F%2Fevil.com")).toBeNull();
  });
});
