import { describe, expect, it } from "vitest";
import { checkMessage } from "@/core/messages-policy";
import { SETTING_DEFAULTS } from "@/server/settings";

const opts = { blockedWords: SETTING_DEFAULTS.messages.blockedWords, allowedWords: "", allowedDomains: [] as string[] };
const blocked = (t: string) => { const r = checkMessage(t, opts); return r.ok ? null : `${r.category}:${r.match}`; };

describe("Bible study language passes the content rules", () => {
  for (const t of [
    "For God so loved the world that He gave His only begotten Son (John 3:16).",
    "God loves you, and Christ died for you.",
    "Adam and Eve were both naked and were not ashamed (Genesis 2:25).",
    "Flee sexual immorality (1 Corinthians 6:18).",
    "Let us love one another, for love is of God (1 John 4:7).",
    "Thou shalt not kill; thou shalt not commit adultery.",
    "Read Song of Solomon 1:2 for Thursday's class on Hebrew poetry.",
    "The blood of Jesus cleanses us from all sin.",
    "Pastor, I will be late for the 6:30 prayer meeting.",
    "Beloved, pray for me; my exam is tomorrow.",
    "David killed Goliath with a stone.",
    "The harlot Rahab hid the spies (Joshua 2).",
  ]) it(t, () => expect(blocked(t)).toBeNull());
});
