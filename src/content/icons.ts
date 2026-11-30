/**
 * Which picture a book, course or study gets. The first rule with a word found in its title wins.
 * Edited in Admin → Website content → Illustrative icons. Picture names: Baby, BookOpen, Briefcase, Church, Coins, Compass, Cpu, Crown, Eye, Flame, Globe, GraduationCap, HandHeart, HeartHandshake, Home, Hospital, Landmark, Languages, Megaphone, Mic, Scale, School, ScrollText, Shield, Sprout, Swords, Truck, Users, Wheat.
 */
export const ICON_RULES = {
  help: "The first line whose word appears in a title chooses the picture. Picture names: Baby, BookOpen, Briefcase, Church, Coins, Compass, Cpu, Crown, Eye, Flame, Globe, GraduationCap, HandHeart, HeartHandshake, Home, Hospital, Landmark, Languages, Megaphone, Mic, Scale, School, ScrollText, Shield, Sprout, Swords, Truck, Users, Wheat.",
  rules: [
  {
    "icon": "Swords",
    "words": "warfare, battle, war, deliverance, armour, armor"
  },
  {
    "icon": "Hospital",
    "words": "hospital, clinic, health, heal, counsel"
  },
  {
    "icon": "Truck",
    "words": "vehicle, transport"
  },
  {
    "icon": "Wheat",
    "words": "farm, agri, food, harvest"
  },
  {
    "icon": "Landmark",
    "words": "secretariat, administration, management, leadership, governance"
  },
  {
    "icon": "School",
    "words": "school, education, teach, pedagog, curriculum"
  },
  {
    "icon": "Baby",
    "words": "child, youth, generation"
  },
  {
    "icon": "Home",
    "words": "home, family, marriage, altar"
  },
  {
    "icon": "Crown",
    "words": "throne, crown, king, dominion"
  },
  {
    "icon": "Eye",
    "words": "prophe, vision, discern, watch"
  },
  {
    "icon": "HandHeart",
    "words": "pray, intercess, worship, fasting"
  },
  {
    "icon": "Flame",
    "words": "holy spirit, revival, fire, pentecost, spirit"
  },
  {
    "icon": "Megaphone",
    "words": "evangel, gospel, preach, outreach, homiletic"
  },
  {
    "icon": "Globe",
    "words": "mission, global, africa, nations, rural, urban"
  },
  {
    "icon": "HeartHandshake",
    "words": "pastor, shepherd, care, mercy, partner"
  },
  {
    "icon": "Church",
    "words": "church, ecclesi, fivefold, apostol"
  },
  {
    "icon": "Coins",
    "words": "money, financ, wealth, enterprise, business, stewardship, account, giving"
  },
  {
    "icon": "Cpu",
    "words": "technology, digital, computer, media, web, cyber, artificial"
  },
  {
    "icon": "Mic",
    "words": "communicat, music, speak"
  },
  {
    "icon": "Languages",
    "words": "greek, hebrew, language"
  },
  {
    "icon": "Scale",
    "words": "ethic, law, justice, integrity, doctrine, faith statement"
  },
  {
    "icon": "ScrollText",
    "words": "history, timeline, testament, torah, scripture, exodus, days"
  },
  {
    "icon": "Compass",
    "words": "theolog, god, christ, jesus, salvation"
  },
  {
    "icon": "Users",
    "words": "disciple, fellowship, community, team, people"
  },
  {
    "icon": "Sprout",
    "words": "formation, growth, kingdom, pathway"
  },
  {
    "icon": "GraduationCap",
    "words": "research, study, diploma, certificate, programme"
  },
  {
    "icon": "Briefcase",
    "words": "work, skill, practicum"
  },
  {
    "icon": "Shield",
    "words": "protect, safe, guard"
  },
  {
    "icon": "BookOpen",
    "words": "bible, book, word"
  }
] as { icon: string; words: string }[],
};
