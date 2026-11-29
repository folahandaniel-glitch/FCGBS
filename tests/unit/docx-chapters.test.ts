import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { tidyChapters } = await import("@/server/services/books");

describe("chapters in an uploaded Word file", () => {
  it("never throws away a long stretch of text that comes before the first heading", () => {
    const body = "The church is managed by prayer and by plain, honest administration. ".repeat(40);
    expect(tidyChapters(body + "\n\n# Preface\n\nShort.")).toContain("honest administration");
  });
  it("drops a short title page", () => {
    expect(tidyChapters("My Book\n\nBy the Author\n\n# One\n\n# Two\n\n# Three")).toMatch(/^# One/);
  });
});
