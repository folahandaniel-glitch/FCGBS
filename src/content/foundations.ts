/**
 * "Biblical foundation" teaching shown near the foot of each public page.
 * Editable in Admin → Website content → Biblical foundations. Remove a page's passages to hide the section.
 */
export interface Foundation {
  title: string;
  passages: { reference: string; text: string }[];
}

const f = (title: string, ...passages: [string, string][]): Foundation => ({ title, passages: passages.map(([reference, text]) => ({ reference, text })) });

export const FOUNDATIONS = {
  home: f("Why a Bible school?",
    ["Ezra 7:10", "Ezra prepared his heart to seek the law of the Lord, to do it, and to teach in Israel. The order matters: seek, obey, then teach. A school that teaches what it does not seek and practise has begun at the end."],
    ["2 Timothy 2:2", "Paul charged Timothy to commit what he had heard to faithful men able to teach others also. Four generations stand in one verse. Training ministers is how the faith is handed on without being lost."]),
  about: f("The pattern we follow",
    ["Acts 19:9–10", "At Ephesus Paul reasoned daily in the school of Tyrannus for two years, and all in Asia heard the word of the Lord. A place of steady teaching became a sending centre for a whole region."],
    ["1 Samuel 19:18–20", "Samuel stood as appointed over a company of prophets at Naioth. Gifts were nurtured in community and under oversight, not in isolation."]),
  visionMission: f("Vision that can be run with",
    ["Habakkuk 2:2–3", "The vision was to be written and made plain upon tables, so that he who reads it may run. It was for an appointed time: plainness and patience belong together."],
    ["Matthew 28:18–20", "The mission rests on all power given to the risen Christ, aims at disciples of all nations, includes teaching them to observe all things, and is sustained by His presence to the end."]),
  statementOfFaith: f("The faith once delivered",
    ["Jude 3", "Believers are to contend earnestly for the faith once delivered to the saints. The faith is received, not invented; it is guarded with earnestness, and Jude goes on to call for mercy toward those who doubt (verse 22)."],
    ["2 Timothy 3:16–17", "All Scripture is given by inspiration of God, profitable for doctrine, reproof, correction and instruction in righteousness, that the man of God may be thoroughly furnished. A statement of faith serves Scripture and is judged by it."]),
  leadership: f("Leadership in the Kingdom",
    ["Mark 10:42–45", "The rulers of the nations lord it over them, but so shall it not be among you. The Son of Man came not to be ministered unto, but to minister, and to give His life."],
    ["1 Peter 5:2–4", "Elders feed the flock willingly, not for filthy lucre, nor as lords over God's heritage, but as examples, looking for the chief Shepherd."]),
  programmes: f("Growing from strength to strength",
    ["2 Peter 1:5–8", "Add to faith virtue, knowledge, temperance, patience, godliness, brotherly kindness and charity. Knowledge is one course in a longer building, and it is meant to bear fruit."],
    ["Hebrews 5:12–14", "Some who ought to have been teachers still needed milk. Mature discernment comes by reason of use: study must be exercised to become strength."]),
  courses: f("Study as worship",
    ["Psalm 111:2", "The works of the Lord are great, sought out of all them that have pleasure therein. Careful study is a form of delight in God."],
    ["Acts 17:11", "The Bereans received the word with readiness of mind and searched the Scriptures daily. Openness and examination are both marks of a noble student."]),
  departments: f("Many members, one body",
    ["1 Corinthians 12:4–7", "There are diversities of gifts, administrations and operations, but the same Spirit, Lord and God, and each manifestation is given to profit withal. Departments divide the labour, never the Body."]),
  admissions: f("The call and the preparation",
    ["Mark 3:14", "Jesus ordained twelve that they should be with Him and that He might send them forth. Being with Him comes before being sent."],
    ["1 Timothy 3:10", "Let these also first be proved. Admission is the beginning of proving, in character as well as in study."]),
  faculty: f("The weight of teaching",
    ["James 3:1", "Teachers shall receive the greater judgment. Those who teach here are expected to hold doctrine with care and to live what they teach."],
    ["Nehemiah 8:8", "They read in the book distinctly, gave the sense and caused the people to understand. The measure of teaching is understanding, not display."]),
  ministryFormation: f("Formed, not only informed",
    ["Galatians 4:19", "Paul travailed until Christ be formed in them. Formation is the goal that examinations cannot fully measure."],
    ["Luke 10:1, 17–20", "Jesus sent the seventy two by two, heard their report and corrected their joy. Practice, partnership, report and correction make a minister."]),
  fivefold: f("Gifts for maturity",
    ["Ephesians 4:11–16", "The ascended Christ gave these gifts to perfect the saints for the work of ministry, until all come into the unity of the faith, grow up into Him and build themselves up in love. The test of any office is whether the Body grows."]),
  technologyHub: f("Skill filled by the Spirit",
    ["Exodus 31:1–6", "Bezaleel was filled with the Spirit of God in wisdom and in all manner of workmanship. God's Spirit is not a stranger to design, tools and craft."],
    ["1 Chronicles 12:32", "The men of Issachar had understanding of the times, to know what Israel ought to do. Technology is to be understood, tested and made to serve."]),
  kingdomEnterprise: f("Labour with the hands",
    ["Acts 20:33–35", "Paul coveted no one's silver; his hands ministered to his necessities, and he laboured to support the weak, remembering that it is more blessed to give than to receive."],
    ["Deuteronomy 8:17–18", "Do not say my power has gotten me this wealth. It is God who gives power to get wealth, that He may establish His covenant."]),
  library: f("Bring the books",
    ["2 Timothy 4:13", "Near the end of his course Paul asked for the books, and especially the parchments. A mature minister never stops being a reader."],
    ["Daniel 9:2", "Daniel understood by books the number of the years, and then he set his face to pray. Reading led to intercession."]),
  news: f("Telling what God has done",
    ["Acts 14:27", "Returning to Antioch, Paul and Barnabas gathered the church and rehearsed all that God had done with them. Reports strengthen faith and keep servants accountable."]),
  faq: f("Ready to give an answer",
    ["1 Peter 3:15", "Be ready always to give an answer to every one that asks a reason of the hope that is in you, with meekness and fear."]),
  contact: f("We would hear from you",
    ["Proverbs 27:9, 17", "Hearty counsel sweetens a friendship, and iron sharpens iron. Questions, corrections and prayer requests are welcome."]),
  verify: f("Honest weights, honest papers",
    ["Proverbs 11:1", "A false balance is abomination to the Lord. A certificate is a testimony; verification keeps that testimony true."]),
  books: f("Written for our learning",
    ["Romans 15:4", "Whatsoever things were written aforetime were written for our learning, that through patience and comfort of the Scriptures we might have hope."],
    ["Habakkuk 2:2", "Write the vision and make it plain. These books are offered to help readers understand and run."]),
  teachings: f("Sound doctrine that builds",
    ["Titus 2:1", "Speak thou the things which become sound doctrine. Paul then speaks to old and young: doctrine is meant to be lived at every age."]),
  questions: f("Honest questions before God",
    ["Isaiah 1:18", "Come now, and let us reason together, saith the Lord. Faith is not afraid of a sincere question."]),
  bible: f("Open Thou mine eyes",
    ["Psalm 119:18", "Open Thou mine eyes, that I may behold wondrous things out of Thy law. Study begins in prayer."],
    ["Luke 24:27, 45", "The risen Lord expounded in all the Scriptures the things concerning Himself and opened their understanding. Christ is the key to the whole Bible."]),
};

export type FoundationPage = keyof typeof FOUNDATIONS;
