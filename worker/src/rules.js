// ======================================================================
// Safeguarding rules: categories, triage tiers, agencies, legal references, states, national directory.
// Facts that change (laws, contacts) carry a source and a "verify" flag. Schools confirm local contacts
// before go-live; the app shows anything unverified with a warning.
// ======================================================================
export const TIERS = {
  1: { label: "Pastoral / counselling", sla_hours: 240, colour: "green", desc: "Low-level concern. Support in school: form tutor, counsellor, pastoral plan. Record and monitor." },
  2: { label: "Family engagement & positive discipline", sla_hours: 120, colour: "amber", desc: "Concern needing parents/guardians, a support plan or positive-discipline response. No immediate risk of significant harm." },
  3: { label: "Urgent statutory referral", sla_hours: 24, colour: "red", desc: "Child has suffered, or is likely to suffer, significant harm, or an offence may have been committed. Refer to the statutory agency the same day." },
  4: { label: "Emergency: immediate danger / campus security", sla_hours: 1, colour: "black", desc: "Immediate danger to life or safety: call 112 / police / NSCDC now, then record." }
};

// Agency types. Directory entries are attached to these per state (national seed + school-entered).
export const AGENCIES = {
  SMWA: { name: "State Ministry of Women Affairs & Social Development (Child Development / Child Protection)", role: "Primary statutory body for child abuse, neglect, care and Family Court protection orders." },
  NAPTIP: { name: "NAPTIP (National Agency for the Prohibition of Trafficking in Persons)", role: "Trafficking, child labour/exploitation, and sexual and gender-based violence under the VAPP Act (FCT and where mandated)." },
  POLICE_JWC: { name: "Nigeria Police Force: Juvenile Welfare Centre (JWC)", role: "Offences against children; children in danger." },
  POLICE_GENDER: { name: "Nigeria Police Force: Gender / Family Support Desk", role: "Sexual and gender-based violence, domestic violence, assault." },
  SARC: { name: "Sexual Assault Referral Centre (SARC)", role: "Free medical care, forensic examination and counselling after sexual assault. Best within 72 hours." },
  STATE_GBV: { name: "State GBV / Domestic & Sexual Violence response agency", role: "State-level GBV response (e.g. Lagos DSVA, state GBV management committees)." },
  NSCDC: { name: "NSCDC: National Safe Schools Response Coordination Centre (NSSRCC)", role: "Armed threats, kidnapping, attacks, perimeter breaches and school security emergencies." },
  EMERGENCY: { name: "Emergency services (112)", role: "Immediate danger to life: police, ambulance, fire." },
  HEALTH: { name: "Health facility / hospital", role: "Injury, medical care, mental-health crisis." },
  SUBEB_MOE: { name: "SUBEB / State Ministry of Education Quality Assurance (NSSEC for senior secondary; NBTE/NUC/NCCE for tertiary)", role: "Institutional non-compliance, staff discipline in public schools, inspections." },
  TRCN: { name: "Teachers Registration Council of Nigeria (TRCN): Teachers Investigating Panel / Tribunal", role: "Professional misconduct by registered teachers." },
  NHRC: { name: "National Human Rights Commission (NHRC)", role: "Rights violations and institutional abuse." },
  NDPC: { name: "Nigeria Data Protection Commission (NDPC)", role: "Personal data breaches: notify within 72 hours (NDPA 2023, s.40)." },
  LEA_SOCIAL: { name: "Local Government Social Welfare Department", role: "Neglect, out-of-school children, family support at LGA level." }
};

// Legal references. {CRL} and {VAPP} are filled from the state record.
export const LAW = {
  CRA: "Child's Rights Act 2003 (FCT) / {CRL}",
  VAPP: "Violence Against Persons (Prohibition) Act 2015 / {VAPP}",
  TIP: "Trafficking in Persons (Prohibition) Enforcement and Administration Act 2015",
  CYBER: "Cybercrimes (Prohibition, Prevention, etc.) Act 2015 (as amended)",
  UBE: "Compulsory, Free Universal Basic Education Act 2004",
  NPSSVFS: "National Policy on Safety, Security and Violence-Free Schools (FME) and Implementing Guidelines",
  NDPA: "Nigeria Data Protection Act 2023",
  CODE: "TRCN Code of Conduct for Teachers"
};

// Categories. tier = default proposed tier (the CPO decides). silo = allegation against staff.
// adult = also applies to students 18+ in tertiary institutions.
export const CATEGORIES = {
  physical:     { label: "Physical abuse / injury caused by an adult", tier: 3, agencies: ["SMWA", "POLICE_JWC", "HEALTH"], law: ["CRA", "VAPP"], adult: true, guidance: "disclosure" },
  sexual:       { label: "Sexual abuse or assault", tier: 3, agencies: ["SARC", "POLICE_GENDER", "SMWA", "NAPTIP", "STATE_GBV"], law: ["CRA", "VAPP"], adult: true, sarc: true, guidance: "sexual" },
  emotional:    { label: "Emotional / psychological abuse", tier: 2, agencies: ["SMWA"], law: ["CRA", "VAPP"], adult: true, guidance: "disclosure" },
  neglect:      { label: "Neglect (food, care, medical, supervision)", tier: 2, agencies: ["SMWA", "LEA_SOCIAL"], law: ["CRA"], guidance: "neglect" },
  absence:      { label: "Persistent absence / child kept out of school", tier: 2, agencies: ["LEA_SOCIAL", "SUBEB_MOE", "SMWA"], law: ["UBE", "CRA"], guidance: "absence" },
  trafficking:  { label: "Trafficking, child labour or domestic servitude", tier: 3, agencies: ["NAPTIP", "POLICE_JWC", "SMWA"], law: ["TIP", "CRA"], adult: true, guidance: "trafficking" },
  harmful:      { label: "FGM, child/forced marriage or other harmful traditional practice", tier: 3, agencies: ["SMWA", "NAPTIP", "POLICE_GENDER", "STATE_GBV"], law: ["CRA", "VAPP"], guidance: "harmful" },
  online:       { label: "Online sexual exploitation / intimate image sharing", tier: 3, agencies: ["POLICE_GENDER", "NAPTIP", "SMWA"], law: ["CYBER", "VAPP", "CRA"], adult: true, guidance: "online" },
  cyberbullying:{ label: "Cyberbullying / online harassment", tier: 2, agencies: ["SMWA"], law: ["CYBER"], adult: true, guidance: "bullying" },
  bullying:     { label: "Bullying (peer-on-peer)", tier: 1, agencies: [], law: ["NPSSVFS"], adult: true, guidance: "bullying" },
  peer_sexual:  { label: "Sexual harassment or abuse by another student", tier: 3, agencies: ["SMWA", "POLICE_GENDER", "SARC"], law: ["VAPP", "CRA"], adult: true, sarc: true, guidance: "sexual" },
  corporal:     { label: "Corporal punishment / humiliating punishment", tier: 2, agencies: ["SUBEB_MOE"], law: ["CRA", "NPSSVFS"], silo: true, guidance: "staff" },
  staff:        { label: "Allegation against a teacher, lecturer or other staff member", tier: 3, agencies: ["POLICE_JWC", "SMWA", "TRCN", "SUBEB_MOE"], law: ["CRA", "VAPP", "CODE"], silo: true, adult: true, guidance: "staff" },
  sexforgrades: { label: "Sex-for-grades / exam extortion by staff", tier: 3, agencies: ["POLICE_GENDER", "TRCN", "SUBEB_MOE", "STATE_GBV"], law: ["VAPP", "CODE"], silo: true, adult: true, guidance: "staff" },
  domestic:     { label: "Domestic violence at home affecting the child", tier: 3, agencies: ["SMWA", "POLICE_GENDER", "STATE_GBV"], law: ["VAPP", "CRA"], adult: true, guidance: "disclosure" },
  mental:       { label: "Self-harm, suicidal thoughts or mental-health crisis", tier: 3, agencies: ["HEALTH"], law: ["CRA"], adult: true, guidance: "mental" },
  substance:    { label: "Drugs or alcohol misuse", tier: 2, agencies: ["HEALTH"], law: ["CRA"], adult: true, guidance: "disclosure" },
  cultism:      { label: "Cultism, gang activity or initiation violence", tier: 3, agencies: ["POLICE_JWC", "NSCDC"], law: ["NPSSVFS"], adult: true, guidance: "security" },
  missing:      { label: "Missing child / child not collected", tier: 4, agencies: ["EMERGENCY", "POLICE_JWC"], law: ["CRA"], guidance: "security" },
  security:     { label: "Armed threat, kidnapping alert, attack or intruder", tier: 4, agencies: ["EMERGENCY", "NSCDC", "POLICE_JWC"], law: ["NPSSVFS"], adult: true, guidance: "security" },
  other:        { label: "Other concern", tier: 1, agencies: ["SMWA"], law: ["CRA"], adult: true, guidance: "disclosure" }
};

// Micro-guidance shown in the report form (Loop 3). Kept short; the full training is on the CPD platform.
export const GUIDANCE = {
  disclosure: ["Listen calmly; let the child speak. Do not ask leading questions (\"Did he hit you?\").", "Do not promise to keep it secret. Say you must tell the people who can help.", "Write down the child's exact words, the date, time and who was there.", "Do not investigate or confront anyone. Pass it to the Child Protection Officer today."],
  sexual: ["Do not ask for details or examine the child. Do not let the child wash or change clothes if the abuse was recent.", "Sexual assault in the last 72 hours: medical care and forensic evidence at a SARC are urgent.", "Do not conduct a forensic interview; that is for the police/NAPTIP.", "Record exact words only, and tell the Child Protection Officer immediately."],
  neglect: ["Record what you saw over time (hunger, hygiene, untreated illness, tiredness), with dates.", "Patterns matter more than one incident; note earlier concerns.", "Do not shame the child or family."],
  absence: ["Record dates absent and contact attempts with the family.", "Ask whether the child is working, married, caring for others, or has moved; these may be safeguarding concerns."],
  trafficking: ["Signs: new 'guardian', child working long hours, no documents, fear, talk of travel for work.", "Do not alert the suspected trafficker. Tell the Child Protection Officer at once; NAPTIP leads."],
  harmful: ["Signs: talk of a special ceremony, sudden travel, withdrawal, marriage plans for a child under 18.", "A marriage of a person under 18 is void under the Child's Rights Act (s.21) where it applies.", "Act before the travel or ceremony; tell the Child Protection Officer immediately."],
  online: ["Do not forward, download or ask the child to send images; this can be an offence.", "Note usernames, platforms and dates. Keep the device safe if the child agrees.", "Tell the Child Protection Officer immediately."],
  bullying: ["Separate and support; hear both sides calmly.", "Record what happened, who, where, and any repeated pattern.", "Apply the school's anti-bullying and positive-discipline policy."],
  staff: ["Allegations about staff go only to the Head/Proprietor (or Proprietor/Board if about the Head). Do not discuss with colleagues.", "Do not confront the staff member or investigate.", "Write down exactly what was said or seen, and submit now. This report is sealed from other staff."],
  mental: ["If the child may act on suicidal thoughts now, stay with them, remove means, and get urgent medical help.", "Listen without judging. Do not promise secrecy.", "Tell the Child Protection Officer immediately."],
  security: ["If there is danger now: call 112, raise the alarm and follow the school's emergency drill.", "Record time, place, description of people/vehicles, and actions taken once safe."]
};

export const LAWFUL_BASES = {
  vital: "Vital interest of the child (NDPA 2023)",
  legal: "Legal obligation: statutory duty to safeguard (CRA/CRL, VAPP, NPSSVFS)",
  public: "Public interest / official authority (school safety duties)",
  care: "Education or social care under a duty of confidentiality"
};

// States. crl/vapp titles and years from public sources; "verify" = check the exact title/year with your State Ministry of Justice.
// Sources: UNICEF Nigeria press releases (2021–2022), ACERWC decision (2026), Freedom House 2025 via EUAA (2025),
// Partners West Africa Nigeria VAPP tracker (2026).
const S = (name, zone, crl, vapp, extra = {}) => ({ name, naptip_zone: zone, crl, vapp, ...extra });
const CRL = (title, year, verify = true) => ({ title, year, verify });
export const STATES = {
  FC: S("FCT (Abuja)", "HQ", CRL("Child's Rights Act 2003 (applies directly in the FCT)", 2003, false), CRL("VAPP Act 2015 (applies directly)", 2015, false)),
  AB: S("Abia", "Enugu", CRL("Abia State Child's Rights Law", null), CRL("Abia State VAPP Law", 2020)),
  AD: S("Adamawa", "Maiduguri", CRL("Adamawa State Child Protection Law", 2022), CRL("Adamawa State VAPP Law", 2021)),
  AK: S("Akwa Ibom", "Uyo", CRL("Akwa Ibom State Child's Rights Law", null), CRL("Akwa Ibom State VAPP Law", 2020)),
  AN: S("Anambra", "Enugu", CRL("Anambra State Child's Rights Law", null), CRL("Anambra State VAPP Law", 2017)),
  BA: S("Bauchi", "Maiduguri", CRL("Bauchi State Child Rights Law", 2023), CRL("Bauchi State VAPP Law", 2020)),
  BY: S("Bayelsa", "Uyo", CRL("Bayelsa State Child's Rights Law", null), CRL("Bayelsa State VAPP Law", 2020)),
  BE: S("Benue", "Makurdi", CRL("Benue State Child's Rights Law", null), CRL("Benue State VAPP Law", 2019)),
  BO: S("Borno", "Maiduguri", CRL("Borno State Child Protection Law", 2022), CRL("Borno State VAPP Law", 2022)),
  CR: S("Cross River", "Uyo", CRL("Cross River State Child's Rights Law", null), CRL("Cross River State VAPP Law", 2021)),
  DE: S("Delta", "Benin", CRL("Delta State Child's Rights Law", null), CRL("Delta State VAPP Law", 2020)),
  EB: S("Ebonyi", "Enugu", CRL("Ebonyi State Child's Rights Law", null), CRL("Ebonyi State VAPP Law", 2018)),
  ED: S("Edo", "Benin", CRL("Edo State Child's Rights Law", null), CRL("Edo State VAPP Law", 2021), { gbv: "Edo State GBV Management Committee" }),
  EK: S("Ekiti", "Osogbo", CRL("Ekiti State Child's Rights Law", null), CRL("Ekiti State Gender-Based Violence (Prohibition) Law (as amended 2019)", 2019)),
  EN: S("Enugu", "Enugu", CRL("Enugu State Child's Rights Law", null), CRL("Enugu State VAPP Law", 2019)),
  GO: S("Gombe", "Maiduguri", CRL("Gombe State Child Rights / Protection Law (reported; confirm it has been signed)", null), CRL("Gombe State VAPP Law", 2022)),
  IM: S("Imo", "Enugu", CRL("Imo State Child's Rights Law", null), CRL("Imo State VAPP Law", 2021)),
  JI: S("Jigawa", "Kano", CRL("Jigawa State Child Protection Law", 2021), CRL("Jigawa State VAPP Law", 2021)),
  KD: S("Kaduna", "Kano", CRL("Kaduna State Child Welfare and Protection Law", null), CRL("Kaduna State Penal Code (as amended) / VAPP provisions", 2018)),
  KN: S("Kano", "Kano", CRL("Kano State Child Protection Law", 2023), CRL("No state VAPP Law reported (bill not yet passed): rely on federal law and Penal Code; confirm", null)),
  KT: S("Katsina", "Kano", CRL("Katsina State Child's Rights Law", null), CRL("Katsina State VAPP Law", 2023)),
  KE: S("Kebbi", "Sokoto", CRL("Kebbi State Child Protection Law", 2022), CRL("Kebbi State VAPP Law", 2022)),
  KO: S("Kogi", "Makurdi", CRL("Kogi State Child's Rights Law", null), CRL("Kogi State VAPP Law", 2022)),
  KW: S("Kwara", "Osogbo", CRL("Kwara State Child's Rights Law", null), CRL("Kwara State VAPP Law", 2020)),
  LA: S("Lagos", "Lagos", CRL("Lagos State Child's Rights Law 2007 (as revised)", 2007), CRL("Protection Against Domestic Violence Law of Lagos State 2007 and Lagos criminal law", 2007), { gbv: "Lagos State Domestic and Sexual Violence Agency (DSVA)" }),
  NA: S("Nasarawa", "Makurdi", CRL("Nasarawa State Child's Rights Law", null), CRL("Nasarawa State VAPP Law", 2021)),
  NI: S("Niger", "HQ", CRL("Niger State Child's Rights Law", null), CRL("Niger State VAPP Law", 2021)),
  OG: S("Ogun", "Lagos", CRL("Ogun State Child's Rights Law", null), CRL("Ogun State VAPP Law", 2018)),
  ON: S("Ondo", "Osogbo", CRL("Ondo State Child's Rights Law", null), CRL("Ondo State VAPP Law", 2021)),
  OS: S("Osun", "Osogbo", CRL("Osun State Child's Rights Law", null), CRL("Osun State VAPP Law", 2021)),
  OY: S("Oyo", "Osogbo", CRL("Oyo State Child's Rights Law", null), CRL("Oyo State VAPP Law", 2021)),
  PL: S("Plateau", "Makurdi", CRL("Plateau State Child's Rights Law", null), CRL("Plateau State VAPP Law", 2022)),
  RI: S("Rivers", "Uyo", CRL("Rivers State Child's Rights Law", null), CRL("Rivers State VAPP Law (passed 2020; confirm assent)", null)),
  SO: S("Sokoto", "Sokoto", CRL("Sokoto State Child Protection / Rights Law", null), CRL("Sokoto State VAPP Law", 2021)),
  TA: S("Taraba", "Makurdi", CRL("Taraba State Child's Rights Law", null), CRL("Taraba State VAPP Law (passed 2022; confirm assent)", null)),
  YO: S("Yobe", "Maiduguri", CRL("Yobe State Child Protection Law", null), CRL("Yobe State VAPP Law", 2022)),
  ZA: S("Zamfara", "Sokoto", CRL("Zamfara State Child Protection Law", null), CRL("Zamfara State VAPP Law", 2023))
};

// National directory seed. All marked unverified; the school's CPO confirms before go-live.
// state: null = national; zone = NAPTIP zonal command serving several states.
export const DIRECTORY_SEED = [
  { agency: "EMERGENCY", name: "National emergency number", phone: "112", source: "https://icis.nssrcc.gov.ng/" },
  { agency: "NAPTIP", name: "NAPTIP short code / toll-free", phone: "627 · 0800 CALL NAPTIP (0800 2255 627874)", source: "https://schoolings.org/nigeria-emergency-numbers-for-security-health-and-natural-disasters/" },
  { agency: "NSCDC", name: "NSCDC 24/7 emergency hotline", phone: "199 · report: +234 9 291 4164", source: "https://nscdc.gov.ng/command-structure/" },
  { agency: "NSCDC", name: "National Safe Schools Response Coordination Centre (register your school)", web: "https://icis.nssrcc.gov.ng/", source: "https://www.nssrcc.gov.ng" },
  { agency: "NDPC", name: "NDPC personal data breach portal", web: "https://services.ndpc.gov.ng/breach", source: "https://globallawexperts.com/how-to-report-a-data-breach-in-nigeria-online/" },
  { agency: "NHRC", name: "National Human Rights Commission", web: "https://www.nhrc.gov.ng", source: "" },
  { agency: "TRCN", name: "Teachers Registration Council of Nigeria", web: "https://trcn.gov.ng", source: "" },
  { agency: "NAPTIP", zone: "Lagos", name: "NAPTIP Lagos Zonal Command, 165 Oba Ladejobi St, GRA Ikeja", phone: "08034515357", email: "infolagos@naptip.gov.ng", source: "https://naptip.gov.ng/lagos-command" },
  { agency: "NAPTIP", zone: "Benin", name: "NAPTIP Benin Zonal Command (Edo & Delta), 67 Adesuwa Rd, GRA Benin City", email: "infobenin@naptip.gov.ng", source: "https://naptip.gov.ng/benin-command" },
  { agency: "NAPTIP", zone: "Enugu", name: "NAPTIP Enugu Zonal Command, 18B Ekulu West GRA, Enugu", phone: "07081544686", source: "https://naptip.gov.ng/enugu-command" },
  { agency: "NAPTIP", zone: "Makurdi", name: "NAPTIP Makurdi Zonal Command", phone: "08081153561", email: "infomakurdi@naptip.gov.ng", source: "https://naptip.gov.ng/makurdi-command" },
  { agency: "NAPTIP", zone: "Osogbo", name: "NAPTIP Osogbo Zonal Command, 9 Papa Charlee St, Ataojo Estate, Osogbo", phone: "08033345043", email: "infoosogbo@naptip.gov.ng", source: "https://naptip.gov.ng/osogbo-command" },
  { agency: "NAPTIP", zone: "Kano", name: "NAPTIP Kano Zonal Command, 98 Foundation Rd, Tarauni, Kano", source: "https://naptip.gov.ng/kano-command" },
  { agency: "NAPTIP", zone: "Uyo", name: "NAPTIP Uyo Zonal Command, Plot 40 Akwa Ima Estate, Uyo", source: "https://naptip.gov.ng/uyo-command" },
  { agency: "NAPTIP", zone: "Maiduguri", name: "NAPTIP Maiduguri Zonal Command", phone: "08036844987", source: "https://schoolings.org/nigeria-emergency-numbers-for-security-health-and-natural-disasters/" },
  { agency: "NAPTIP", zone: "Sokoto", name: "NAPTIP Sokoto Zonal Command", source: "https://naptip.gov.ng/organizational-structure" },
  { agency: "NAPTIP", zone: "HQ", name: "NAPTIP Headquarters, Abuja", web: "https://naptip.gov.ng", source: "https://naptip.gov.ng/organizational-structure" },
  { agency: "SARC", state: "LA", name: "Mirabel Centre (SARC), Lagos", source: "https://www.gov.uk/government/publications/nigeria-information-for-victims-of-rape-and-sexual-assault/nigeria-information-for-victims-of-rape-and-sexual-assault" },
  { agency: "SARC", state: "BY", name: "HALO SARC, 30 Saint Road, Amarata, Yenagoa", phone: "07069447140", source: "https://www.gada-nigeria.org/news-events/addressing-the-rivers-state-sexual-and-gender-based-violence-response-gap-an-analysis-of-sexual-assault-referral-centres-sarcs-in-the-south-south-states-of-nigeria" },
  { agency: "SARC", state: "ED", name: "Vivax SARC, Edo State", source: "https://www.gada-nigeria.org/news-events/addressing-the-rivers-state-sexual-and-gender-based-violence-response-gap-an-analysis-of-sexual-assault-referral-centres-sarcs-in-the-south-south-states-of-nigeria" },
  { agency: "STATE_GBV", state: "LA", name: "Lagos State Domestic and Sexual Violence Agency (DSVA)", source: "" },
  { agency: "STATE_GBV", state: "ED", name: "Edo State GBV Management Committee", source: "" }
];

// NPSSVFS-aligned safety checklist (Loop 4).
export const CHECKLIST = [
  ["committee", "School Safety and Security Committee constituted (with minutes in the last term)"],
  ["cpo", "Child Protection / Safeguarding Focal Officer appointed and named to all staff"],
  ["deputy", "Deputy focal officer appointed (cover when the CPO is away)"],
  ["policy", "Child protection policy adopted, reviewed in the last 12 months, shared with parents"],
  ["coc", "All personnel (incl. guards, drivers, vendors) signed the Child Protection Code of Conduct"],
  ["discipline", "Positive-discipline policy in force; corporal punishment prohibited"],
  ["speakup", "Speak Up channel publicised to students (posters/QR in classrooms and hostels)"],
  ["visitors", "Visitor/gate log kept daily; visitors badged and escorted"],
  ["recruit", "Safer recruitment: references and TRCN/credential checks for new staff"],
  ["drill", "Emergency/lockdown drill held this term"],
  ["perimeter", "Perimeter fence, gates and lighting checked this term"],
  ["nssrcc", "School registered with the National Safe Schools Response Coordination Centre"],
  ["first_aid", "First-aid trained staff and kit available"],
  ["referral", "Local referral contacts verified this term (Ministry, police, NAPTIP, SARC)"],
  ["data", "Safeguarding records only in this system (none in WhatsApp groups or paper left in open offices)"]
];

// Micro-courses assigned when a pattern is detected (Loop 2). Content lives in the app (assets/js/courses.js).
export const PATTERN_COURSES = {
  corporal: "positive-discipline", bullying: "bullying", cyberbullying: "online-safety", online: "online-safety",
  sexual: "recognise-respond", peer_sexual: "harassment", staff: "code-of-conduct", sexforgrades: "harassment",
  physical: "recognise-respond", neglect: "recognise-respond", emotional: "recognise-respond", mental: "mental-health",
  cultism: "campus-security", security: "campus-security", trafficking: "trafficking", harmful: "harmful-practices",
  absence: "recognise-respond", domestic: "recognise-respond", substance: "mental-health", missing: "campus-security", other: "recognise-respond"
};
export const PATTERN_THRESHOLD = { corporal: 2, staff: 2, sexforgrades: 2, default: 3 };
