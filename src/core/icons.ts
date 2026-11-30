/** The picture name for a title: the first rule with a word that starts a word of the title. */
export function pickIcon(title: string, rules: { icon: string; words: string }[]) {
  const found = rules.find((r) => r.words.split(",").map((w) => w.trim()).filter(Boolean)
    .some((w) => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "iu").test(title)));
  return found?.icon.trim() || "BookOpen";
}
