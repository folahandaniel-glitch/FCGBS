import { createElement } from "react";
import { Baby, BookOpen, Briefcase, Church, Coins, Compass, Cpu, Crown, Eye, Flame, Globe, GraduationCap, HandHeart, HeartHandshake, Home, Hospital, Landmark, Languages, Megaphone, Mic, Scale, School, ScrollText, Shield, Sprout, Swords, Truck, Users, Wheat, type LucideIcon } from "lucide-react";
import { pickIcon } from "@/core/icons";
import { getContent } from "@/server/services/content";

const PICTURES: Record<string, LucideIcon> = { Baby, BookOpen, Briefcase, Church, Coins, Compass, Cpu, Crown, Eye, Flame, Globe, GraduationCap, HandHeart, HeartHandshake, Home, Hospital, Landmark, Languages, Megaphone, Mic, Scale, School, ScrollText, Shield, Sprout, Swords, Truck, Users, Wheat };
const TINTS = ["from-royal-600 to-violet-600", "from-gold-500 to-amber-600", "from-emerald-500 to-teal-600", "from-rose-500 to-fuchsia-600", "from-sky-500 to-royal-600", "from-violet-600 to-navy-800"];

/** An illustrative picture for a title; the rules are edited in the BackEnd. */
export async function SubjectIcon({ title, size = "md" }: { title: string; size?: "md" | "lg" }) {
  const { rules } = await getContent("icons");
  const tint = TINTS[[...title].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <span aria-hidden className={`subject-icon inline-grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-card ${tint} ${size === "lg" ? "size-16" : "size-11"}`}>
      {createElement(PICTURES[pickIcon(title, rules)] ?? BookOpen, { className: size === "lg" ? "size-8" : "size-5" })}
    </span>
  );
}
