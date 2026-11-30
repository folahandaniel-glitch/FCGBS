import { createElement } from "react";
import { Baby, BookOpen, Briefcase, Church, Coins, Compass, Cpu, Crown, Eye, Flame, Globe, GraduationCap, HandHeart, HeartHandshake, Home, Hospital, Landmark, Languages, Megaphone, Mic, Scale, School, ScrollText, Shield, Sprout, Swords, Truck, Users, Wheat, type LucideIcon } from "lucide-react";

/** The first rule that matches the title chooses the picture, so books, courses and studies illustrate themselves. */
const RULES: [RegExp, LucideIcon][] = [
  [/warfare|battle|war |deliverance|armour|armor/i, Swords],
  [/hospital|clinic|health|heal|counsel/i, Hospital],
  [/vehicle|transport/i, Truck],
  [/farm|agri|food|harvest/i, Wheat],
  [/secretariat|administration|management|leadership|governance/i, Landmark],
  [/school|education|teach|pedagog|curriculum/i, School],
  [/child|youth|generation/i, Baby],
  [/home|family|marriage|altar/i, Home],
  [/throne|crown|king(?!dom enterprise)|dominion/i, Crown],
  [/prophe|vision|discern|watch/i, Eye],
  [/pray|intercess|worship|fasting/i, HandHeart],
  [/holy spirit|revival|fire|pentecost|spirit/i, Flame],
  [/evangel|gospel|preach|outreach|homiletic/i, Megaphone],
  [/mission|global|africa|nations|rural|urban/i, Globe],
  [/pastor|shepherd|care|mercy|partner/i, HeartHandshake],
  [/church|ecclesi|fivefold|apostol/i, Church],
  [/money|financ|wealth|enterprise|business|stewardship|account|giving/i, Coins],
  [/technology|digital|computer|media|web|cyber|artificial/i, Cpu],
  [/communicat|music|speak/i, Mic],
  [/greek|hebrew|language/i, Languages],
  [/ethic|law|justice|integrity|doctrine|faith statement/i, Scale],
  [/history|timeline|testament|torah|scripture|exodus|days/i, ScrollText],
  [/theolog|god|christ|jesus|salvation/i, Compass],
  [/disciple|fellowship|community|team|people/i, Users],
  [/formation|growth|kingdom|pathway/i, Sprout],
  [/research|study|diploma|certificate|programme/i, GraduationCap],
  [/work|skill|practicum/i, Briefcase],
  [/protect|safe|guard/i, Shield],
  [/bible|book|word/i, BookOpen],
];
const TINTS = ["from-royal-600 to-violet-600", "from-gold-500 to-amber-600", "from-emerald-500 to-teal-600", "from-rose-500 to-fuchsia-600", "from-sky-500 to-royal-600", "from-violet-600 to-navy-800"];

export function subjectIcon(title: string): LucideIcon {
  return RULES.find(([re]) => re.test(title))?.[1] ?? BookOpen;
}

export function SubjectIcon({ title, size = "md" }: { title: string; size?: "md" | "lg" }) {
  const tint = TINTS[[...title].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <span aria-hidden className={`subject-icon inline-grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-card ${tint} ${size === "lg" ? "size-16" : "size-11"}`}>
      {createElement(subjectIcon(title), { className: size === "lg" ? "size-8" : "size-5" })}
    </span>
  );
}
