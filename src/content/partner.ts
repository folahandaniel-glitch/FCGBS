/**
 * Default text of the "Partner With Us" pages. Everything here is editable in Admin → Website content → Partners & sponsors.
 * No figures, progress reports, endorsements or account numbers are invented: projects are stated as a vision to be built.
 */
export interface PartnerProject {
  slug: string;
  title: string;
  summary: string;
  scripture: string;
  teaching: string[];
  needs: string[];
}

export const PARTNER = {
  kicker: "Partner with the Ministry",
  title: "Help carry the Gospel to the village and the city",
  intro:
    "Fodan Christian Global Bible School is a school of Fodan Gospel Outreach. We are looking for partners in every nation who will stand with us so that the Gospel reaches rural and urban communities, ministers are trained, and works of mercy are built that people can see and touch.",
  scripture: "“How shall they preach, except they be sent?” — Romans 10:15",
  status: "The projects below are the vision before us. They are not yet built, and we will not report as done what has not been done.",

  mandateTitle: "Why partnership? What the Scriptures show",
  mandate: [
    { title: "The Lord was supported (Luke 8:1–3)", text: "As Jesus went through every city and village preaching the glad tidings of the kingdom of God, women whom He had healed and delivered ministered unto Him of their substance. The King of kings received partnership, and Luke recorded the names. Those who had received mercy made room for others to receive it." },
    { title: "An account that bears fruit (Philippians 4:15–19)", text: "Only the church at Philippi communicated with Paul concerning giving and receiving. He did not covet their gift; he desired fruit that would abound to their account. He called it an odour of a sweet smell, a sacrifice well pleasing to God. Partnership is worship before it is finance." },
    { title: "Grace before amount (2 Corinthians 8:1–5; 9:6–8)", text: "The Macedonians gave out of deep poverty and first gave their own selves to the Lord. Each is to give as he purposes in his heart, not grudgingly or of necessity, for God loveth a cheerful giver. No gift buys a blessing, and no one is to be pressed or frightened into giving." },
    { title: "Sent, and held by those who stay (1 Samuel 30:24; Romans 10:14–15)", text: "David made it a statute that those who stayed by the stuff shared equally with those who went down to battle. The sender, the intercessor and the preacher are one army with one reward." },
    { title: "Rise up and build (Nehemiah 2:17–18)", text: "Nehemiah showed the people the broken wall, told them of the good hand of God upon him, and they said, Let us rise up and build. So they strengthened their hands for this good work. We show the need honestly, and invite willing hands." },
  ] as { title: string; text: string }[],

  hebraicTitle: "Voices from the Hebrew heritage",
  hebraicNote: "Jewish tradition can illuminate the world of the Bible. It is offered here for understanding; Scripture alone is our authority.",
  hebraic: [
    { title: "Terumah: the willing offering (Exodus 25:2; 36:5–7)", text: "God asked Moses to take an offering for the sanctuary from every man that giveth it willingly with his heart. The people brought so much that they had to be restrained. The pattern of God's house is willingness, not compulsion." },
    { title: "Tzedakah: giving as righteousness", text: "The Hebrew word often used for charitable giving, tzedakah, is related to tzedek, righteousness. To care for the poor is not merely kindness left to mood; it is setting something right before God (Deuteronomy 15:7–11)." },
    { title: "Zebulun and Issachar (Deuteronomy 33:18)", text: "Moses said, Rejoice, Zebulun, in thy going out; and, Issachar, in thy tents. Rabbinic tradition reads this as a partnership: Zebulun's trade supported Issachar's study of Torah, and both shared in its merit. Merchants and scholars, senders and teachers, still need one another." },
    { title: "Three pillars (Pirkei Avot 1:2)", text: "Simeon the Just taught that the world stands on three things: Torah, the service of God, and deeds of loving-kindness. Our vision joins the same three: teaching the Word, worship and prayer, and mercy that builds." },
    { title: "The highest giving (Maimonides, Gifts to the Poor 10:7)", text: "Maimonides ranked highest the help that enables a person to stand without further help, by a gift, a loan, a partnership or work. This is why farmland, schools and skills matter: they turn receivers into givers." },
    { title: "Not yours to finish, not yours to leave (Pirkei Avot 2:16)", text: "Rabbi Tarfon taught that you are not required to complete the work, yet you are not free to withdraw from it. No partner builds everything. Each can lay one stone." },
  ] as { title: string; text: string }[],

  projectsTitle: "The works before us",
  projects: [
    {
      slug: "ministry-secretariat",
      title: "A digitally equipped Ministry Secretariat",
      summary: "A headquarters for Fodan Gospel Outreach and its Bible School: offices, training halls, media studio, library, records and reliable power and internet.",
      scripture: "“Let all things be done decently and in order.” — 1 Corinthians 14:40",
      teaching: [
        "When the number of disciples multiplied, the apostles appointed faithful men over the daily business so that they could give themselves to prayer and the ministry of the word, and the word of God increased (Acts 6:1–7). Good administration is a servant of the Gospel.",
        "Joseph did not only interpret a dream; he organised storehouses (Genesis 41:33–49). A secretariat is a storehouse for a ministry: of teaching, records, accounts and people's trust.",
        "Habakkuk was told to write the vision and make it plain (Habakkuk 2:2). In our day the tablets include studios, servers and screens, by which one lesson can reach many nations.",
      ],
      needs: ["Land and building design", "Offices, classrooms and a hall", "Media and recording studio", "Computers, network and secure records", "Solar or other reliable power", "Library and study centre"],
    },
    {
      slug: "hospitals",
      title: "Hospitals and clinics",
      summary: "Health care within reach of rural families, beginning with what can be run well and lawfully, with qualified professionals.",
      scripture: "“And heal the sick that are therein, and say unto them, The kingdom of God is come nigh unto you.” — Luke 10:9",
      teaching: [
        "Jesus went about teaching, preaching and healing all manner of sickness (Matthew 4:23). The Church has long carried a basin and a bandage beside the Bible.",
        "The Good Samaritan bound wounds, provided transport, paid for lodging and promised to return (Luke 10:33–35). Mercy has a budget and a follow-up.",
        "Faith and medicine are not enemies: Luke is called the beloved physician (Colossians 4:14).",
      ],
      needs: ["Doctors, nurses and health workers", "Equipment and medicines from licensed sources", "A building or mobile clinic", "Registration and regulatory approval", "Support for those who cannot pay"],
    },
    {
      slug: "schools",
      title: "Schools",
      summary: "Education that joins knowledge, skill and the fear of the Lord, open to children who would otherwise be left out.",
      scripture: "“Train up a child in the way he should go: and when he is old, he will not depart from it.” — Proverbs 22:6",
      teaching: [
        "Israel was commanded to teach the words diligently to the children, sitting, walking, lying down and rising up (Deuteronomy 6:6–7).",
        "Ezra read distinctly, gave the sense and caused the people to understand (Nehemiah 8:8). That is the heart of a good school.",
        "A generation arose that knew not the Lord (Judges 2:10). Schools stand in that gap with learning and with character.",
      ],
      needs: ["Land and classrooms", "Qualified and vetted teachers", "Books, desks and computers", "Child safeguarding systems", "Scholarships for children in need"],
    },
    {
      slug: "vehicles",
      title: "Vehicles for the mission",
      summary: "Safe transport to take teams, materials and relief to places where roads are hard and public transport is scarce.",
      scripture: "“How beautiful are the feet of them that preach the gospel of peace.” — Romans 10:15",
      teaching: [
        "Philip joined himself to a chariot, and an Ethiopian carried the Gospel onward (Acts 8:26–39). God uses the means of travel of every age.",
        "Paul covered land and sea so that churches might be planted and strengthened (Acts 13–21).",
        "A vehicle shortens the distance between a village and its first hearing of Christ, or between a sick child and care.",
      ],
      needs: ["Rugged vehicles suited to rural roads", "Motorcycles for remote communities", "Fuel and maintenance support", "Insurance and licensed drivers"],
    },
    {
      slug: "farmlands",
      title: "Farmlands and food",
      summary: "Farms that feed, employ and train, helping ministers and communities stand on their own feet.",
      scripture: "“He that tilleth his land shall have plenty of bread.” — Proverbs 28:19",
      teaching: [
        "God placed man in the garden to dress it and to keep it (Genesis 2:15). Farming is among the first callings of humankind.",
        "Isaac sowed in a time of famine and the Lord blessed him (Genesis 26:12).",
        "The law left the corners of the field for the poor and the stranger (Leviticus 19:9–10). Boaz honoured it, and Ruth was fed (Ruth 2).",
      ],
      needs: ["Land with clear and lawful title", "Seeds, tools and irrigation", "Agricultural expertise", "Storage and processing", "Training for young farmers"],
    },
    {
      slug: "rural-and-urban-mission",
      title: "Rural and urban Gospel outreach",
      summary: "Evangelism, discipleship and church strengthening in villages, towns and cities, with trained ministers and materials in the people's hands.",
      scripture: "“Go ye therefore, and teach all nations.” — Matthew 28:19",
      teaching: [
        "Jesus went about all the cities and villages (Matthew 9:35). He saw the multitudes, was moved with compassion and asked for labourers.",
        "Paul reasoned in city synagogues and marketplaces (Acts 17), and the word sounded out from there into the regions (1 Thessalonians 1:8).",
        "Disciples are made, not merely counted: baptised, taught and kept (Matthew 28:19–20).",
      ],
      needs: ["Evangelists and disciplers", "Bibles and teaching materials", "Public address and projection equipment", "Scholarships for ministers in training", "Prayer partners"],
    },
  ] as PartnerProject[],

  waysTitle: "Ways to partner",
  ways: [
    { title: "Prayer partner", text: "Stand with us before the throne for the labourers, the harvest and each project (Matthew 9:37–38)." },
    { title: "Financial partner", text: "Give once or regularly, as you purpose in your heart, to a named work or where the need is greatest." },
    { title: "Skills and service", text: "Offer your profession: building, health, teaching, law, accounting, technology, media or farming." },
    { title: "Gifts in kind", text: "Land, equipment, books, vehicles, computers or building materials." },
    { title: "Churches and organisations", text: "Adopt a project, a village or a student, with a written understanding." },
    { title: "Advocate", text: "Introduce the vision to others who may be called to it." },
  ] as { title: string; text: string }[],

  givingTitle: "Giving safely",
  givingNote: "Please send the form below or call us for official account details. Confirm them with the ministry before you send anything. We never ask anyone to pay into an unpublished account, and we never promise a return, a miracle or a reward in exchange for a gift.",
  givingAccounts: [] as { label: string; details: string }[],

  accountabilityTitle: "Our commitment to partners",
  accountability: [
    "We will tell you honestly what a project is, where it stands and what is still needed.",
    "A gift given for a named work is to be recorded and used for that work; if it cannot be, we will ask you.",
    "Partners may ask for an account of what they gave.",
    "Your details are used only to respond to you and keep you informed. We do not sell them. You may ask us to delete them.",
  ],

  charge:
    "Arise, builders of the Kingdom. The harvest truly is plenteous, but the labourers are few. There are villages that have not heard, cities that have heard and grown cold, children without classrooms and mothers far from a clinic. Bring what is in your hand, as Moses brought a rod and the lad brought five loaves. Heaven can do much with what is willingly given.",
  prayer:
    "Lord of the harvest, send forth labourers. Raise partners with willing hearts from every nation. Give us wisdom, integrity and diligence to build what You have shown, and let every stone speak of Christ. Amen.",

  formTitle: "Tell us how you wish to partner",
  formIntro: "Fill in the form and we will reply. It is an expression of interest, not a pledge you are bound by, and no payment is taken on this website.",
  consent: "I agree that Fodan Gospel Outreach and FCGBS may keep these details to reply to me about partnership.",
  success: "Thank you, and God bless you. We have received your message and will contact you.",

  homeTitle: "Partner with us to reach the village and the city",
  homeText: "Help build a digitally equipped Ministry Secretariat, hospitals, schools, farmlands and transport for the Gospel. Prayer, gifts, skills and equipment are all welcome.",
  homeButton: "Become a partner",
};
