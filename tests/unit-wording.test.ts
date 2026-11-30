import { expect, it } from "vitest";
import { pickIcon } from "../src/core/icons";
import { ICON_RULES } from "../src/content/icons";

it("chooses pictures by whole words, and the school can change the rules", () => {
  expect(pickIcon("Spiritual Warfare Part 1", ICON_RULES.rules)).toBe("Swords");
  expect(pickIcon("Hebrew Studies", ICON_RULES.rules)).toBe("Languages");
  expect(pickIcon("Spiritual Warfare", [{ icon: "Crown", words: "warfare" }])).toBe("Crown");
  expect(pickIcon("Nothing matches", [{ icon: "Crown", words: "fare" }])).toBe("BookOpen");
});
