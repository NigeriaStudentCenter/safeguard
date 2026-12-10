// Code of Conduct and 5-minute micro-courses (Loop 2). Draft content for review by the institution's safeguarding lead.
export const COC_VERSION = "2026.1";
export const CODE_OF_CONDUCT = {
  title: "Child Protection Code of Conduct",
  intro: "Everyone who works at or for this school (teachers, lecturers, administrators, security guards, drivers, cleaners, cooks, matrons, vendors, contractors and volunteers) must follow this Code. It is required under the National Policy on Safety, Security and Violence-Free Schools. Breaking it may lead to disciplinary action, reporting to TRCN or your professional body, and referral to the police.",
  sections: [
    ["I will", [
      "Put the safety and best interests of every child and student first.",
      "Treat every learner with respect, whatever their sex, ethnicity, religion, disability, background or ability.",
      "Use positive discipline only: praise, clear rules, restorative conversations and fair consequences.",
      "Report any concern about a child's safety, or about the behaviour of any adult, to the Child Protection Focal Officer the same day. If it is about the Head, report it to the Proprietor/Board.",
      "Keep information about learners confidential and share it only with those who need to know to keep them safe.",
      "Make sure another adult can see or hear me when I am alone with a learner (open door, visible place).",
      "Keep professional boundaries online and offline."
    ]],
    ["I will never", [
      "Hit, flog, slap, kneel, humiliate or use any physical or degrading punishment.",
      "Have any sexual or romantic contact or relationship with a learner, or use sexual language, gestures or images with them.",
      "Ask for or accept sex, money, gifts or favours in exchange for marks, grades, admission, results or any school service (\"sex-for-grades\").",
      "Take learners to my home, hotel or private place, or give them lifts alone, without written permission from the Head and the parent.",
      "Contact learners on private social media or messaging for non-school reasons, or keep their photos on my personal phone.",
      "Use a learner for domestic work, trading or any labour for my benefit.",
      "Ignore, hide or try to settle privately a concern about abuse, or warn the person who is suspected.",
      "Share safeguarding information in WhatsApp groups or with people who do not need it."
    ]],
    ["I understand", [
      "Learners can report concerns anonymously through Speak Up, WhatsApp or USSD.",
      "An allegation against me will be handled by the Head/Proprietor and may be referred to the police, the State Ministry, NAPTIP or TRCN.",
      "Reporting a genuine concern in good faith is my duty and I will be protected for doing it."
    ]]
  ]
};

const q = (prompt, options, answer) => ({ prompt, options, answer });
export const COURSES = {
  "recognise-respond": { title: "Recognise, respond, record, report", mins: 5, cards: [
    "Abuse can be physical, sexual, emotional or neglect. Signs include unexplained injuries, fear of going home, sudden changes in behaviour, hunger, poor hygiene, frequent absence or sexual knowledge beyond the child's age.",
    "If a child tells you something: stay calm, listen, and let them speak in their own words. Do not ask leading questions such as \"Did your uncle do this?\".",
    "Never promise to keep a secret. Say: \"I believe you, and I have to tell the people whose job is to help keep you safe.\"",
    "Write the child's exact words, the date and time, and what you saw. Report to the Child Protection Focal Officer the same day using SafeGuard. Do not investigate or confront anyone."],
    quiz: [q("A pupil tells you a family member hurts her. What do you say first?", ["\"Are you sure? That's a serious thing to say.\"", "\"Thank you for telling me. I believe you. I need to tell someone who can help.\"", "\"I promise I won't tell anyone.\""], 1),
      q("What should you record?", ["Your opinion of the family", "The child's exact words, date, time and what you saw", "Nothing until you are certain"], 1),
      q("Who do you report to?", ["The child's class WhatsApp group", "The suspected abuser, to hear their side", "The Child Protection Focal Officer, the same day"], 2)] },
  "code-of-conduct": { title: "Professional boundaries and the Code of Conduct", mins: 5, cards: [
    "Every adult in school, including guards, drivers and vendors, signs the Child Protection Code of Conduct. It protects learners and it protects you.",
    "Stay visible: keep doors open, avoid being alone with a learner in a private place, and never give lifts or take learners home without written permission.",
    "No sexual or romantic contact with any learner, ever, including students over 18 in your class or department. Offering grades or favours for sex or money is a crime.",
    "If you see a colleague break the Code, report it to the Head (or the Proprietor if it is the Head). Staying silent puts children at risk."],
    quiz: [q("A student asks you for a lift home alone. You should:", ["Give the lift; it is kind", "Decline unless the Head and parent have agreed in writing", "Agree if it is not far"], 1),
      q("A colleague is messaging a student late at night on WhatsApp. You:", ["Ignore it", "Warn the colleague privately", "Report it to the Head/Proprietor"], 2),
      q("Who must sign the Code of Conduct?", ["Teachers only", "Everyone who works at or for the school", "Only new staff"], 1)] },
  "positive-discipline": { title: "Positive discipline instead of corporal punishment", mins: 5, cards: [
    "Corporal and humiliating punishment harms learning and wellbeing, and the Child's Rights Act and the national safe-schools policy require schools to replace it with positive discipline.",
    "Prevent problems: clear class rules made with learners, routines, praise for good behaviour, and engaging lessons.",
    "When rules are broken, use calm, fair, proportionate consequences: a warning, a restorative conversation, loss of a privilege, or a meeting with parents.",
    "Never hit, flog, make learners kneel in the sun, insult or shame them. Record serious behaviour and involve the form tutor or counsellor."],
    quiz: [q("A pupil keeps talking in class. A positive response is:", ["Flog him so others learn", "Remind him of the rule, then move his seat and talk with him after class", "Make him kneel outside"], 1),
      q("Making a learner stand in the sun as punishment is:", ["Acceptable if short", "Humiliating punishment and not allowed", "Allowed for seniors"], 1),
      q("Rules work best when:", ["Learners help to make them and they are applied fairly", "They are secret", "Only the teacher knows them"], 0)] },
  bullying: { title: "Stopping bullying", mins: 5, cards: [
    "Bullying is repeated, deliberate hurting: hitting, name-calling, exclusion, extortion of food or money, initiation in hostels, or online messages.",
    "Take every report seriously. Make the target safe first, then hear both sides calmly.",
    "Use restorative approaches and clear consequences. Inform parents. Watch hostels, toilets and back of classes where bullying hides.",
    "Record incidents in SafeGuard so patterns can be seen and acted on."],
    quiz: [q("Senior students take juniors' food in the hostel every night. This is:", ["Tradition", "Bullying and must be reported", "Not a school matter"], 1),
      q("First step when a learner reports bullying:", ["Make sure they are safe", "Punish the whole class", "Tell them to fight back"], 0),
      q("Why record each incident?", ["To punish more", "So patterns can be spotted and stopped", "It is not needed"], 1)] },
  "online-safety": { title: "Online safety and cyberbullying", mins: 5, cards: [
    "Learners face cyberbullying, sextortion, grooming and sharing of intimate images. Sharing sexual images of anyone under 18 is a serious crime, even between young people.",
    "If you learn about an image: do not forward, download or ask to see it. Note the platform, usernames and dates, and report to the Child Protection Focal Officer.",
    "Support the learner: they are not in trouble for being a victim. Help them block, report and save evidence only through the CPO and police.",
    "Never use personal accounts to contact learners. Use official school channels."],
    quiz: [q("A pupil shows you a nude image of a classmate on her phone. You:", ["Forward it to the CPO as evidence", "Do not view or share it; report to the CPO immediately", "Delete it and forget it"], 1),
      q("A learner being blackmailed online is:", ["A victim who needs support", "To be suspended", "Responsible for it"], 0),
      q("Contacting learners on your personal Instagram is:", ["Fine", "Against the Code of Conduct", "Fine after school hours"], 1)] },
  harassment: { title: "Sexual harassment and sex-for-grades", mins: 5, cards: [
    "Sexual harassment includes unwanted touching, comments, requests for sex, and demands for sex or money for grades or admission. The VAPP Act covers learners of all ages, including students over 18.",
    "Power makes consent impossible: any sexual contact between staff and their students is misconduct, and offering grades for sex is a crime.",
    "Students can report anonymously through Speak Up, WhatsApp or USSD. Allegations against staff are sealed and go only to the Head/Proprietor.",
    "Never pressure a student to withdraw a complaint or settle it privately."],
    quiz: [q("A lecturer hints that a student can pass if she 'sees him'. This is:", ["A private matter", "Sex-for-grades: report it", "Normal mentoring"], 1),
      q("Who handles allegations against staff?", ["Any colleague", "The Head/Proprietor (sealed from other staff)", "The accused person's friends"], 1),
      q("A student over 18 dating her own lecturer is:", ["Fine because she is an adult", "Professional misconduct because of the power imbalance", "Fine if grades are not mentioned"], 1)] },
  "mental-health": { title: "Mental health, self-harm and substance use", mins: 5, cards: [
    "Signs of distress: withdrawal, falling grades, talk of hopelessness, giving away belongings, injuries they hide, or drug and alcohol use.",
    "If a learner talks about suicide, take it seriously. Stay with them, remove anything they could use to harm themselves, and get help immediately.",
    "Listen without judging. Do not promise secrecy. Tell the CPO and, if there is immediate risk, arrange urgent medical care.",
    "Look after yourself too: talk to your line manager or counsellor after difficult conversations."],
    quiz: [q("A student says she wants to end her life tonight. You:", ["Tell her to pray and go home", "Stay with her and get urgent help now", "Promise to keep it secret"], 1),
      q("Asking a learner directly about suicidal thoughts:", ["Puts the idea in their head", "Is safe and can save a life", "Is not your job"], 1),
      q("After a learner discloses self-harm you should:", ["Report to the CPO the same day", "Wait to see if it happens again", "Tell their friends"], 0)] },
  "campus-security": { title: "Campus security, cultism and emergencies", mins: 5, cards: [
    "Know your school's emergency drill: alarm, lockdown or evacuation points, and who calls 112 and NSCDC (199).",
    "Gate staff log every visitor, check ID, issue a badge and escort visitors. Children are released only to authorised adults.",
    "Report strangers near the school, threats, cult signs (symbols, initiation, intimidation) and missing learners immediately.",
    "After any incident, record what happened in SafeGuard once everyone is safe."],
    quiz: [q("An unknown adult says he has come to collect a pupil. The guard:", ["Lets him in", "Checks he is authorised by the school and parent before release", "Asks the pupil to decide"], 1),
      q("Gunmen are seen near the school. First action:", ["Record it in SafeGuard", "Raise the alarm, follow the drill and call 112/NSCDC", "Wait for the Head"], 1),
      q("Every visitor should be:", ["Logged, ID-checked, badged and escorted", "Allowed in if they look respectable", "Logged only if a stranger"], 0)] },
  trafficking: { title: "Trafficking and child labour", mins: 5, cards: [
    "Signs: a new 'guardian', a child doing long hours of work or hawking, missing school, no documents, fear, or talk of travel for work abroad or to another state.",
    "Domestic servitude (a 'house help' child not in school) and forced begging are forms of exploitation.",
    "Do not confront suspected traffickers. Report to the CPO immediately; NAPTIP (short code 627) leads investigations.",
    "Keep the child safe at school and record what they say in their own words."],
    quiz: [q("A pupil says a woman is arranging 'work in Lagos' for her during the holidays. You:", ["Report to the CPO today", "Ask the woman about it", "Ignore it"], 0),
      q("Who leads trafficking investigations?", ["The school", "NAPTIP and the police", "The child's relatives"], 1),
      q("A child house-help who does not attend school is:", ["Normal", "A possible sign of exploitation to report", "None of your business"], 1)] },
  "harmful-practices": { title: "FGM, child marriage and harmful practices", mins: 5, cards: [
    "Harmful practices include FGM, child or forced marriage, and some initiation rites. Under the Child's Rights Act (where it applies) a marriage of anyone under 18 is void.",
    "Signs: talk of a special ceremony or trip, a girl withdrawn from school, sudden engagement, fear of the holidays.",
    "Act before it happens: report to the CPO immediately so the State Ministry can work with the family.",
    "Respect culture while putting the child's safety first. Never shame the child."],
    quiz: [q("A 14-year-old says she will be married after the term ends. You:", ["Report to the CPO immediately", "Congratulate her", "Wait until after the wedding"], 0),
      q("When is the best time to act on FGM risk?", ["Before the trip or ceremony", "After it happens", "Never"], 0),
      q("Reporting harmful practices is:", ["Disrespecting culture", "Protecting the child, which is your duty", "Optional"], 1)] }
};
