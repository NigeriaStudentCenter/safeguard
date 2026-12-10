// SafeGuard NG Worker (built 2026-12-10T15:35Z). Edit worker/src/*.js and assets/, then run tools/bundle.sh.
// ======================================================================
// Safeguarding rules: categories, triage tiers, agencies, legal references, states, national directory.
// Facts that change (laws, contacts) carry a source and a "verify" flag. Schools confirm local contacts
// before go-live; the app shows anything unverified with a warning.
// ======================================================================
const TIERS = {
  1: { label: "Pastoral / counselling", sla_hours: 240, colour: "green", desc: "Low-level concern. Support in school: form tutor, counsellor, pastoral plan. Record and monitor." },
  2: { label: "Family engagement & positive discipline", sla_hours: 120, colour: "amber", desc: "Concern needing parents/guardians, a support plan or positive-discipline response. No immediate risk of significant harm." },
  3: { label: "Urgent statutory referral", sla_hours: 24, colour: "red", desc: "Child has suffered, or is likely to suffer, significant harm, or an offence may have been committed. Refer to the statutory agency the same day." },
  4: { label: "Emergency: immediate danger / campus security", sla_hours: 1, colour: "black", desc: "Immediate danger to life or safety: call 112 / police / NSCDC now, then record." }
};

// Agency types. Directory entries are attached to these per state (national seed + school-entered).
const AGENCIES = {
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
const LAW = {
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
const CATEGORIES = {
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
const GUIDANCE = {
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

const LAWFUL_BASES = {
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
const STATES = {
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
const DIRECTORY_SEED = [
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
const CHECKLIST = [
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
const PATTERN_COURSES = {
  corporal: "positive-discipline", bullying: "bullying", cyberbullying: "online-safety", online: "online-safety",
  sexual: "recognise-respond", peer_sexual: "harassment", staff: "code-of-conduct", sexforgrades: "harassment",
  physical: "recognise-respond", neglect: "recognise-respond", emotional: "recognise-respond", mental: "mental-health",
  cultism: "campus-security", security: "campus-security", trafficking: "trafficking", harmful: "harmful-practices",
  absence: "recognise-respond", domestic: "recognise-respond", substance: "mental-health", missing: "campus-security", other: "recognise-respond"
};
const PATTERN_THRESHOLD = { corporal: 2, staff: 2, sexforgrades: 2, default: 3 };

const ASSETS = {"/index.html": {"t": "text/html; charset=utf-8", "b": "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<title>SafeGuard · School safeguarding for Nigeria</title>\n<meta name=\"description\" content=\"Record, triage and refer safeguarding concerns in Nigerian schools, colleges and universities. Works offline. Anonymous Speak Up for learners.\">\n<meta name=\"theme-color\" content=\"#0f3d3e\">\n<meta name=\"referrer\" content=\"no-referrer\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://safeguard-relay-bsoedu.azurewebsites.net https://api.safeguard.bsoedu.org https://safeguard-api.john-180.workers.dev; base-uri 'none'; form-action 'self'\">\n<link rel=\"manifest\" href=\"manifest.webmanifest\">\n<link rel=\"icon\" href=\"assets/icon.svg\" type=\"image/svg+xml\">\n<link rel=\"stylesheet\" href=\"assets/css/app.css\">\n<script src=\"config.js\"></script>\n<script src=\"https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js\" defer></script>\n</head>\n<body>\n<header class=\"top\"><a href=\"#/\" class=\"brand\"><img src=\"assets/icon.svg\" alt=\"\" width=\"28\" height=\"28\"> SafeGuard</a><span id=\"net\" class=\"net\"></span><nav id=\"nav\"></nav></header>\n<main id=\"view\"><p class=\"muted\">Loading…</p></main>\n<footer class=\"foot small muted\">SafeGuard by the British School of Outdoor Education · Danger now: <a href=\"tel:112\">112</a> · <a href=\"#/speakup\">Speak Up</a> · <a href=\"#/setup\">Setup</a></footer>\n<script type=\"module\" src=\"assets/js/app.js\"></script>\n</body>\n</html>\n"}, "/config.js": {"t": "text/javascript; charset=utf-8", "b": "// Where the SafeGuard API runs. On the Worker's own address the API is the same site. Everywhere else\n// (e.g. safeguard.bsoedu.org) it goes through the Azure relay, because some networks cannot reach workers.dev.\nwindow.SG_CONFIG = { api: /\\.workers\\.dev$/.test(location.hostname) || /^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname) ? \"\" : \"https://safeguard-relay-bsoedu.azurewebsites.net\" };\n"}, "/manifest.webmanifest": {"t": "application/manifest+json", "b": "{ \"name\": \"SafeGuard: school safeguarding\", \"short_name\": \"SafeGuard\", \"start_url\": \"./#/\", \"scope\": \"./\", \"display\": \"standalone\", \"background_color\": \"#f6f4ef\", \"theme_color\": \"#0f3d3e\",\n  \"icons\": [{ \"src\": \"assets/icon.svg\", \"sizes\": \"any\", \"type\": \"image/svg+xml\", \"purpose\": \"any maskable\" }] }\n"}, "/sw.js": {"t": "text/javascript; charset=utf-8", "b": "// App shell cache only. Case data is never cached on devices.\nconst VERSION = \"sg-v2\";\nconst SHELL = [\"./\", \"index.html\", \"config.js\", \"manifest.webmanifest\", \"assets/css/app.css\", \"assets/js/app.js\", \"assets/js/i18n.js\", \"assets/js/courses.js\", \"assets/js/offline.js\", \"assets/icon.svg\"];\nself.addEventListener(\"install\", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });\nself.addEventListener(\"activate\", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });\nself.addEventListener(\"fetch\", e => {\n  const u = new URL(e.request.url);\n  if (e.request.method !== \"GET\" || u.origin !== location.origin) return;   // API calls and CDN go straight to the network\n  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match(\"index.html\"))));\n});\n"}, "/assets/css/app.css": {"t": "text/css; charset=utf-8", "b": ":root{--ink:#14201f;--muted:#5d6b69;--bg:#f6f4ef;--card:#fff;--line:#dfdbd0;--brand:#0f3d3e;--brand2:#f2c14e;--red:#b3261e;--amber:#b86e00;--green:#1f7a4d;--r:12px;font-size:16px}\n*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}\nbody{margin:0;font:16px/1.5 system-ui,-apple-system,\"Segoe UI\",Roboto,\"Noto Sans\",sans-serif;color:var(--ink);background:var(--bg)}\na{color:var(--brand);text-underline-offset:2px}h1{font-size:1.6rem;line-height:1.2;margin:.4em 0}h2{font-size:1.3rem}h3{font-size:1.08rem;margin:.2em 0 .5em}\n.top{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;align-items:center;gap:.5rem 1rem;padding:.6rem 1rem;background:var(--brand);color:#fff}\n.brand{display:flex;align-items:center;gap:.45rem;color:#fff;text-decoration:none;font-weight:700;font-size:1.1rem}\n#nav{display:flex;flex-wrap:wrap;gap:.2rem .9rem;align-items:center;margin-left:auto}#nav a{color:#fff;text-decoration:none;font-size:.92rem;opacity:.9}#nav a:hover{opacity:1;text-decoration:underline}\n.net{font-size:.75rem;padding:.15rem .55rem;border-radius:99px;background:#ffffff22}.net.off{background:var(--brand2);color:#111}\nmain{max-width:1180px;margin:0 auto;padding:1rem}.foot{text-align:center;padding:2rem 1rem}\n.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:1rem 1.1rem;margin:0 0 1rem}\n.card.narrow{max-width:640px;margin:1rem auto}.card.link{text-decoration:none;color:inherit;display:block}.card.link:hover{border-color:var(--brand)}\n.notice{background:#fff8e6;border-color:#f0d590}.card.err,.err{color:var(--red)}.card.err{background:#fdecea;border-color:#f3b8b3}\n.hero{padding:1.5rem 0}.hero h1{font-size:2rem}.danger-line{font-weight:600;color:var(--red)}\n.btn{display:inline-flex;align-items:center;gap:.35rem;border:1px solid var(--brand);background:#fff;color:var(--brand);padding:.55rem 1rem;border-radius:10px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;min-height:44px}\n.btn:disabled{opacity:.55}.btn-primary{background:var(--brand);color:#fff}.btn-sm{padding:.25rem .65rem;min-height:32px;font-size:.88rem}.btn-lg{font-size:1.1rem;padding:.8rem 1.4rem}.btn.ghost{background:transparent;border-color:#ffffff66;color:inherit}\n.top .btn-sm{border-color:#fff;color:#fff;background:transparent}.big-cta{text-align:center}\n.row{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:.2rem 1rem}.grid3{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:1rem}\n.cols{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:1rem}.span2{grid-column:1/-1}\nlabel{display:block;margin:.55rem 0;font-weight:600;font-size:.95rem}label.choice{font-weight:400;display:flex;gap:.5rem;align-items:flex-start;margin:.3rem 0}\ninput,select,textarea{display:block;width:100%;font:inherit;padding:.55rem .65rem;border:1px solid #c9c3b4;border-radius:9px;background:#fff;margin-top:.25rem;min-height:44px}\nlabel.choice input{width:auto;min-height:auto;margin-top:.3rem}fieldset{border:1px solid var(--line);border-radius:10px;margin:.7rem 0;padding:.4rem .8rem}legend{font-weight:600;padding:0 .3rem}\n.muted{color:var(--muted)}.small{font-size:.86rem}.pre{white-space:pre-wrap}.quote{font-style:italic;background:#f4f1e8;padding:.4rem .6rem;border-left:3px solid var(--brand2)}\n.tbl{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--line);border-radius:var(--r);overflow:hidden;font-size:.93rem;margin-bottom:1rem}\n.tbl th,.tbl td{text-align:left;padding:.5rem .6rem;border-bottom:1px solid var(--line);vertical-align:top}.tbl th{background:#efece3;font-size:.85rem}\n.tbl tr.overdue td{background:#fdecea}.tbl tr.todo td:first-child{border-left:3px solid var(--amber)}.tbl input,.tbl select{min-height:36px;padding:.3rem .5rem}\n.badge{display:inline-block;font-size:.75rem;padding:.1rem .45rem;border-radius:6px;font-weight:700;white-space:nowrap}.t1{background:#e3f3ea;color:var(--green)}.t2{background:#fff1d6;color:var(--amber)}.t3{background:#fde2df;color:var(--red)}.t4{background:#111;color:#fff}.seal{background:#ece6ff;color:#4b2ea8}\n.pill{display:inline-block;padding:.2rem .65rem;border-radius:99px;border:1px solid var(--line);background:#fff;text-decoration:none;color:var(--ink);font-size:.85rem;margin:.1rem}.pill.on{background:var(--brand);color:#fff}.pill.warn{border-color:var(--amber);color:var(--amber)}\n.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.7rem;margin:1rem 0}.kpi{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:.8rem}.kpi b{display:block;font-size:1.7rem}.kpi span{font-size:.85rem;color:var(--muted)}.kpi.warn b{color:var(--red)}\n.guide{background:#eef6f5;border:1px solid #bcd9d6;border-radius:10px;padding:.6rem .9rem;font-size:.93rem}.guide ul{margin:.3rem 0 0;padding-left:1.2rem}\n.bodymap{display:flex;gap:1rem;justify-content:center;max-width:360px;margin:.5rem auto}.body-svg{width:45%;cursor:crosshair}.body-svg circle,.body-svg rect,.body-svg path{fill:#efe9dc;stroke:#8a8270;stroke-width:1}.body-svg text{font-size:9px;fill:var(--muted)}.body-svg .mark{fill:var(--red);stroke:#fff}\n.thumbs{display:flex;gap:.4rem;flex-wrap:wrap}.thumbs img{height:70px;border-radius:8px}.evidence{max-width:100%;border-radius:8px;margin-top:.5rem}\n.dl dt{font-weight:700;font-size:.82rem;color:var(--muted);margin-top:.5rem}.dl dd{margin:0}\n.timeline .tl{border-left:3px solid var(--line);padding:.2rem 0 .4rem .7rem;margin-bottom:.4rem}.tl.decision{border-color:var(--brand)}.tl.msg_in,.tl.reporter_info{border-color:var(--brand2)}.tl p{margin:.15rem 0}\n.route .step{background:#fff8e6;border-radius:8px;padding:.45rem .6rem;font-size:.92rem}.agency{border-top:1px solid var(--line);padding:.6rem 0}.agency p{margin:.2rem 0}.ref,.dir{border-top:1px solid var(--line);padding:.5rem 0}\n.codebox{display:flex;gap:1rem;justify-content:center;margin:1rem 0}.codebox div{background:var(--brand);color:#fff;padding:.8rem 1.2rem;border-radius:12px;text-align:center;font-size:.85rem}.codebox b{display:block;font-size:1.6rem;letter-spacing:.12em}\n.msgs .msg{padding:.5rem .7rem;border-radius:10px;margin:.4rem 0;max-width:85%}.msg.school{background:#eef6f5}.msg.you{background:#fff1d6;margin-left:auto}.msg p{margin:.1rem 0}\n.lang{float:right;font-weight:400;font-size:.85rem}.lang select{display:inline;width:auto;min-height:34px;padding:.2rem}\n.lesson{font-size:1.15rem;line-height:1.55;min-height:6em}\n.breach{border-left:4px solid var(--red);padding-left:.7rem;margin:.6rem 0}.breach.not_a_breach,.breach.closed{border-color:var(--green)}\ndialog{border:none;border-radius:14px;max-width:520px;width:92vw;padding:1.2rem}dialog::backdrop{background:#0008}menu{display:flex;gap:.5rem;justify-content:flex-end;padding:0;margin:1rem 0 0}\n.toast{position:fixed;left:50%;bottom:1.2rem;transform:translateX(-50%);background:#222;color:#fff;padding:.6rem 1rem;border-radius:10px;z-index:99;max-width:92vw}.toast.good{background:var(--green)}.toast.err{background:var(--red)}\n.key{background:#111;color:#7fffd4;padding:.8rem;border-radius:8px;word-break:break-all;min-height:2.6em}\n.poster{text-align:center;border:3px solid var(--brand)}.poster h2{font-size:2rem;color:var(--brand);margin:.2em 0}#qr{display:flex;justify-content:center;margin:.6rem 0}\n.dossier h2{border-bottom:2px solid var(--brand);padding-bottom:.2rem;margin-top:1.4rem}\n@media (max-width:800px){.cols,.grid2{grid-template-columns:1fr}.tbl{display:block;overflow-x:auto}#nav{margin-left:0;width:100%;gap:.2rem .7rem}.hero h1{font-size:1.6rem}}\n@media print{.top,.foot,.np,#nav,.net{display:none!important}body{background:#fff}main{padding:0}.card{border:none}.poster{border:3px solid #000;page-break-inside:avoid}body:has(.poster) main>.cols>div:first-child{display:none}body:has(.poster) .cols{display:block}body:has(.poster) .poster~.btn{display:none}}\n"}, "/assets/js/app.js": {"t": "text/javascript; charset=utf-8", "b": "// SafeGuard NG app: offline-first, mobile-first. No framework; one router; every screen is a function.\nimport { T, LANGS, SU_CATS } from \"./i18n.js\";\nimport { CODE_OF_CONDUCT, COC_VERSION, COURSES } from \"./courses.js\";\nimport * as outbox from \"./offline.js\";\n\nconst CFG = window.SG_CONFIG || {};\nconst API = () => (CFG.api || \"\").replace(/\\/$/, \"\");\nconst $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];\nconst esc = s => String(s ?? \"\").replace(/[&<>\"']/g, c => ({ \"&\": \"&amp;\", \"<\": \"&lt;\", \">\": \"&gt;\", '\"': \"&quot;\", \"'\": \"&#39;\" }[c]));\n// The sign-in token lasts 12 hours (enforced by the server) and is kept so staff can report offline. Sign out on shared phones.\nconst tok = () => { try { return localStorage.getItem(\"sg-token\") || \"\"; } catch { return \"\"; } };\nconst setTok = t => { try { if (t) localStorage.setItem(\"sg-token\", t); else { localStorage.removeItem(\"sg-token\"); localStorage.removeItem(\"sg-me\"); } } catch {} };\nconst lang = () => { try { return localStorage.getItem(\"sg-lang\") || \"en\"; } catch { return \"en\"; } };\nconst t = k => (T[lang()] || T.en)[k] || T.en[k] || k;\nconst fmt = d => d ? new Date(d).toLocaleString(\"en-GB\", { day: \"numeric\", month: \"short\", year: \"numeric\", hour: \"2-digit\", minute: \"2-digit\" }) : \"\";\nconst day = d => d ? new Date(d).toLocaleDateString(\"en-GB\", { day: \"numeric\", month: \"short\", year: \"numeric\" }) : \"\";\nlet ME = null, META = null, BASIS = null;\n\nasync function api(method, path, body) {\n  const r = await fetch(API() + path, { method, headers: { \"content-type\": \"application/json\", ...(tok() ? { authorization: `Bearer ${tok()}` } : {}) }, body: body ? JSON.stringify(body) : undefined });\n  const j = await r.json().catch(() => ({}));\n  if (!r.ok) { const e = new Error(j.error || `Error ${r.status}`); e.status = r.status; if (r.status === 401 && tok()) { setTok(\"\"); ME = null; } throw e; }\n  return j;\n}\nconst meta = async () => META || (META = await api(\"GET\", \"/meta\").catch(() => null));\nconst toast = (msg, kind = \"\") => { const d = document.createElement(\"div\"); d.className = `toast ${kind}`; d.textContent = msg; document.body.append(d); setTimeout(() => d.remove(), 4200); };\nconst busy = (b, on, label) => { if (!b) return; b.disabled = on; if (label) b.textContent = label; };\nconst fail = (el, e) => { el.innerHTML = `<p class=\"err\">${esc(e.message || e)}</p>`; };\nconst view = () => $(\"#view\");\nconst can = (...roles) => ME && roles.includes(ME.user.role);\nconst CASE_ROLES = [\"cpo\", \"deputy_cpo\", \"head\", \"proprietor\"];\nconst TIER_CLS = { 1: \"t1\", 2: \"t2\", 3: \"t3\", 4: \"t4\" };\nconst STATUS = { new: \"New\", triaged: \"Triaged\", referred: \"Referred\", monitoring: \"Monitoring\", closed: \"Closed\" };\n\n// ---------------------------------------------------------------- shell\nfunction nav() {\n  const n = $(\"#nav\"); if (!n) return;\n  if (!ME) { n.innerHTML = `<a href=\"#/speakup\">Speak Up</a><a href=\"#/track\">Check a report</a><a href=\"#/signin\" class=\"btn btn-sm\">Staff sign in</a>`; return; }\n  const r = ME.user.role, items = [[\"#/\", \"Home\"], [\"#/report\", \"Report a concern\"]];\n  if (CASE_ROLES.includes(r)) items.push([\"#/cases\", \"Cases\"]);\n  if ([\"security\", ...CASE_ROLES, \"committee\"].includes(r)) items.push([\"#/visitors\", \"Visitors\"]);\n  if ([...CASE_ROLES, \"committee\", \"auditor\"].includes(r)) items.push([\"#/staff\", \"Staff & training\"], [\"#/safety\", \"Safety checklist\"], [\"#/dossier\", \"Inspection dossier\"]);\n  if (CASE_ROLES.includes(r)) items.push([\"#/directory\", \"Referral directory\"]);\n  if ([\"head\", \"proprietor\", \"cpo\", \"auditor\"].includes(r)) items.push([\"#/data\", \"Data protection\"]);\n  if ([\"head\", \"proprietor\", \"cpo\"].includes(r)) items.push([\"#/settings\", \"Settings\"]);\n  if (ME.user.isAdmin) items.push([\"#/platform\", \"Institutions\"]);\n  items.push([\"#/learn\", \"Learn\"]);\n  n.innerHTML = items.map(([h, l]) => `<a href=\"${h}\">${l}</a>`).join(\"\") + `<button class=\"btn btn-sm ghost\" id=\"signout\">Sign out</button>`;\n  $(\"#signout\").onclick = async () => { await api(\"POST\", \"/auth/logout\").catch(() => {}); setTok(\"\"); ME = null; BASIS = null; location.hash = \"#/\"; route(); };\n}\nasync function loadMe() {\n  if (!tok()) { ME = null; return; }\n  try { ME = await api(\"GET\", \"/me\"); try { localStorage.setItem(\"sg-me\", JSON.stringify(ME)); } catch {} }\n  catch (e) { ME = e.status === 401 ? null : (() => { try { return JSON.parse(localStorage.getItem(\"sg-me\") || \"null\"); } catch { return null; } })(); }   // offline: use the cached profile\n}\nfunction netPill() {\n  const p = $(\"#net\"); if (!p) return;\n  const upd = async () => { const n = (await outbox.pending().catch(() => [])).length; p.className = `net ${navigator.onLine ? \"on\" : \"off\"}`; p.textContent = navigator.onLine ? (n ? `Online · sending ${n}` : \"Online\") : `Offline${n ? ` · ${n} waiting` : \"\"}`; };\n  addEventListener(\"online\", async () => { await sync(); upd(); }); addEventListener(\"offline\", upd); upd(); setInterval(upd, 15000);\n}\nasync function sync() {\n  if (!navigator.onLine) return 0;\n  const n = await outbox.flush((path, body) => api(\"POST\", path, body)).catch(() => 0);\n  if (n) toast(`${n} saved report${n > 1 ? \"s\" : \"\"} sent.`, \"good\");\n  return n;\n}\n\n// ---------------------------------------------------------------- router\nasync function route() {\n  const h = location.hash.replace(/^#\\/?/, \"\"), [a, b, c] = h.split(\"/\");\n  window.scrollTo(0, 0); nav();\n  const el = view(); el.innerHTML = `<p class=\"muted\">Loading…</p>`;\n  try {\n    if (a === \"speakup\") return await speakup(el, b);\n    if (a === \"track\") return await track(el);\n    if (a === \"setup\") return setup(el);\n    if (a === \"signin\") return signin(el);\n    if (!ME) return landing(el);\n    if (!ME.inst && a !== \"platform\") return platform(el);\n    switch (a || \"\") {\n      case \"\": return home(el);\n      case \"report\": return report(el);\n      case \"cases\": return cases(el);\n      case \"case\": return caseView(el, b);\n      case \"staff\": return staff(el);\n      case \"coc\": return coc(el, b);\n      case \"learn\": return learn(el, b, c);\n      case \"visitors\": return visitors(el);\n      case \"safety\": return safety(el);\n      case \"directory\": return directory(el);\n      case \"dossier\": return dossier(el);\n      case \"data\": return dataProtection(el);\n      case \"settings\": return settings(el);\n      case \"platform\": return platform(el);\n      default: el.innerHTML = `<p>Page not found. <a href=\"#/\">Home</a></p>`;\n    }\n  } catch (e) { fail(el, e); }\n}\n\n// ---------------------------------------------------------------- public screens\nfunction landing(el) {\n  el.innerHTML = `\n  <section class=\"hero\"><h1>Keeping every learner safe</h1>\n    <p>SafeGuard helps Nigerian schools, colleges and universities record, triage and refer safeguarding concerns, in line with the Child's Rights Act and State Child Rights Laws, the VAPP Act, the National Policy on Safety, Security and Violence-Free Schools, and the Nigeria Data Protection Act 2023.</p>\n    <div class=\"row\"><a class=\"btn btn-primary\" href=\"#/speakup\">Speak Up: report safely</a><a class=\"btn\" href=\"#/signin\">Staff sign in</a></div>\n    <p class=\"danger-line\">Someone in danger now? Call <a href=\"tel:112\">112</a>. Attack on a school: NSCDC <a href=\"tel:199\">199</a>.</p></section>\n  <div class=\"grid3\">\n    <div class=\"card\"><h3>Works without signal</h3><p>Record a concern on your phone with no connection. It is encrypted on the phone and sent automatically when you are back online.</p></div>\n    <div class=\"card\"><h3>Sealed staff allegations</h3><p>Allegations about staff go only to the Head or Proprietor (or the Board if about the Head), never to colleagues.</p></div>\n    <div class=\"card\"><h3>The right agency, every time</h3><p>Referral packets for the State Ministry of Women Affairs, NAPTIP, Police JWC, SARCs and NSCDC, with your state's law cited.</p></div>\n  </div>`;\n}\nfunction signin(el) {\n  el.innerHTML = `<div class=\"card narrow\"><h2>Staff sign in</h2><p class=\"muted small\">Use the email your school registered. We send a one-time code; there is no password to remember.</p>\n    <form id=\"f1\"><label>Email<input type=\"email\" name=\"email\" required autocomplete=\"email\"></label><button class=\"btn btn-primary\">Send code</button><span id=\"m1\" class=\"small\"></span></form>\n    <form id=\"f2\" hidden><label>6-digit code<input name=\"code\" inputmode=\"numeric\" maxlength=\"6\" required autocomplete=\"one-time-code\"></label><button class=\"btn btn-primary\">Sign in</button><span id=\"m2\" class=\"small\"></span></form></div>`;\n  let email = \"\";\n  $(\"#f1\").onsubmit = async e => { e.preventDefault(); email = e.target.email.value.trim(); const b = e.target.querySelector(\"button\"); busy(b, true);\n    try { const r = await api(\"POST\", \"/auth/start\", { email }); $(\"#f2\").hidden = false; $(\"#m1\").textContent = \"If this email is registered, a code is on its way.\"; if (r.devCode) $(\"#f2\").code.value = r.devCode; } catch (err) { $(\"#m1\").textContent = err.message; } busy(b, false); };\n  $(\"#f2\").onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector(\"button\"); busy(b, true);\n    try { const r = await api(\"POST\", \"/auth/verify\", { email, code: e.target.code.value.trim() }); setTok(r.token); await loadMe(); await sync(); location.hash = \"#/\"; route(); } catch (err) { $(\"#m2\").textContent = err.message; busy(b, false); } };\n}\nfunction langSwitch() { return `<label class=\"lang\">${t(\"lang\")} <select id=\"langSel\">${Object.entries(LANGS).map(([k, v]) => `<option value=\"${k}\" ${k === lang() ? \"selected\" : \"\"}>${v}</option>`).join(\"\")}</select></label>`; }\nfunction bindLang(rerender) { const s = $(\"#langSel\"); if (s) s.onchange = () => { try { localStorage.setItem(\"sg-lang\", s.value); } catch {} rerender(); }; }\nasync function speakup(el, codeIn) {\n  const draw = async () => {\n    if (!codeIn) {\n      el.innerHTML = `<div class=\"card narrow\">${langSwitch()}<h2>${t(\"su_title\")}</h2><p>${t(\"su_intro\")}</p><p class=\"danger-line\">${t(\"su_danger\")}</p>\n        <form id=\"cf\"><label>${t(\"su_code\")}<input name=\"code\" required maxlength=\"12\" autocapitalize=\"characters\" style=\"text-transform:uppercase\"></label><button class=\"btn btn-primary\">${t(\"su_find\")}</button><span id=\"cm\" class=\"small\"></span></form>\n        <p><a href=\"#/track\">${t(\"su_check\")}</a></p></div>`;\n      bindLang(draw);\n      $(\"#cf\").onsubmit = e => { e.preventDefault(); location.hash = `#/speakup/${e.target.code.value.trim().toUpperCase()}`; };\n      return;\n    }\n    let info; try { info = await api(\"GET\", `/speakup/${codeIn}`); } catch (e) { el.innerHTML = `<div class=\"card narrow\"><p class=\"err\">${esc(e.message)}</p><a href=\"#/speakup\">←</a></div>`; return; }\n    el.innerHTML = `<div class=\"card narrow\">${langSwitch()}<h2>${t(\"su_title\")}: ${esc(info.name)}</h2><p>${t(\"su_intro\")}</p><p class=\"danger-line\">${t(\"su_danger\")}</p>\n      <form id=\"sf\">\n        <fieldset><legend>${t(\"su_what_about\")}</legend>${SU_CATS.map(c => `<label class=\"choice\"><input type=\"radio\" name=\"category\" value=\"${c}\" required> ${t(\"c_\" + c)}</label>`).join(\"\")}</fieldset>\n        <fieldset><legend>${t(\"su_is_danger\")}</legend><label class=\"choice\"><input type=\"radio\" name=\"danger\" value=\"1\"> ${t(\"yes\")}</label><label class=\"choice\"><input type=\"radio\" name=\"danger\" value=\"0\" checked> ${t(\"no\")}</label></fieldset>\n        <label>${t(\"su_what\")}<textarea name=\"what\" rows=\"6\" required maxlength=\"6000\" placeholder=\"${esc(t(\"su_what_hint\"))}\"></textarea></label>\n        <label>${t(\"su_age\")}<select name=\"ageBand\"><option value=\"unknown\">${t(\"age_u\")}</option><option value=\"under5\">0–4</option><option value=\"5-11\">5–11</option><option value=\"12-17\">12–17</option><option value=\"18+\">18+</option></select></label>\n        <label>${t(\"su_you\")}<select name=\"reporterRole\"><option value=\"student\">${t(\"student\")}</option><option value=\"parent\">${t(\"parent\")}</option><option value=\"staff\">${t(\"staff\")}</option><option value=\"other\">${t(\"other\")}</option></select></label>\n        <label class=\"choice\"><input type=\"checkbox\" name=\"contactOk\"> ${t(\"su_name_ok\")}</label><label id=\"nm\" hidden>${t(\"su_name\")}<input name=\"reporterName\" maxlength=\"80\"></label>\n        <p class=\"muted small\">${t(\"su_safe_note\")}</p>\n        <button class=\"btn btn-primary\">${t(\"su_send\")}</button> <span id=\"sm\" class=\"small\"></span></form></div>`;\n    bindLang(draw);\n    $(\"#sf\").contactOk.onchange = e => { $(\"#nm\").hidden = !e.target.checked; };\n    $(\"#sf\").onsubmit = async e => {\n      e.preventDefault(); const f = new FormData(e.target), b = e.target.querySelector(\"button\"); busy(b, true);\n      const body = { category: f.get(\"category\"), danger: f.get(\"danger\") === \"1\", what: f.get(\"what\"), ageBand: f.get(\"ageBand\"), reporterRole: f.get(\"reporterRole\"), contactOk: !!f.get(\"contactOk\"), reporterName: f.get(\"reporterName\") || \"\" };\n      try { const r = await api(\"POST\", `/speakup/${codeIn}`, body);\n        el.innerHTML = `<div class=\"card narrow\"><h2>✓</h2><p>${t(\"su_sent\")}</p><p>${t(\"su_keep\")}</p><div class=\"codebox\"><div>${t(\"su_code_l\")}<b>${esc(r.track)}</b></div><div>${t(\"su_pin\")}<b>${esc(r.pin)}</b></div></div>${body.danger ? `<p class=\"danger-line\">${t(\"su_danger\")}</p>` : \"\"}<p><a class=\"btn\" href=\"#/track\">${t(\"su_check\")}</a></p></div>`;\n      } catch (err) { $(\"#sm\").textContent = navigator.onLine ? err.message : t(\"offline_saved\"); busy(b, false); }\n    };\n  };\n  await draw();\n}\nasync function track(el) {\n  const draw = () => {\n    el.innerHTML = `<div class=\"card narrow\">${langSwitch()}<h2>${t(\"su_check\")}</h2><form id=\"tf\"><label>${t(\"su_code_l\")}<input name=\"track\" required maxlength=\"12\" style=\"text-transform:uppercase\"></label><label>${t(\"su_pin\")}<input name=\"pin\" required maxlength=\"6\" inputmode=\"numeric\"></label><button class=\"btn btn-primary\">${t(\"su_check_btn\")}</button> <span id=\"tm\" class=\"small\"></span></form><div id=\"thread\"></div></div>`;\n    bindLang(draw);\n    $(\"#tf\").onsubmit = async e => {\n      e.preventDefault(); const creds = { track: e.target.track.value.trim().toUpperCase(), pin: e.target.pin.value.trim() };\n      const show = async () => {\n        const r = await api(\"POST\", \"/speakup-thread\", creds);\n        $(\"#thread\").innerHTML = `<p><b>${t(\"su_status\")}:</b> ${esc(r.label)}</p><div class=\"msgs\">${r.messages.map(m => `<div class=\"msg ${m.from}\"><span class=\"muted small\">${fmt(m.at)}</span><p>${esc(m.text)}</p></div>`).join(\"\")}</div>\n          <form id=\"rf\"><label>${t(\"su_reply\")}<textarea name=\"text\" rows=\"3\" maxlength=\"3000\" required></textarea></label><button class=\"btn\">${t(\"su_reply\")}</button></form>`;\n        $(\"#rf\").onsubmit = async ev => { ev.preventDefault(); await api(\"POST\", \"/speakup-reply\", { ...creds, text: ev.target.text.value }); await show(); };\n      };\n      try { await show(); $(\"#tm\").textContent = \"\"; } catch (err) { $(\"#tm\").textContent = err.message; }\n    };\n  };\n  draw();\n}\n\n// ---------------------------------------------------------------- home dashboards\nasync function home(el) {\n  const r = ME.user.role, inst = ME.inst;\n  const pend = await outbox.pending().catch(() => []);\n  let body = \"\";\n  if (CASE_ROLES.includes(r) || r === \"committee\" || r === \"auditor\") {\n    const s = await api(\"GET\", \"/stats\").catch(() => null);\n    const tierN = k => s?.byTier?.find(x => x.tier === k)?.n || 0;\n    body = s ? `<div class=\"kpis\"><div class=\"kpi\"><b>${s.open}</b><span>Open concerns</span></div><div class=\"kpi warn\"><b>${s.sla.overdue || 0}</b><span>Past response time</span></div>\n      <div class=\"kpi\"><b>${s.sla.total ? Math.round(100 * (s.sla.on_time || 0) / s.sla.total) : 0}%</b><span>Actioned on time (12 months)</span></div><div class=\"kpi\"><b>${tierN(3) + tierN(4)}</b><span>Urgent/emergency (12 months)</span></div></div>\n      ${s.patterns?.length ? `<div class=\"card notice\"><h3>Patterns detected</h3>${s.patterns.map(p => `<p>${esc(META?.categories[p.category]?.label || p.category)}: ${p.count} in 30 days (${day(p.detected_at)}). Refresher \"${esc(COURSES[p.course]?.title || p.course)}\" assigned to all staff.</p>`).join(\"\")}</div>` : \"\"}` : \"\";\n    if (CASE_ROLES.includes(r)) body += `<p class=\"row\"><a class=\"btn btn-primary\" href=\"#/cases\">Open cases</a><a class=\"btn\" href=\"#/report\">Record a concern</a></p>`;\n  }\n  const mine = r === \"staff\" || r === \"security\" || r === \"committee\" ? await api(\"GET\", \"/cases\").catch(() => ({ cases: [] })) : null;\n  el.innerHTML = `<h1>${esc(inst.name)}</h1><p class=\"muted\">${esc(ME.user.roleLabel)} · ${esc(inst.stateName)} · Speak Up code <b>${esc(inst.code)}</b></p>\n    ${ME.accounts ? `<p class=\"small\">Switch to: ${ME.accounts.filter(a => a.id !== ME.user.id).map(a => `<button class=\"btn btn-sm\" data-switch=\"${a.id}\">${esc(a.inst || \"Platform\")} (${esc(a.role)})</button>`).join(\" \")}</p>` : \"\"}\n    ${ME.vault ? \"\" : `<div class=\"card notice err\">The vault key is not set yet, so concerns cannot be recorded. The platform administrator must add VAULT_KEY (see <a href=\"#/setup\">setup</a>).</div>`}\n    ${pend.length ? `<div class=\"card notice\"><b>${pend.length} report(s) saved on this phone</b> will be sent when you are online.${pend.filter(p => p.error).map(p => `<p class=\"err small\">${esc(p.label)}: ${esc(p.error)} <button class=\"btn btn-sm\" data-retry>Try again</button></p>`).join(\"\")}</div>` : \"\"}\n    <div class=\"card big-cta\"><a class=\"btn btn-primary btn-lg\" href=\"#/report\">⚑ Report a safeguarding concern</a><p class=\"small muted\">Works without signal. Danger now? Call <a href=\"tel:112\">112</a>.</p></div>\n    ${body}\n    ${mine ? `<div class=\"card\"><h3>Concerns you reported</h3>${mine.cases.length ? `<table class=\"tbl\"><tr><th>Ref</th><th>Date</th><th>Status</th></tr>${mine.cases.map(c => `<tr><td>${esc(c.ref)}</td><td>${day(c.created_at)}</td><td>${STATUS[c.status]}</td></tr>`).join(\"\")}</table><p class=\"small muted\">You can see the status only. The Child Protection Officer will contact you if they need more.</p>` : `<p class=\"muted\">None.</p>`}</div>` : \"\"}\n    ${ME.rosterId ? `<div class=\"card\"><h3>Your training</h3><p><a href=\"#/learn\">5-minute courses</a> · <a href=\"#/coc/${ME.rosterId}\">Code of Conduct</a></p></div>` : \"\"}`;\n  $$(\"[data-retry]\").forEach(b => b.onclick = async () => { await sync(); route(); });\n  $$(\"[data-switch]\").forEach(b => b.onclick = async () => { await api(\"POST\", \"/auth/switch\", { userId: b.dataset.switch }); BASIS = null; await loadMe(); route(); });\n}\n\n// ---------------------------------------------------------------- report form (offline-capable)\nconst BODY_SVG = side => `<svg viewBox=\"0 0 100 220\" class=\"body-svg\" data-side=\"${side}\" role=\"img\" aria-label=\"Body map ${side}\">\n  <circle cx=\"50\" cy=\"18\" r=\"13\"/><rect x=\"44\" y=\"30\" width=\"12\" height=\"8\"/><path d=\"M30 40 Q50 34 70 40 L74 110 L26 110 Z\"/><path d=\"M30 42 L14 100 L20 102 L34 60\"/><path d=\"M70 42 L86 100 L80 102 L66 60\"/>\n  <path d=\"M28 110 L36 205 L46 205 L50 125 L54 205 L64 205 L72 110 Z\"/><text x=\"50\" y=\"217\" text-anchor=\"middle\">${side === \"front\" ? \"Front\" : \"Back\"}</text></svg>`;\nasync function report(el) {\n  const M = await meta(); if (!M) throw new Error(\"Cannot load the form. Connect once to download it, then it works offline.\");\n  try { localStorage.setItem(\"sg-meta\", JSON.stringify(M)); } catch {}\n  const cats = Object.entries(M.categories);\n  const photos = [], marks = [];\n  el.innerHTML = `<h1>Report a safeguarding concern</h1>\n  <p class=\"danger-line\">If a child is in immediate danger, call <a href=\"tel:112\">112</a> first. Attack on a school: NSCDC <a href=\"tel:199\">199</a>.</p>\n  <form id=\"rf\" class=\"card\">\n    <label>What is the concern?<select name=\"category\" required><option value=\"\">Choose…</option>${cats.map(([k, c]) => `<option value=\"${k}\">${esc(c.label)}</option>`).join(\"\")}</select></label>\n    <div id=\"guide\" class=\"guide\" hidden></div>\n    <fieldset><legend>Is a child or student in immediate danger?</legend><label class=\"choice\"><input type=\"radio\" name=\"danger\" value=\"1\"> Yes</label><label class=\"choice\"><input type=\"radio\" name=\"danger\" value=\"0\" checked> No</label></fieldset>\n    <div id=\"dangerBox\" class=\"card err\" hidden><b>Call 112 now</b> (and NSCDC 199 for an attack). Make the child safe. Then finish this report: the Child Protection Officer and Head are alerted the moment it is sent.</div>\n    <h3>The child or student</h3>\n    <div class=\"grid2\"><label>Name<input name=\"cname\" maxlength=\"120\"></label><label>Class / level<input name=\"cclass\" maxlength=\"60\"></label>\n      <label>Age band<select name=\"ageBand\"><option value=\"unknown\">Not sure</option><option value=\"under5\">Under 5</option><option value=\"5-11\">5–11</option><option value=\"12-17\">12–17</option><option value=\"18+\">18 or over</option></select></label>\n      <label>Sex<select name=\"csex\"><option value=\"\">–</option><option>Female</option><option>Male</option></select></label></div>\n    <label>Any disability or special need (optional)<input name=\"csen\" maxlength=\"200\"></label>\n    <h3>What happened</h3>\n    <label>What you saw, heard or were told<textarea name=\"what\" rows=\"6\" required maxlength=\"6000\"></textarea></label>\n    <label>The child's exact words, if they told you something (write them as said, in their language)<textarea name=\"words\" rows=\"3\" maxlength=\"4000\"></textarea></label>\n    <div class=\"grid2\"><label>When did it happen?<input type=\"date\" name=\"when\"></label><label>Where?<input name=\"where\" maxlength=\"200\"></label></div>\n    <label>Who else was there / witnesses<input name=\"witnesses\" maxlength=\"600\"></label>\n    <h3>The person causing concern (if known)</h3>\n    <div class=\"grid2\"><label>Name or description<input name=\"aname\" maxlength=\"120\"></label><label>Relationship to the child<input name=\"arel\" maxlength=\"80\" placeholder=\"e.g. uncle, classmate, teacher\"></label></div>\n    <label class=\"choice\"><input type=\"checkbox\" name=\"isStaff\"> This person works at or for the school (teacher, lecturer, guard, driver, vendor…)</label>\n    <label class=\"choice\" id=\"headBox\" hidden><input type=\"checkbox\" name=\"isHead\"> The concern is about the Head / Principal / Vice-Chancellor</label>\n    <div id=\"siloNote\" class=\"card notice small\" hidden>🔒 This report will be <b>sealed</b>. Only the Head and Proprietor (or only the Proprietor/Board if it is about the Head) can read it. Do not discuss it with colleagues or the staff member.</div>\n    <h3>Injuries (optional)</h3><p class=\"small muted\">Tap the body map where you saw marks. Do not undress or examine a child; record only what you saw.</p>\n    <div class=\"bodymap\">${BODY_SVG(\"front\")}${BODY_SVG(\"back\")}</div><ul id=\"marks\" class=\"small\"></ul>\n    <label>Photos of the scene or injuries already visible (optional; never photograph intimate areas)<input type=\"file\" accept=\"image/*\" capture=\"environment\" id=\"ph\" multiple></label><div id=\"thumbs\" class=\"thumbs\"></div>\n    <label>What have you done so far?<textarea name=\"actions\" rows=\"2\" maxlength=\"2000\"></textarea></label>\n    <button class=\"btn btn-primary btn-lg\">Submit report</button> <span id=\"rm\" class=\"small\"></span>\n  </form>`;\n  const f = $(\"#rf\");\n  f.category.onchange = () => { const c = M.categories[f.category.value]; const g = c && M.guidance[c.guidance]; $(\"#guide\").hidden = !g; if (g) $(\"#guide\").innerHTML = `<b>Before you write:</b><ul>${g.map(x => `<li>${esc(x)}</li>`).join(\"\")}</ul>`; if (c?.silo) { f.isStaff.checked = true; siloUpd(); } };\n  $$(\"input[name=danger]\", f).forEach(r => r.onchange = () => { $(\"#dangerBox\").hidden = f.danger.value !== \"1\"; });\n  const siloUpd = () => { $(\"#headBox\").hidden = !f.isStaff.checked; $(\"#siloNote\").hidden = !f.isStaff.checked; };\n  f.isStaff.onchange = siloUpd;\n  $$(\".body-svg\", f).forEach(svg => svg.onclick = e => {\n    const r = svg.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * 100), y = Math.round((e.clientY - r.top) / r.height * 220);\n    const note = prompt(\"What did you see here? (e.g. bruise 3 cm, burn, cut)\"); if (note === null) return;\n    marks.push({ side: svg.dataset.side, x, y, note }); const dot = document.createElementNS(\"http://www.w3.org/2000/svg\", \"circle\");\n    dot.setAttribute(\"cx\", x); dot.setAttribute(\"cy\", y); dot.setAttribute(\"r\", 3.5); dot.setAttribute(\"class\", \"mark\"); svg.append(dot);\n    $(\"#marks\").innerHTML = marks.map((m, i) => `<li>${i + 1}. ${m.side}: ${esc(m.note)}</li>`).join(\"\");\n  });\n  $(\"#ph\").onchange = async e => { for (const file of [...e.target.files].slice(0, 6 - photos.length)) { const d = await shrink(file); photos.push({ mime: \"image/jpeg\", data: d }); $(\"#thumbs\").insertAdjacentHTML(\"beforeend\", `<img src=\"${d}\" alt=\"\">`); } e.target.value = \"\"; };\n  f.onsubmit = async e => {\n    e.preventDefault(); const b = f.querySelector(\"button[class*=btn-primary]\"); busy(b, true, \"Sending…\");\n    const body = { clientId: crypto.randomUUID(), category: f.category.value, danger: f.danger.value === \"1\", ageBand: f.ageBand.value,\n      child: { name: f.cname.value, class: f.cclass.value, sex: f.csex.value, sen: f.csen.value }, what: f.what.value, words: f.words.value, when: f.when.value, where: f.where.value, witnesses: f.witnesses.value,\n      alleged: { name: f.aname.value, relation: f.arel.value, isStaff: f.isStaff.checked, isHead: f.isHead.checked }, actions: f.actions.value, bodymap: marks, photos, reporter: { name: ME.user.name, role: ME.user.role } };\n    const done = (msg, ref) => { el.innerHTML = `<div class=\"card narrow\"><h2>✓ ${esc(msg)}</h2>${ref ? `<p>Reference <b>${esc(ref)}</b></p>` : \"\"}<p>Thank you. Do not discuss this with others. The Child Protection Officer${body.alleged.isStaff ? \" / Head\" : \"\"} will act on it.</p><p><a class=\"btn\" href=\"#/\">Home</a> <a class=\"btn\" href=\"#/report\">Report another</a></p></div>`; };\n    if (!navigator.onLine) { await outbox.queue({ path: \"/cases\", body: { ...body, offline: true }, label: META.categories[body.category]?.label }); return done(\"Saved on this phone; it will be sent automatically when you are online\"); }\n    try { const r = await api(\"POST\", \"/cases\", body); done(\"Report sent\", r.ref); }\n    catch (err) { if (err.status && err.status < 500) { $(\"#rm\").textContent = err.message; busy(b, false, \"Submit report\"); } else { await outbox.queue({ path: \"/cases\", body: { ...body, offline: true }, label: META.categories[body.category]?.label }); done(\"Saved on this phone; it will be sent when the connection is better\"); } }\n  };\n}\nfunction shrink(file, max = 1280) {\n  return new Promise(res => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement(\"canvas\"); c.width = img.width * s; c.height = img.height * s; c.getContext(\"2d\").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); res(c.toDataURL(\"image/jpeg\", 0.7)); }; img.src = URL.createObjectURL(file); });\n}\n\n// ---------------------------------------------------------------- cases\nasync function cases(el) {\n  const M = await meta(); const st = new URLSearchParams(location.hash.split(\"?\")[1] || \"\").get(\"status\") || \"\";\n  const r = await api(\"GET\", `/cases${st ? `?status=${st}` : \"\"}`);\n  el.innerHTML = `<h1>Cases</h1><p class=\"row small\">${[[\"\", \"Open\"], [\"new\", \"New\"], [\"triaged\", \"Triaged\"], [\"referred\", \"Referred\"], [\"monitoring\", \"Monitoring\"], [\"closed\", \"Closed\"]].map(([k, l]) => `<a class=\"pill ${k === st ? \"on\" : \"\"}\" href=\"#/cases${k ? `?status=${k}` : \"\"}\">${l}</a>`).join(\"\")}</p>\n  ${r.cases.length ? `<table class=\"tbl cases\"><tr><th>Ref</th><th>Concern</th><th>Level</th><th>Status</th><th>Opened</th><th>Response due</th></tr>${r.cases.map(c => `<tr data-id=\"${c.id}\" class=\"${c.overdue ? \"overdue\" : \"\"}\">\n    <td><a href=\"#/case/${c.id}\">${esc(c.ref)}</a>${c.silo ? ' <span class=\"badge seal\">🔒 sealed</span>' : \"\"}${c.danger ? ' <span class=\"badge t4\">danger</span>' : \"\"}</td><td>${esc(M.categories[c.category]?.label || c.category)}<br><span class=\"muted small\">${esc(c.channel)} · ${esc(c.age_band)}</span></td>\n    <td><span class=\"badge ${TIER_CLS[c.tier]}\">${c.tier} · ${esc(M.tiers[c.tier].label)}</span></td><td>${STATUS[c.status]}</td><td>${fmt(c.created_at)}</td><td>${c.first_action_at ? \"✓ actioned\" : `${c.overdue ? \"⚠ \" : \"\"}${fmt(c.sla_due)}`}</td></tr>`).join(\"\")}</table>` : `<p class=\"muted\">No cases here.</p>`}`;\n}\nasync function askBasis() {\n  const M = await meta();\n  if (BASIS) return BASIS;\n  return new Promise(res => {\n    const d = document.createElement(\"dialog\"); d.innerHTML = `<form method=\"dialog\"><h3>Why are you opening this record?</h3><p class=\"small muted\">Required by the Nigeria Data Protection Act 2023. Your choice is written to the audit log.</p>\n      ${Object.entries(M.bases).map(([k, v], i) => `<label class=\"choice\"><input type=\"radio\" name=\"b\" value=\"${k}\" ${i === 1 ? \"checked\" : \"\"}> ${esc(v)}</label>`).join(\"\")}\n      <label class=\"choice small\"><input type=\"checkbox\" name=\"keep\" checked> Use this for the rest of this session</label><menu><button value=\"cancel\" class=\"btn\">Cancel</button><button value=\"ok\" class=\"btn btn-primary\">Open</button></menu></form>`;\n    document.body.append(d); d.showModal();\n    d.onclose = () => { const f = d.querySelector(\"form\"); const v = d.returnValue === \"ok\" ? f.b.value : null; if (v && f.keep.checked) BASIS = v; d.remove(); res(v); };\n  });\n}\nasync function caseView(el, id) {\n  const M = await meta(); const basis = await askBasis(); if (!basis) { location.hash = \"#/cases\"; return; }\n  const { case: c } = await api(\"GET\", `/cases/${id}?basis=${basis}`);\n  const b = c.body || {}, R = c.routing;\n  el.innerHTML = `<p><a href=\"#/cases\">← Cases</a></p>\n  <h1>${esc(c.ref)} ${c.silo ? '<span class=\"badge seal\">🔒 sealed: allegation involving staff</span>' : \"\"}</h1>\n  <p class=\"muted\">${esc(M.categories[c.category]?.label)} · via ${esc(c.channel)} · opened ${fmt(c.created_at)} · ${esc(c.inst.name)}</p>\n  ${c.danger ? `<div class=\"card err\"><b>Reported as immediate danger.</b> Confirm 112/police/NSCDC were called and the child is safe.</div>` : \"\"}\n  <div class=\"cols\"><div>\n    <div class=\"card\"><h3>Triage</h3><form id=\"tri\" class=\"grid2\">\n      <label>Category<select name=\"category\">${Object.entries(M.categories).map(([k, x]) => `<option value=\"${k}\" ${k === c.category ? \"selected\" : \"\"}>${esc(x.label)}</option>`).join(\"\")}</select></label>\n      <label>Level<select name=\"tier\">${Object.entries(M.tiers).map(([k, x]) => `<option value=\"${k}\" ${+k === c.tier ? \"selected\" : \"\"}>${k}: ${esc(x.label)}</option>`).join(\"\")}</select></label>\n      <label>Status<select name=\"status\">${Object.entries(STATUS).map(([k, l]) => `<option value=\"${k}\" ${k === c.status ? \"selected\" : \"\"}>${l}</option>`).join(\"\")}</select></label>\n      <label>Age band<select name=\"ageBand\">${[\"under5\", \"5-11\", \"12-17\", \"18+\", \"unknown\"].map(a => `<option ${a === c.age_band ? \"selected\" : \"\"}>${a}</option>`).join(\"\")}</select></label>\n      <label class=\"span2\">Reason for decision (recorded)<input name=\"reason\" maxlength=\"2000\" required></label>\n      <label class=\"span2\" id=\"oc\" hidden>Outcome (required to close)<textarea name=\"outcome\" rows=\"2\"></textarea></label>\n      <button class=\"btn btn-primary\">Save decision</button><span id=\"tm\" class=\"small\"></span></form>\n      <p class=\"small muted\">${esc(M.tiers[c.tier].desc)}</p></div>\n    <div class=\"card\"><h3>What was reported</h3>\n      <dl class=\"dl\"><dt>Child</dt><dd>${esc(b.child?.name || \"–\")} ${b.child?.class ? `· ${esc(b.child.class)}` : \"\"} ${b.child?.sex ? `· ${esc(b.child.sex)}` : \"\"} ${b.child?.sen ? `· ${esc(b.child.sen)}` : \"\"}</dd>\n      <dt>What happened</dt><dd class=\"pre\">${esc(b.what)}</dd>${b.words ? `<dt>Exact words</dt><dd class=\"pre quote\">“${esc(b.words)}”</dd>` : \"\"}\n      <dt>When / where</dt><dd>${esc(b.when || \"–\")} · ${esc(b.where || \"–\")}</dd>${b.witnesses ? `<dt>Witnesses</dt><dd>${esc(b.witnesses)}</dd>` : \"\"}\n      ${b.alleged?.name || b.alleged?.relation ? `<dt>Person causing concern</dt><dd>${esc(b.alleged.name)} ${b.alleged.relation ? `(${esc(b.alleged.relation)})` : \"\"} ${b.alleged.isStaff ? \"· staff\" : \"\"}</dd>` : \"\"}\n      ${b.actions ? `<dt>Action already taken</dt><dd>${esc(b.actions)}</dd>` : \"\"}\n      <dt>Reported by</dt><dd>${c.reporter ? `${esc(c.reporter.name || c.reporter.email)} (${esc(c.reporter.role)})` : c.channel === \"speakup\" || c.channel === \"ussd\" || c.channel === \"whatsapp\" ? `Anonymous (${esc(c.channel)})${b.reporter?.name ? ` · gave name: ${esc(b.reporter.name)}` : \"\"} · ${esc(b.reporter?.role || \"\")}` : \"–\"}</dd></dl>\n      ${b.bodymap?.length ? `<div class=\"bodymap small\">${[\"front\", \"back\"].map(s => BODY_SVG(s).replace(\"</svg>\", b.bodymap.filter(m => m.side === s).map(m => `<circle class=\"mark\" cx=\"${m.x}\" cy=\"${m.y}\" r=\"3.5\"/>`).join(\"\") + \"</svg>\")).join(\"\")}</div><ul class=\"small\">${b.bodymap.map((m, i) => `<li>${i + 1}. ${esc(m.side)}: ${esc(m.note)}</li>`).join(\"\")}</ul>` : \"\"}\n      ${c.files.length ? `<p>${c.files.map(f => `<button class=\"btn btn-sm\" data-file=\"${f.id}\">View photo</button>`).join(\" \")}</p><div id=\"photo\"></div>` : \"\"}</div>\n    <div class=\"card\"><h3>Chronology</h3><div class=\"timeline\">${c.notes.map(n => `<div class=\"tl ${n.kind}\"><span class=\"muted small\">${fmt(n.at)} · ${esc(n.author)} · ${esc({ msg_in: \"message from reporter\", msg_out: \"message to reporter\", reporter_info: \"added by reporter\", parent_contact: \"parent/guardian contact\" }[n.kind] || n.kind)}</span><p class=\"pre\">${esc(n.text)}</p>${n.changes ? `<p class=\"small muted\">${esc(JSON.stringify(n.changes))}</p>` : \"\"}</div>`).join(\"\") || '<p class=\"muted\">Nothing yet.</p>'}</div>\n      <form id=\"nf\"><label>Add to the record<textarea name=\"text\" rows=\"3\" required></textarea></label><div class=\"row\"><select name=\"kind\"><option value=\"note\">Note</option><option value=\"action\">Action taken</option><option value=\"parent_contact\">Parent/guardian contact</option><option value=\"meeting\">Meeting / case conference</option>${[\"speakup\", \"ussd\", \"whatsapp\"].includes(c.channel) && !c.reporter ? '<option value=\"msg_out\">Message to the anonymous reporter</option>' : \"\"}</select><button class=\"btn\">Add</button></div></form></div>\n  </div><div>\n    <div class=\"card route\"><h3>Where to refer (${esc(R.state)})</h3>\n      ${R.steps.map(s => `<p class=\"step\">${esc(s)}</p>`).join(\"\")}\n      <h4>Law that applies</h4><ul class=\"small\">${R.laws.map(l => `<li>${esc(l)}</li>`).join(\"\")}</ul>\n      ${R.agencies.map(a => `<div class=\"agency\"><b>${esc(a.name)}</b><p class=\"small muted\">${esc(a.role)}</p>${a.contacts.length ? a.contacts.map(x => `<p class=\"small\">${x.verified ? \"✅\" : \"⚠️ unverified\"} ${esc(x.name)} ${x.phone ? `· <a href=\"tel:${esc(x.phone.split(\"·\")[0].replace(/[^\\d+]/g, \"\"))}\">${esc(x.phone)}</a>` : \"\"} ${x.email ? `· ${esc(x.email)}` : \"\"}</p>`).join(\"\") : `<p class=\"small err\">No local contact yet. <a href=\"#/directory\">Add one</a>.</p>`}\n        <button class=\"btn btn-sm\" data-ref=\"${a.type}\">Record referral</button> <button class=\"btn btn-sm\" data-packet=\"${a.type}\">Referral packet</button></div>`).join(\"\")}\n      <p class=\"small\">Always: emergency <a href=\"tel:112\">112</a> · NAPTIP 627 · NSCDC 199</p></div>\n    <div class=\"card\"><h3>Referrals made</h3>${c.referrals.length ? c.referrals.map(r => `<div class=\"ref\"><b>${esc(M.agencies[r.agency]?.name || r.agency)}</b><p class=\"small\">${fmt(r.sent_at)} by ${esc(r.method)}${r.spokeTo ? ` · spoke to ${esc(r.spokeTo)}` : \"\"}${r.reference ? ` · ref ${esc(r.reference)}` : \"\"}</p>${r.advice ? `<p class=\"small pre\">${esc(r.advice)}</p>` : \"\"}\n      <label class=\"small\">Outcome <select data-rout=\"${r.id}\">${[\"awaiting\", \"accepted\", \"advice_only\", \"declined\", \"closed\"].map(o => `<option ${o === r.outcome ? \"selected\" : \"\"}>${o}</option>`).join(\"\")}</select></label></div>`).join(\"\") : '<p class=\"muted small\">None yet.</p>'}</div>\n  </div></div>`;\n  const tri = $(\"#tri\");\n  tri.status.onchange = () => { $(\"#oc\").hidden = tri.status.value !== \"closed\"; };\n  tri.onsubmit = async e => { e.preventDefault(); try { await api(\"PUT\", `/cases/${id}`, { category: tri.category.value, tier: +tri.tier.value, status: tri.status.value, ageBand: tri.ageBand.value, reason: tri.reason.value, outcome: tri.outcome.value, basis }); toast(\"Saved\", \"good\"); caseView(el, id); } catch (err) { $(\"#tm\").textContent = err.message; } };\n  $(\"#nf\").onsubmit = async e => { e.preventDefault(); await api(\"POST\", `/cases/${id}/notes`, { kind: e.target.kind.value, text: e.target.text.value }); caseView(el, id); };\n  $$(\"[data-file]\").forEach(btn => btn.onclick = async () => { const f = await api(\"GET\", `/files/${btn.dataset.file}`); $(\"#photo\").innerHTML = `<img src=\"${esc(f.data)}\" class=\"evidence\" alt=\"evidence\">`; });\n  $$(\"[data-rout]\").forEach(s => s.onchange = async () => { await api(\"PUT\", `/referrals/${s.dataset.rout}`, { outcome: s.value }); toast(\"Updated\", \"good\"); });\n  $$(\"[data-ref]\").forEach(btn => btn.onclick = () => referralForm(c, btn.dataset.ref, () => caseView(el, id)));\n  $$(\"[data-packet]\").forEach(btn => btn.onclick = () => packet(c, btn.dataset.packet, basis));\n}\nfunction referralForm(c, agency, done) {\n  const d = document.createElement(\"dialog\");\n  d.innerHTML = `<form><h3>Record referral: ${esc(META.agencies[agency].name)}</h3>\n    <label>How<select name=\"method\"><option value=\"phone\">Phone</option><option value=\"in_person\">In person</option><option value=\"email\">Email</option><option value=\"letter\">Letter / packet delivered</option><option value=\"whatsapp\">Official WhatsApp line</option></select></label>\n    <label>Date and time<input type=\"datetime-local\" name=\"sentAt\" required value=\"${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)}\"></label>\n    <label>Contact used (number/office)<input name=\"contact\"></label><label>Name of person you spoke to<input name=\"spokeTo\"></label><label>Their reference number<input name=\"reference\"></label>\n    <label>Advice or agreed action<textarea name=\"advice\" rows=\"3\"></textarea></label><menu><button type=\"button\" class=\"btn\" value=\"x\">Cancel</button><button class=\"btn btn-primary\">Save</button></menu></form>`;\n  document.body.append(d); d.showModal();\n  d.querySelector(\"[value=x]\").onclick = () => { d.close(); d.remove(); };\n  d.querySelector(\"form\").onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); await api(\"POST\", `/cases/${c.id}/referrals`, { agency, ...Object.fromEntries(f), sentAt: new Date(f.get(\"sentAt\")).toISOString() }); d.close(); d.remove(); toast(\"Referral recorded\", \"good\"); done(); };\n}\nasync function packet(c, agency, basis) {\n  await api(\"POST\", `/cases/${c.id}/packet`, { agency, basis });\n  const M = await meta(), b = c.body || {}, A = M.agencies[agency], R = c.routing;\n  const w = open(\"\", \"_blank\");\n  if (!w) return toast(\"Allow pop-ups to open the referral packet.\", \"err\");\n  w.document.write(`<!doctype html><html><head><meta charset=\"utf-8\"><title>Referral ${esc(c.ref)}</title><style>body{font:12pt/1.45 Georgia,serif;max-width:720px;margin:2rem auto;padding:0 1rem;color:#111}h1{font-size:16pt}h2{font-size:12.5pt;border-bottom:1px solid #999;margin-top:1.3em}.mark{border:2px solid #b00;color:#b00;padding:.3em .6em;font:bold 10pt sans-serif;display:inline-block}table{border-collapse:collapse;width:100%}td{border:1px solid #bbb;padding:.35em .5em;vertical-align:top}td:first-child{width:32%;background:#f4f4f4}.pre{white-space:pre-wrap}@media print{.np{display:none}}</style></head><body>\n    <p class=\"mark\">CONFIDENTIAL · SAFEGUARDING REFERRAL · DO NOT FORWARD OR COPY</p>\n    <h1>Safeguarding referral to: ${esc(A.name)}</h1>\n    <p>From <b>${esc(c.inst.name)}</b>, ${esc(R.state)}${c.inst.address ? `, ${esc(c.inst.address)}` : \"\"}${c.inst.phone ? ` · ${esc(c.inst.phone)}` : \"\"}<br>Referral by: ${esc(ME.user.name || ME.user.email)} (${esc(ME.user.roleLabel)}) · Date: ${day(new Date())} · School reference: ${esc(c.ref)}</p>\n    <h2>1. Child / young person</h2><table><tr><td>Name</td><td>${esc(b.child?.name || \"Not given\")}</td></tr><tr><td>Class / level</td><td>${esc(b.child?.class || \"\")}</td></tr><tr><td>Age band · sex</td><td>${esc(c.age_band)} · ${esc(b.child?.sex || \"\")}</td></tr><tr><td>Disability / needs</td><td>${esc(b.child?.sen || \"None recorded\")}</td></tr></table>\n    <h2>2. Concern</h2><table><tr><td>Type</td><td>${esc(M.categories[c.category].label)}</td></tr><tr><td>Level</td><td>${c.tier}: ${esc(M.tiers[c.tier].label)}</td></tr><tr><td>When / where</td><td>${esc(b.when || \"\")} · ${esc(b.where || \"\")}</td></tr><tr><td>What happened</td><td class=\"pre\">${esc(b.what)}</td></tr>${b.words ? `<tr><td>Child's exact words</td><td class=\"pre\">“${esc(b.words)}”</td></tr>` : \"\"}${b.bodymap?.length ? `<tr><td>Injuries seen</td><td>${b.bodymap.map(m => `${esc(m.side)}: ${esc(m.note)}`).join(\"<br>\")}</td></tr>` : \"\"}</table>\n    <h2>3. Person causing concern</h2><table><tr><td>Name / description</td><td>${esc(b.alleged?.name || \"Unknown\")}</td></tr><tr><td>Relationship</td><td>${esc(b.alleged?.relation || \"\")}${b.alleged?.isStaff ? \" (member of staff)\" : \"\"}</td></tr></table>\n    <h2>4. Action taken by the school</h2><p class=\"pre\">${esc(b.actions || \"\")}</p>${c.notes.filter(n => [\"action\", \"parent_contact\", \"meeting\"].includes(n.kind)).map(n => `<p>${day(n.at)}: ${esc(n.text)}</p>`).join(\"\")}\n    <h2>5. Legal basis</h2><ul>${R.laws.map(l => `<li>${esc(l)}</li>`).join(\"\")}</ul><p>Personal data is shared under the Nigeria Data Protection Act 2023 on the basis of: ${esc(M.bases[basis] || M.bases.legal)}. Share it only with people directly involved in protecting this child.</p>\n    <h2>6. Request</h2><p>Please acknowledge receipt, give a reference number, and advise the school of the next steps. School safeguarding contact: ${esc(ME.user.name || \"\")} · ${esc(ME.user.email)}</p>\n    <p style=\"margin-top:2.5em\">Signed: ____________________ &nbsp; Name: ${esc(ME.user.name || \"\")} &nbsp; Date: ${day(new Date())}</p>\n    <p class=\"np\"><button id=\"pp\">Print / save as PDF</button></p></body></html>`);\n  w.document.close();\n  w.document.getElementById(\"pp\").addEventListener(\"click\", () => w.print());\n}\n\n// ---------------------------------------------------------------- staff, CoC, learning\nasync function staff(el) {\n  const r = await api(\"GET\", \"/staff\");\n  const n = r.staff.length || 1, coc = r.staff.filter(s => s.coc).length, ready = r.staff.filter(s => s.ready).length;\n  const manage = can(\"cpo\", \"deputy_cpo\", \"head\", \"proprietor\");\n  el.innerHTML = `<h1>Staff &amp; training</h1>\n  <div class=\"kpis\"><div class=\"kpi\"><b>${r.staff.length}</b><span>Personnel</span></div><div class=\"kpi\"><b>${Math.round(100 * coc / n)}%</b><span>Signed Code of Conduct</span></div><div class=\"kpi\"><b>${Math.round(100 * ready / n)}%</b><span>Fully compliant</span></div><div class=\"kpi\"><b>${r.staff.filter(s => s.cpd?.certificates?.length).length}</b><span>CPD certified (teachercpd.bsoedu.org)</span></div></div>\n  <p class=\"small muted\">Required for everyone: Code of Conduct + ${r.required.map(c => esc(COURSES[c]?.title || c)).join(\", \")}. Staff without a phone or email can sign and learn on your device (kiosk).</p>\n  ${manage ? `<details class=\"card\"><summary><b>Add personnel</b> (teachers, guards, drivers, cooks, matrons, vendors, volunteers)</summary><form id=\"af\"><p class=\"small muted\">One per line: Name, job, email (optional)</p><textarea name=\"list\" rows=\"5\" placeholder=\"Musa Ibrahim, security&#10;Grace Okon, teacher, grace@school.ng\"></textarea><button class=\"btn\">Add</button></form></details>` : \"\"}\n  <table class=\"tbl\"><tr><th>Name</th><th>Job</th><th>Code of Conduct</th><th>Required courses</th><th>Assigned refreshers</th><th>CPD</th>${manage ? \"<th></th>\" : \"\"}</tr>\n  ${r.staff.map(s => `<tr class=\"${s.ready ? \"\" : \"todo\"}\"><td>${esc(s.name)}</td><td>${esc(s.job)}</td><td>${s.coc ? `✓ ${day(s.coc)}` : manage ? `<a class=\"btn btn-sm\" href=\"#/coc/${s.id}\">Sign now</a>` : \"–\"}</td>\n    <td>${s.missing.length ? s.missing.map(c => manage ? `<a class=\"pill\" href=\"#/learn/${c}/${s.id}\">${esc(COURSES[c]?.title || c)}</a>` : esc(COURSES[c]?.title || c)).join(\" \") : \"✓ all done\"}</td>\n    <td class=\"small\">${s.assigned.filter(a => !s.missing.includes(a.course)).map(a => manage ? `<a class=\"pill warn\" href=\"#/learn/${a.course}/${s.id}\">${esc(COURSES[a.course]?.title || a.course)}</a>` : esc(a.course)).join(\" \")}</td>\n    <td class=\"small\">${s.cpd?.certificates?.length ? s.cpd.certificates.map(x => esc(x.title || x.programmeId)).join(\", \") : \"–\"}</td>${manage ? `<td><button class=\"btn btn-sm ghost\" data-del=\"${s.id}\">Remove</button></td>` : \"\"}</tr>`).join(\"\")}</table>`;\n  const af = $(\"#af\"); if (af) af.onsubmit = async e => { e.preventDefault(); const staffL = e.target.list.value.split(\"\\n\").map(l => l.split(\",\").map(x => x.trim())).filter(x => x[0]).map(([name, job, email]) => ({ name, job, email })); await api(\"POST\", \"/staff\", { staff: staffL }); staff(el); };\n  $$(\"[data-del]\").forEach(b => b.onclick = async () => { if (confirm(\"Remove this person from the roster? Their past signatures stay in the record.\")) { await api(\"DELETE\", `/staff/${b.dataset.del}`); staff(el); } });\n}\nfunction coc(el, rosterId) {\n  const C = CODE_OF_CONDUCT;\n  el.innerHTML = `<div class=\"card narrow\"><h1>${esc(C.title)}</h1><p>${esc(C.intro)}</p>${C.sections.map(([h, items]) => `<h3>${esc(h)}</h3><ul>${items.map(i => `<li>${esc(i)}</li>`).join(\"\")}</ul>`).join(\"\")}\n    <form id=\"sf\"><label class=\"choice\"><input type=\"checkbox\" name=\"agree\" required> I have read (or had read to me) and understood this Code, and I agree to follow it.</label><label>Full name (signature)<input name=\"signedName\" required></label><button class=\"btn btn-primary\">Sign</button> <span id=\"sm\" class=\"small\"></span></form>\n    <p class=\"small muted\">Version ${COC_VERSION}. Signing on someone else's device is recorded with the name of the staff member who witnessed it.</p></div>`;\n  $(\"#sf\").onsubmit = async e => { e.preventDefault(); try { await api(\"POST\", \"/coc\", { rosterId, signedName: e.target.signedName.value, agree: e.target.agree.checked, version: COC_VERSION }); toast(\"Signed\", \"good\"); location.hash = can(\"staff\", \"security\") ? \"#/\" : \"#/staff\"; } catch (err) { $(\"#sm\").textContent = err.message; } };\n}\nfunction learn(el, course, rosterId) {\n  rosterId = rosterId || ME.rosterId;\n  if (!course) { el.innerHTML = `<h1>5-minute courses</h1><p class=\"muted\">Short refreshers for all school personnel. Full CPD courses with TRCN credits are on <a href=\"https://teachercpd.bsoedu.org\" target=\"_blank\" rel=\"noopener\">teachercpd.bsoedu.org</a>.</p><div class=\"grid3\">${Object.entries(COURSES).map(([k, c]) => `<a class=\"card link\" href=\"#/learn/${k}\"><h3>${esc(c.title)}</h3><p class=\"muted small\">${c.mins} min · ${c.cards.length} cards · 3 questions</p></a>`).join(\"\")}</div>`; return; }\n  const C = COURSES[course]; if (!C) throw new Error(\"Course not found\");\n  let i = 0;\n  const card = () => {\n    if (i < C.cards.length) { el.innerHTML = `<div class=\"card narrow\"><p class=\"muted small\">${esc(C.title)} · ${i + 1}/${C.cards.length}</p><p class=\"lesson\">${esc(C.cards[i])}</p><button class=\"btn btn-primary\" id=\"nx\">Next</button></div>`; $(\"#nx\").onclick = () => { i++; card(); }; return; }\n    el.innerHTML = `<div class=\"card narrow\"><h2>Check</h2><form id=\"qf\">${C.quiz.map((q, n) => `<fieldset><legend>${n + 1}. ${esc(q.prompt)}</legend>${q.options.map((o, k) => `<label class=\"choice\"><input type=\"radio\" name=\"q${n}\" value=\"${k}\" required> ${esc(o)}</label>`).join(\"\")}</fieldset>`).join(\"\")}<button class=\"btn btn-primary\">Finish</button></form><div id=\"res\"></div></div>`;\n    $(\"#qf\").onsubmit = async e => {\n      e.preventDefault(); const score = C.quiz.filter((q, n) => +e.target[`q${n}`].value === q.answer).length;\n      const fb = C.quiz.map((q, n) => `<p class=\"small\">${+e.target[`q${n}`].value === q.answer ? \"✓\" : \"✗\"} ${esc(q.prompt)} <b>${esc(q.options[q.answer])}</b></p>`).join(\"\");\n      let saved = \"\"; if (rosterId && score >= 2) { try { await api(\"POST\", \"/learning\", { rosterId, course, score }); saved = \" Recorded.\"; } catch (err) { saved = ` (${esc(err.message)})`; } }\n      $(\"#res\").innerHTML = `<h3>${score}/3 ${score >= 2 ? \"· passed\" : \"· please try again\"}</h3>${fb}<p>${saved}</p><p><a class=\"btn\" href=\"#/learn/${course}${rosterId && rosterId !== ME.rosterId ? `/${rosterId}` : \"\"}\">Again</a> <a class=\"btn\" href=\"${can(\"staff\", \"security\") ? \"#/learn\" : \"#/staff\"}\">Done</a></p>`;\n    };\n  };\n  card();\n}\n\n// ---------------------------------------------------------------- visitors, safety checklist, directory\nasync function visitors(el) {\n  const today = new Date().toISOString().slice(0, 10);\n  const r = await api(\"GET\", `/visitors?day=${today}`);\n  const logger = can(\"security\", \"cpo\", \"deputy_cpo\", \"head\", \"proprietor\");\n  el.innerHTML = `<h1>Visitor &amp; gate log</h1><p class=\"muted small\">Required by the National Policy on Safety, Security and Violence-Free Schools. Visitors are badged and escorted; children are released only to authorised adults. Records are kept for 12 months.</p>\n  ${logger ? `<form id=\"vf\" class=\"card grid2\"><label>Visitor name<input name=\"name\" required></label><label>Phone<input name=\"phone\" inputmode=\"tel\"></label><label>Organisation<input name=\"org\"></label><label>Purpose<input name=\"purpose\"></label><label>Visiting / host<input name=\"host\"></label><label>Badge no.<input name=\"badge\"></label><label class=\"choice\"><input type=\"checkbox\" name=\"idChecked\"> ID checked</label><button class=\"btn btn-primary\">Sign in visitor</button></form>` : \"\"}\n  <table class=\"tbl\"><tr><th>In</th><th>Name</th><th>Purpose / host</th><th>Badge</th><th>ID</th><th>Out</th></tr>${r.visitors.map(v => `<tr><td>${new Date(v.in_at).toLocaleTimeString(\"en-GB\", { hour: \"2-digit\", minute: \"2-digit\" })}</td><td>${esc(v.name)}${v.org ? `<br><span class=\"small muted\">${esc(v.org)}</span>` : \"\"}</td><td>${esc(v.purpose)}${v.host ? ` · ${esc(v.host)}` : \"\"}</td><td>${esc(v.badge || \"\")}</td><td>${v.id_checked ? \"✓\" : \"⚠\"}</td><td>${v.out_at ? new Date(v.out_at).toLocaleTimeString(\"en-GB\", { hour: \"2-digit\", minute: \"2-digit\" }) : logger ? `<button class=\"btn btn-sm\" data-out=\"${v.id}\">Sign out</button>` : \"on site\"}</td></tr>`).join(\"\") || '<tr><td colspan=\"6\" class=\"muted\">No visitors today.</td></tr>'}</table>`;\n  const vf = $(\"#vf\"); if (vf) vf.onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await api(\"POST\", \"/visitors\", { ...f, idChecked: !!f.idChecked }); visitors(el); };\n  $$(\"[data-out]\").forEach(b => b.onclick = async () => { await api(\"POST\", `/visitors/${b.dataset.out}/out`); visitors(el); });\n}\nasync function safety(el) {\n  const r = await api(\"GET\", \"/checklist\"); const edit = can(\"cpo\", \"deputy_cpo\", \"head\", \"proprietor\", \"committee\");\n  const done = r.items.filter(i => i.status === \"done\").length;\n  el.innerHTML = `<h1>School safety checklist</h1><p class=\"muted\">${done} of ${r.items.length} in place. Aligned with the National Policy on Safety, Security and Violence-Free Schools. Shown in the inspection dossier.</p>\n  <table class=\"tbl\">${r.items.map(i => `<tr><td>${esc(i.label)}${i.updated_at ? `<br><span class=\"small muted\">${esc(i.updated_by)} · ${day(i.updated_at)}</span>` : \"\"}</td><td>${edit ? `<select data-item=\"${i.key}\">${[[\"not_started\", \"Not started\"], [\"in_progress\", \"In progress\"], [\"done\", \"Done\"]].map(([k, l]) => `<option value=\"${k}\" ${k === i.status ? \"selected\" : \"\"}>${l}</option>`).join(\"\")}</select>` : i.status}</td>\n    <td>${edit ? `<input data-ev=\"${i.key}\" value=\"${esc(i.evidence || \"\")}\" placeholder=\"Evidence (e.g. minutes dated…)\">` : esc(i.evidence || \"\")}</td></tr>`).join(\"\")}</table>`;\n  $$(\"[data-item]\").forEach(s => { const save = () => api(\"PUT\", \"/checklist\", { item: s.dataset.item, status: s.value, evidence: $(`[data-ev=\"${s.dataset.item}\"]`).value }).then(() => toast(\"Saved\", \"good\")); s.onchange = save; $(`[data-ev=\"${s.dataset.item}\"]`).onchange = save; });\n}\nasync function directory(el) {\n  const r = await api(\"GET\", \"/directory\"); const M = await meta();\n  const groups = Object.keys(r.agencies).map(k => [k, r.entries.filter(e => e.agency === k)]);\n  el.innerHTML = `<h1>Referral directory: ${esc(r.state)}</h1>\n  <div class=\"card notice small\">Contacts marked ⚠️ come from public sources and have <b>not been checked</b>. Phone each one, then click <b>Verify</b> (you can correct the details). Check every contact at least once a term, before you need it in an emergency.</div>\n  ${groups.map(([k, list]) => `<div class=\"card\"><h3>${esc(r.agencies[k].name)}</h3><p class=\"small muted\">${esc(r.agencies[k].role)}</p>\n    ${list.map(e => `<div class=\"dir\"><p>${e.verified ? `✅ <span class=\"small muted\">verified by ${esc(e.verified_by)} ${day(e.verified_at)}</span>` : \"⚠️ <span class=\\\"small muted\\\">unverified</span>\"} <b>${esc(e.name)}</b>${e.phone ? ` · ${esc(e.phone)}` : \"\"}${e.email ? ` · ${esc(e.email)}` : \"\"}${e.web ? ` · <a href=\"${esc(e.web)}\" target=\"_blank\" rel=\"noopener\">website</a>` : \"\"}${e.source && e.source.startsWith(\"http\") ? ` · <a class=\"small\" href=\"${esc(e.source)}\" target=\"_blank\" rel=\"noopener\">source</a>` : \"\"}</p>\n      <button class=\"btn btn-sm\" data-edit='${esc(JSON.stringify({ id: e.id, agency: e.agency, name: e.name, phone: e.phone || \"\", email: e.email || \"\", address: e.address || \"\", web: e.web || \"\" }))}'>${e.verified ? \"Edit\" : \"Verify / correct\"}</button></div>`).join(\"\") || '<p class=\"small err\">No contact yet.</p>'}\n    <button class=\"btn btn-sm\" data-add=\"${k}\">+ Add a local contact</button></div>`).join(\"\")}`;\n  const form = (d) => {\n    const dlg = document.createElement(\"dialog\");\n    dlg.innerHTML = `<form><h3>${esc(M.agencies[d.agency].name)}</h3><label>Name / office<input name=\"name\" required value=\"${esc(d.name || \"\")}\"></label><label>Phone<input name=\"phone\" value=\"${esc(d.phone || \"\")}\"></label><label>Email<input name=\"email\" value=\"${esc(d.email || \"\")}\"></label><label>Address<input name=\"address\" value=\"${esc(d.address || \"\")}\"></label><label>Notes<input name=\"notes\"></label>\n      <label class=\"choice\"><input type=\"checkbox\" name=\"verified\"> I have phoned or visited and confirmed these details today</label><menu><button type=\"button\" class=\"btn\" value=\"x\">Cancel</button><button class=\"btn btn-primary\">Save</button></menu></form>`;\n    document.body.append(dlg); dlg.showModal();\n    dlg.querySelector(\"[value=x]\").onclick = () => { dlg.close(); dlg.remove(); };\n    dlg.querySelector(\"form\").onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await api(\"POST\", \"/directory\", { ...d, ...f, verified: !!f.verified }); dlg.close(); dlg.remove(); directory(el); };\n  };\n  $$(\"[data-edit]\").forEach(b => b.onclick = () => form(JSON.parse(b.dataset.edit)));\n  $$(\"[data-add]\").forEach(b => b.onclick = () => form({ agency: b.dataset.add }));\n}\n\n// ---------------------------------------------------------------- dossier (Loop 4)\nasync function dossier(el) {\n  const d = await api(\"GET\", \"/dossier\"); const M = await meta();\n  const cat = d.stats.byCat.sort((a, b) => b.n - a.n), tot = cat.reduce((a, b) => a + b.n, 0);\n  el.innerHTML = `<div class=\"np row\"><button class=\"btn btn-primary\" data-print>Print / save as PDF</button></div>\n  <article class=\"dossier\"><h1>School Safety &amp; Safeguarding Compliance Dossier</h1>\n  <p><b>${esc(d.inst.name)}</b> · ${esc(d.inst.lga || \"\")} ${esc(d.inst.state)} · Level: ${esc(d.inst.tier)} · Generated ${fmt(d.generated)}</p>\n  <p class=\"small muted\">For the State Ministry of Education Quality Assurance, SUBEB, NSSEC, NBTE/NUC/NCCE. Contains no names of children or staff involved in cases.</p>\n  <h2>1. Safeguarding framework</h2><ul class=\"small\"><li>Child Rights law: ${esc(d.law.crl)}</li><li>Violence against persons law: ${esc(d.law.vapp)}</li><li>National Policy on Safety, Security and Violence-Free Schools</li><li>Nigeria Data Protection Act 2023</li></ul>\n  <h2>2. Safety checklist (${d.checklist.filter(c => c.status === \"done\").length}/${d.checklist.length})</h2><table class=\"tbl\">${d.checklist.map(c => `<tr><td>${c.status === \"done\" ? \"✅\" : c.status === \"in_progress\" ? \"🟡\" : \"⬜\"}</td><td>${esc(c.label)}</td><td class=\"small\">${esc(c.evidence || \"\")}</td></tr>`).join(\"\")}</table>\n  <h2>3. Personnel compliance</h2><table class=\"tbl\"><tr><td>Personnel on roster</td><td>${d.staff.total}</td></tr><tr><td>Signed Child Protection Code of Conduct</td><td>${d.staff.coc} (${d.staff.pct_coc}%)</td></tr><tr><td>Completed all required training</td><td>${d.staff.ready} (${d.staff.pct_ready}%)</td></tr><tr><td>Holding a CPD certificate (teachercpd.bsoedu.org)</td><td>${d.staff.cpd_certified}</td></tr></table>\n  <h2>4. Concerns (last 12 months)</h2><p>${tot} concerns recorded. Open now: ${d.stats.open}. First action within the response time: ${d.stats.sla.total ? Math.round(100 * (d.stats.sla.on_time || 0) / d.stats.sla.total) : 0}%. Overdue now: ${d.stats.sla.overdue || 0}.</p>\n  <table class=\"tbl\">${cat.map(c => `<tr><td>${esc(M.categories[c.category]?.label || c.category)}</td><td>${c.n}</td></tr>`).join(\"\")}</table>\n  <table class=\"tbl small\"><tr><th>Level</th>${[1, 2, 3, 4].map(k => `<th>${k}: ${esc(M.tiers[k].label)}</th>`).join(\"\")}</tr><tr><td>Count</td>${[1, 2, 3, 4].map(k => `<td>${d.stats.byTier.find(x => x.tier === k)?.n || 0}</td>`).join(\"\")}</tr></table>\n  <h2>5. External referrals</h2><table class=\"tbl\">${d.stats.refs.map(r => `<tr><td>${esc(M.agencies[r.agency]?.name || r.agency)}</td><td>${r.n} made</td><td>${r.accepted || 0} accepted</td></tr>`).join(\"\") || \"<tr><td>None</td></tr>\"}</table>\n  <h2>6. Prevention: patterns and refresher training</h2>${d.stats.patterns.map(p => `<p>${day(p.detected_at)}: ${esc(M.categories[p.category]?.label || p.category)} (${p.count} in 30 days) → refresher \"${esc(COURSES[p.course]?.title || p.course)}\" assigned to all staff.</p>`).join(\"\") || \"<p>No patterns detected.</p>\"}\n  <h2>7. Visitor management (90 days)</h2><p>${d.visitors.n || 0} visitors logged on ${d.visitors.days || 0} days.</p>\n  <h2>8. Data protection</h2><p>Case records are encrypted (AES-256) and kept separate from other school systems; every access is logged with its NDPA lawful basis in a tamper-evident audit log.</p>${d.breaches.length ? `<table class=\"tbl\">${d.breaches.map(b => `<tr><td>${day(b.detected_at)}</td><td>${esc(b.kind)}</td><td>${esc(b.status)}</td><td>${b.notified_ndpc_at ? `NDPC notified ${day(b.notified_ndpc_at)}` : \"\"}</td></tr>`).join(\"\")}</table>` : \"<p>No data incidents recorded.</p>\"}\n  <p style=\"margin-top:2em\">Certified by Head/Principal: ____________________ Date: __________</p></article>`;\n}\n\n// ---------------------------------------------------------------- data protection (breaches + audit)\nasync function dataProtection(el) {\n  const isMgr = can(\"head\", \"proprietor\", \"cpo\");\n  const [br, au, chain] = await Promise.all([isMgr ? api(\"GET\", \"/breaches\") : { breaches: [] }, can(\"head\", \"proprietor\", \"auditor\") ? api(\"GET\", \"/audit?n=150\") : { audit: [] }, can(\"head\", \"proprietor\", \"auditor\") ? api(\"GET\", \"/audit/verify\") : null]);\n  el.innerHTML = `<h1>Data protection (NDPA 2023)</h1>\n  ${isMgr ? `<div class=\"card\"><h3>Breaches and incidents</h3><p class=\"small muted\">SafeGuard flags unusual activity automatically. If personal data was exposed and there is a risk to people, notify the NDPC within 72 hours of becoming aware (NDPA s.40), through <a href=\"https://services.ndpc.gov.ng/breach\" target=\"_blank\" rel=\"noopener\">the NDPC breach portal</a> (check the current link with the NDPC). Tell affected people without delay where the risk is high.</p>\n    ${br.breaches.map(b => { const left = Math.round((Date.parse(b.deadline) - Date.now()) / 3600000); return `<div class=\"breach ${b.status}\"><p><b>${esc(b.detail)}</b><br><span class=\"small\">Detected ${fmt(b.detected_at)} · status: ${esc(b.status)} ${[\"suspected\", \"contained\"].includes(b.status) ? `· <b class=\"${left < 24 ? \"err\" : \"\"}\">${left > 0 ? `${left} h left to notify NDPC if reportable` : \"72-hour window passed\"}</b>` : \"\"}${b.notified_ndpc_at ? ` · NDPC notified ${fmt(b.notified_ndpc_at)} ${esc(b.ndpc_ref || \"\")}` : \"\"}</span></p>\n      <form data-b=\"${b.id}\" class=\"row\"><select name=\"status\">${[\"suspected\", \"not_a_breach\", \"contained\", \"notified\", \"closed\"].map(s => `<option ${s === b.status ? \"selected\" : \"\"}>${s}</option>`).join(\"\")}</select><input name=\"ndpcRef\" placeholder=\"NDPC reference\" value=\"${esc(b.ndpc_ref || \"\")}\"><input name=\"notes\" placeholder=\"Assessment notes\" value=\"${esc(b.notes || \"\")}\"><button class=\"btn btn-sm\">Save</button></form></div>`; }).join(\"\") || '<p class=\"muted\">None.</p>'}\n    <form id=\"nb\" class=\"row\"><input name=\"detail\" placeholder=\"Report an incident (e.g. lost phone with a printed referral)\" required><button class=\"btn btn-sm\">Report incident</button></form></div>` : \"\"}\n  ${au.audit.length ? `<div class=\"card\"><h3>Audit log</h3><p class=\"small\">${chain?.ok ? `✅ Tamper check passed (${chain.entries} entries chained).` : `❌ The audit chain is broken at entry ${chain?.brokenAt}. Investigate immediately.`}</p><table class=\"tbl small\"><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Lawful basis</th></tr>${au.audit.map(a => `<tr><td>${fmt(a.at)}</td><td>${esc(a.actor)} <span class=\"muted\">${esc(a.role)}</span></td><td>${esc(a.action)}</td><td>${esc(a.target)}</td><td>${esc(META?.bases[a.basis] || a.basis)}</td></tr>`).join(\"\")}</table></div>` : \"\"}`;\n  $$(\"[data-b]\").forEach(f => f.onsubmit = async e => { e.preventDefault(); await api(\"POST\", \"/breaches\", { id: f.dataset.b, ...Object.fromEntries(new FormData(f)) }); toast(\"Saved\", \"good\"); dataProtection(el); });\n  const nb = $(\"#nb\"); if (nb) nb.onsubmit = async e => { e.preventDefault(); await api(\"POST\", \"/breaches\", { detail: e.target.detail.value }); dataProtection(el); };\n}\n\n// ---------------------------------------------------------------- settings, poster, platform\nasync function settings(el) {\n  const r = await api(\"GET\", \"/settings\"); const M = await meta(); const s = r.inst.settings || {};\n  const link = `${location.origin}${location.pathname}#/speakup/${r.inst.code}`;\n  el.innerHTML = `<h1>Settings</h1>\n  <div class=\"cols\"><div>\n    <form id=\"if\" class=\"card\"><h3>Institution</h3><label>Name<input name=\"name\" value=\"${esc(r.inst.name)}\"></label><label>LGA<input name=\"lga\" value=\"${esc(r.inst.lga || \"\")}\"></label><label>Address<input name=\"address\" value=\"${esc(r.inst.address || \"\")}\"></label><label>Phone<input name=\"phone\" value=\"${esc(r.inst.phone || \"\")}\"></label>\n      <label>WhatsApp numbers for urgent alerts (max 5, comma-separated; alerts carry only the reference)<input name=\"alerts\" value=\"${esc((s.alert_numbers || []).join(\", \"))}\"></label>\n      <fieldset><legend>Required courses for all personnel</legend>${Object.entries(COURSES).map(([k, c]) => `<label class=\"choice small\"><input type=\"checkbox\" name=\"rc\" value=\"${k}\" ${(s.required_courses || [\"recognise-respond\", \"code-of-conduct\", \"positive-discipline\"]).includes(k) ? \"checked\" : \"\"}> ${esc(c.title)}</label>`).join(\"\")}</fieldset><button class=\"btn btn-primary\">Save</button></form>\n    <div class=\"card\"><h3>People with access</h3><table class=\"tbl small\">${r.users.map(u => `<tr><td>${esc(u.name || \"\")}<br><span class=\"muted\">${esc(u.email)}</span></td><td>${esc(M.roles[u.role] || u.role)}</td><td>${u.active ? \"\" : \"disabled\"}</td><td>${u.last_login ? day(u.last_login) : \"never signed in\"}</td></tr>`).join(\"\")}</table>\n      <form id=\"uf\" class=\"grid2\"><label>Email<input name=\"email\" type=\"email\" required></label><label>Name<input name=\"name\"></label><label>Phone (for WhatsApp reporting)<input name=\"phone\"></label><label>Role<select name=\"role\">${Object.entries(M.roles).map(([k, v]) => `<option value=\"${k}\">${esc(v)}</option>`).join(\"\")}</select></label><label class=\"choice\"><input type=\"checkbox\" name=\"disable\"> Disable this user</label><button class=\"btn\">Add / update</button><span id=\"um\" class=\"small\"></span></form></div>\n  </div><div>\n    <div class=\"card poster\" id=\"poster\"><h2>Speak Up</h2><p>Is someone hurting you or a friend? Tell us safely. You do not have to give your name.</p><div id=\"qr\"></div><p class=\"small\">${esc(link)}</p>\n      <p><b>School code: ${esc(r.inst.code)}</b></p><p><b>Or WhatsApp +44 7514 327059</b><br><span class=\"small\">Send <b>SAFEGUARD</b>, then your school code</span></p><p class=\"small\"><b>Danger now: call 112</b></p></div>\n    <button class=\"btn\" data-print>Print poster</button>\n  </div></div>`;\n  try { new window.QRCode($(\"#qr\"), { text: link, width: 180, height: 180 }); } catch { $(\"#qr\").textContent = \"\"; }\n  $(\"#if\").onsubmit = async e => { e.preventDefault(); const f = e.target; await api(\"PUT\", \"/settings\", { name: f.name.value, lga: f.lga.value, address: f.address.value, phone: f.phone.value, alertNumbers: f.alerts.value.split(\",\").map(x => x.trim()).filter(Boolean), requiredCourses: $$(\"input[name=rc]:checked\", f).map(x => x.value) }); toast(\"Saved\", \"good\"); };\n  $(\"#uf\").onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); try { await api(\"POST\", \"/users\", { ...f, active: !f.disable }); settings(el); } catch (err) { $(\"#um\").textContent = err.message; } };\n}\nasync function platform(el) {\n  if (!ME?.user?.isAdmin) { el.innerHTML = `<p>Your account is not linked to a school yet. Ask your school's Head or Child Protection Officer to add you.</p>`; return; }\n  const r = await api(\"GET\", \"/platform/institutions\"); const M = await meta();\n  el.innerHTML = `<h1>Institutions</h1><p class=\"muted small\">Platform admins set up schools. They cannot open any school's case records.</p>\n  <form id=\"pf\" class=\"card grid2\"><label>Institution name<input name=\"name\" required></label><label>State<select name=\"state\">${Object.entries(M.states).map(([k, v]) => `<option value=\"${k}\">${esc(v)}</option>`).join(\"\")}</select></label><label>LGA<input name=\"lga\"></label>\n    <label>Level<select name=\"tier\"><option value=\"basic\">Basic (primary/JSS)</option><option value=\"senior\">Senior secondary</option><option value=\"tertiary\">Tertiary (polytechnic/college/university)</option><option value=\"mixed\">Mixed</option></select></label>\n    <label>Head / Principal / VC email<input name=\"headEmail\" type=\"email\" required></label><label>Head's name<input name=\"headName\"></label><label>Child Protection Officer email (optional)<input name=\"cpoEmail\" type=\"email\"></label><label>CPO name<input name=\"cpoName\"></label><button class=\"btn btn-primary\">Create</button><span id=\"pm\" class=\"small\"></span></form>\n  <table class=\"tbl\"><tr><th>Name</th><th>Code</th><th>State</th><th>Level</th><th>Users</th><th>Created</th><th></th></tr>${r.institutions.map(i => `<tr><td>${esc(i.name)}</td><td>${esc(i.code)}</td><td>${esc(M.states[i.state])}</td><td>${esc(i.tier)}</td><td>${i.users}</td><td>${day(i.created_at)}</td><td>${i.used ? \"\" : `<button class=\"btn btn-sm\" data-rmi=\"${esc(i.id)}\" data-n=\"${esc(i.name)} (${esc(i.code)})\">Remove</button>`}</td></tr>`).join(\"\")}</table><p class=\"muted small\">Remove appears only for a school nobody has used yet: no cases, staff, visitors or sign-ins.</p>`;\n  $(\"#pf\").onsubmit = async e => { e.preventDefault(); try { const x = await api(\"POST\", \"/platform/institutions\", Object.fromEntries(new FormData(e.target))); toast(`Created. Speak Up code ${x.code}`, \"good\"); platform(el); } catch (err) { $(\"#pm\").textContent = err.message; } };\n  $$(\"[data-rmi]\").forEach(b => b.onclick = async () => { if (!confirm(`Remove ${b.dataset.n}? It has never been used. This cannot be undone.`)) return; try { await api(\"DELETE\", `/platform/institutions/${b.dataset.rmi}`); toast(\"Removed\", \"good\"); platform(el); } catch (err) { toast(err.message, \"err\"); } });\n}\nfunction setup(el) {\n  el.innerHTML = `<div class=\"card narrow\"><h1>Setup: vault key</h1><p>SafeGuard encrypts every case with a secret key that only the Worker holds. Generate it here (it is made in <b>your</b> browser and never sent anywhere), copy it, and paste it into Cloudflare as the secret <code>VAULT_KEY</code>.</p>\n    <p class=\"err small\"><b>Keep a copy offline</b> (e.g. printed and sealed with the Proprietor). If the key is lost or changed, existing case records cannot be decrypted.</p>\n    <button class=\"btn btn-primary\" id=\"gen\">Generate key</button><pre id=\"key\" class=\"key\"></pre><button class=\"btn\" id=\"cp\" hidden>Copy</button>\n    <p class=\"small muted\">Also add AUTH_PEPPER (any long random text; use Generate again) as a secret.</p></div>`;\n  $(\"#gen\").onclick = () => { const k = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))); $(\"#key\").textContent = k; $(\"#cp\").hidden = false; };\n  $(\"#cp\").onclick = () => navigator.clipboard.writeText($(\"#key\").textContent).then(() => toast(\"Copied\", \"good\"));\n}\n\n// ---------------------------------------------------------------- start\n(async () => {\n  if (\"serviceWorker\" in navigator) navigator.serviceWorker.register(\"sw.js\").catch(() => {});\n  try { META = JSON.parse(localStorage.getItem(\"sg-meta\") || \"null\"); } catch {}\n  netPill();\n  await loadMe(); if (navigator.onLine) { meta().then(m => { if (m) try { localStorage.setItem(\"sg-meta\", JSON.stringify(m)); } catch {} }); }\n  await sync();\n  addEventListener(\"hashchange\", route); route();\n  document.addEventListener(\"click\", e => { if (e.target.closest(\"[data-print]\")) print(); });\n})();\n"}, "/assets/js/i18n.js": {"t": "text/javascript; charset=utf-8", "b": "// Learner-facing text (Speak Up and the reporting form) in English, Hausa, Yorùbá and Igbo.\n// Hausa/Yorùbá/Igbo are DRAFTS for review by native-speaker safeguarding experts before go-live.\nexport const LANGS = { en: \"English\", ha: \"Hausa\", yo: \"Yorùbá\", ig: \"Igbo\" };\nexport const T = {\n  en: {\n    su_title: \"Speak Up\", su_intro: \"Tell us safely if you, a friend or anyone at school is being hurt, bullied or treated badly. You do not have to give your name.\",\n    su_danger: \"In danger right now? Call 112.\", su_code: \"School code (on the poster)\", su_find: \"Continue\",\n    su_what_about: \"What is it about?\", su_is_danger: \"Is someone in danger right now?\", yes: \"Yes\", no: \"No\",\n    su_what: \"What happened? Where and when?\", su_what_hint: \"Write as much as you can. You can use initials instead of names.\",\n    su_who: \"Who is it about? (optional)\", su_age: \"Age of the person it happened to\", su_you: \"You are a…\", student: \"Student\", parent: \"Parent / guardian\", staff: \"Staff member\", other: \"Someone else\",\n    su_name_ok: \"I am happy to give my name (optional)\", su_name: \"Your name\", su_send: \"Send safely\",\n    su_sent: \"Thank you. Your report has reached the school's safeguarding team.\", su_keep: \"Keep these private. Use them to read replies and add more:\", su_code_l: \"Your code\", su_pin: \"Your PIN\",\n    su_check: \"Check a report\", su_check_btn: \"Open\", su_reply: \"Send a message\", su_status: \"Status\",\n    su_safe_note: \"Only the school's trained safeguarding team can read reports. If your report is about a staff member, it is sealed and only the Head or Proprietor can see it.\",\n    c_physical: \"Someone is hurting a child\", c_sexual: \"Sexual abuse or harassment\", c_bullying: \"Bullying (in person or online)\", c_staff: \"A teacher or staff member did something wrong\",\n    c_security: \"Danger, attack or a stranger at school\", c_neglect: \"A child is not being cared for\", c_mental: \"Someone may hurt themselves\", c_other: \"Something else\",\n    age_u: \"Don't know\", lang: \"Language\", offline_saved: \"No connection. Your report is saved on this phone and will be sent automatically when you are online.\"\n  },\n  ha: {\n    su_title: \"Fadi Gaskiya\", su_intro: \"Ka gaya mana cikin aminci idan kai, abokinka ko wani a makaranta ana cutar da shi, ana zaluntarsa ko ana masa mugunta. Ba dole ne ka bayar da sunanka ba.\",\n    su_danger: \"Kana cikin haɗari yanzu? Kira 112.\", su_code: \"Lambar makaranta (tana kan fosta)\", su_find: \"Ci gaba\",\n    su_what_about: \"Game da me ne?\", su_is_danger: \"Akwai wanda ke cikin haɗari yanzu?\", yes: \"Eh\", no: \"A'a\",\n    su_what: \"Me ya faru? A ina kuma yaushe?\", su_what_hint: \"Ka rubuta gwargwadon iyawarka. Za ka iya amfani da baƙaƙen farko maimakon sunaye.\",\n    su_who: \"Game da wa ne? (ba dole ba)\", su_age: \"Shekarun wanda abin ya faru da shi\", su_you: \"Kai ne…\", student: \"Ɗalibi\", parent: \"Iyaye / mai kula\", staff: \"Ma'aikaci\", other: \"Wani daban\",\n    su_name_ok: \"Ina son in bayar da sunana (ba dole ba)\", su_name: \"Sunanka\", su_send: \"Aika cikin aminci\",\n    su_sent: \"Mun gode. Rahotonka ya isa ga ƙungiyar kare yara ta makaranta.\", su_keep: \"Ka ajiye waɗannan a ɓoye. Ka yi amfani da su don karanta amsoshi da ƙara bayani:\", su_code_l: \"Lambarka\", su_pin: \"PIN ɗinka\",\n    su_check: \"Duba rahoto\", su_check_btn: \"Buɗe\", su_reply: \"Aika saƙo\", su_status: \"Matsayi\",\n    su_safe_note: \"Ƙungiyar kare yara da aka horar ce kaɗai ke karanta rahotanni. Idan rahotonka game da ma'aikaci ne, an rufe shi kuma Shugaban makaranta ko Mai makaranta ne kaɗai zai gani.\",\n    c_physical: \"Wani yana cutar da yaro\", c_sexual: \"Cin zarafi ta hanyar jima'i ko tsangwama\", c_bullying: \"Zalunci (a fili ko a intanet)\", c_staff: \"Malami ko ma'aikaci ya yi ba daidai ba\",\n    c_security: \"Haɗari, hari ko baƙo a makaranta\", c_neglect: \"Ba a kula da yaro yadda ya kamata\", c_mental: \"Wani zai iya cutar da kansa\", c_other: \"Wani abu daban\",\n    age_u: \"Ban sani ba\", lang: \"Harshe\", offline_saved: \"Babu intanet. An ajiye rahotonka a wayar nan kuma za a aika shi da kansa idan intanet ya dawo.\"\n  },\n  yo: {\n    su_title: \"Sọ̀rọ̀ Jáde\", su_intro: \"Sọ fún wa láìléwu bí ẹnìkan bá ń ṣe ìwọ, ọ̀rẹ́ rẹ tàbí ẹnikẹ́ni ní ilé-ìwé léṣe, tí wọ́n ń halẹ̀ mọ́ ọ tàbí tí wọ́n ń hùwà burúkú sí i. O kò ní láti fi orúkọ rẹ sílẹ̀.\",\n    su_danger: \"Ṣé o wà nínú ewu báyìí? Pe 112.\", su_code: \"Kóòdù ilé-ìwé (ó wà lórí pátákó ìpolówó)\", su_find: \"Tẹ̀síwájú\",\n    su_what_about: \"Kí ló jẹ mọ́?\", su_is_danger: \"Ṣé ẹnìkan wà nínú ewu báyìí?\", yes: \"Bẹ́ẹ̀ni\", no: \"Rárá\",\n    su_what: \"Kí ló ṣẹlẹ̀? Níbo àti nígbà wo?\", su_what_hint: \"Kọ ohun tí o bá lè kọ. O lè lo lẹ́tà àkọ́kọ́ orúkọ dípò orúkọ.\",\n    su_who: \"Ta ló kàn? (kò pọndandan)\", su_age: \"Ọjọ́-orí ẹni tí ó ṣẹlẹ̀ sí\", su_you: \"Ìwọ ni…\", student: \"Akẹ́kọ̀ọ́\", parent: \"Òbí / alágbàtọ́\", staff: \"Òṣìṣẹ́\", other: \"Ẹlòmíràn\",\n    su_name_ok: \"Mo fẹ́ fi orúkọ mi sílẹ̀ (kò pọndandan)\", su_name: \"Orúkọ rẹ\", su_send: \"Fi ránṣẹ́ láìléwu\",\n    su_sent: \"A dúpẹ́. Ìròyìn rẹ ti dé ọ̀dọ̀ ẹgbẹ́ ààbò ọmọdé ilé-ìwé.\", su_keep: \"Pa ìwọ̀nyí mọ́ ní ìkọ̀kọ̀. Lò wọ́n láti ka ìdáhùn àti láti fi kún un:\", su_code_l: \"Kóòdù rẹ\", su_pin: \"PIN rẹ\",\n    su_check: \"Ṣàyẹ̀wò ìròyìn\", su_check_btn: \"Ṣí i\", su_reply: \"Fi ọ̀rọ̀ ránṣẹ́\", su_status: \"Ipò\",\n    su_safe_note: \"Ẹgbẹ́ ààbò ọmọdé tí a ti kọ́ nìkan ló lè ka ìròyìn. Bí ìròyìn rẹ bá jẹ mọ́ òṣìṣẹ́ kan, a ti dì í, Olórí ilé-ìwé tàbí Olùdásílẹ̀ nìkan ló lè rí i.\",\n    c_physical: \"Ẹnìkan ń ṣe ọmọdé léṣe\", c_sexual: \"Ìfipá-bánilòpọ̀ tàbí ìyọlẹ́nu ìbálòpọ̀\", c_bullying: \"Ìhalẹ̀mọ́ni (ní ojúkojú tàbí lórí ayélujára)\", c_staff: \"Olùkọ́ tàbí òṣìṣẹ́ kan ṣe ohun tí kò tọ́\",\n    c_security: \"Ewu, ìkọlù tàbí àjèjì ní ilé-ìwé\", c_neglect: \"Wọn kò tọ́jú ọmọdé kan\", c_mental: \"Ẹnìkan lè ṣe ara rẹ̀ léṣe\", c_other: \"Nǹkan mìíràn\",\n    age_u: \"Mi ò mọ̀\", lang: \"Èdè\", offline_saved: \"Kò sí íńtánẹ́ẹ̀tì. A ti tọ́jú ìròyìn rẹ sórí fóònù yìí, yóò sì lọ fúnra rẹ̀ nígbà tí íńtánẹ́ẹ̀tì bá dé.\"\n  },\n  ig: {\n    su_title: \"Kwuo Okwu\", su_intro: \"Gwa anyị n'enweghị ihe egwu ma ọ bụrụ na a na-emerụ gị, enyi gị ma ọ bụ onye ọ bụla n'ụlọ akwụkwọ ahụ, na-emegbu ha ma ọ bụ na-emeso ha ihe ọjọọ. Ọ dịghị mkpa ka i nye aha gị.\",\n    su_danger: \"Ị nọ n'ihe egwu ugbu a? Kpọọ 112.\", su_code: \"Koodu ụlọ akwụkwọ (dị na mpempe akwụkwọ mgbasa ozi)\", su_find: \"Gaa n'ihu\",\n    su_what_about: \"Gịnị ka ọ metụtara?\", su_is_danger: \"Ọ nwere onye nọ n'ihe egwu ugbu a?\", yes: \"Ee\", no: \"Mba\",\n    su_what: \"Gịnị mere? Ebee na mgbe ole?\", su_what_hint: \"Dee ihe niile i nwere ike. Ị nwere ike iji mkpụrụedemede mbụ kama aha.\",\n    su_who: \"Onye ka ọ metụtara? (ọ bụghị iwu)\", su_age: \"Afọ onye ihe a mere\", su_you: \"Ị bụ…\", student: \"Nwa akwụkwọ\", parent: \"Nne na nna / onye nlekọta\", staff: \"Onye ọrụ\", other: \"Onye ọzọ\",\n    su_name_ok: \"Ọ dị m mma inye aha m (ọ bụghị iwu)\", su_name: \"Aha gị\", su_send: \"Zipu n'enweghị ihe egwu\",\n    su_sent: \"Daalụ. Akụkọ gị eruola ndị otu nchekwa ụmụaka nke ụlọ akwụkwọ.\", su_keep: \"Debe ndị a na nzuzo. Jiri ha gụọ azịza ma tinyekwuo ihe:\", su_code_l: \"Koodu gị\", su_pin: \"PIN gị\",\n    su_check: \"Lelee akụkọ\", su_check_btn: \"Mepee\", su_reply: \"Zipu ozi\", su_status: \"Ọnọdụ\",\n    su_safe_note: \"Naanị ndị otu nchekwa ụmụaka a zụrụ azụ nwere ike ịgụ akụkọ. Ọ bụrụ na akụkọ gị metụtara onye ọrụ, emechiela ya, naanị Onyeisi ụlọ akwụkwọ ma ọ bụ Onye nwe ya ga-ahụ ya.\",\n    c_physical: \"Mmadụ na-emerụ nwata ahụ\", c_sexual: \"Mmetọ ma ọ bụ mkparị gbasara mmekọahụ\", c_bullying: \"Mmegbu (n'ihu ma ọ bụ n'ịntanetị)\", c_staff: \"Onye nkuzi ma ọ bụ onye ọrụ mere ihe na-ezighi ezi\",\n    c_security: \"Ihe egwu, mwakpo ma ọ bụ onye ọbịa n'ụlọ akwụkwọ\", c_neglect: \"A naghị elekọta nwata nke ọma\", c_mental: \"Mmadụ nwere ike imerụ onwe ya ahụ\", c_other: \"Ihe ọzọ\",\n    age_u: \"Amaghị m\", lang: \"Asụsụ\", offline_saved: \"Enweghị ịntanetị. Edebela akụkọ gị na ekwentị a, a ga-ezipu ya n'onwe ya mgbe ịntanetị lọghachiri.\"\n  }\n};\nexport const SU_CATS = [\"physical\", \"sexual\", \"bullying\", \"staff\", \"security\", \"neglect\", \"mental\", \"other\"];\n"}, "/assets/js/courses.js": {"t": "text/javascript; charset=utf-8", "b": "// Code of Conduct and 5-minute micro-courses (Loop 2). Draft content for review by the institution's safeguarding lead.\nexport const COC_VERSION = \"2026.1\";\nexport const CODE_OF_CONDUCT = {\n  title: \"Child Protection Code of Conduct\",\n  intro: \"Everyone who works at or for this school (teachers, lecturers, administrators, security guards, drivers, cleaners, cooks, matrons, vendors, contractors and volunteers) must follow this Code. It is required under the National Policy on Safety, Security and Violence-Free Schools. Breaking it may lead to disciplinary action, reporting to TRCN or your professional body, and referral to the police.\",\n  sections: [\n    [\"I will\", [\n      \"Put the safety and best interests of every child and student first.\",\n      \"Treat every learner with respect, whatever their sex, ethnicity, religion, disability, background or ability.\",\n      \"Use positive discipline only: praise, clear rules, restorative conversations and fair consequences.\",\n      \"Report any concern about a child's safety, or about the behaviour of any adult, to the Child Protection Focal Officer the same day. If it is about the Head, report it to the Proprietor/Board.\",\n      \"Keep information about learners confidential and share it only with those who need to know to keep them safe.\",\n      \"Make sure another adult can see or hear me when I am alone with a learner (open door, visible place).\",\n      \"Keep professional boundaries online and offline.\"\n    ]],\n    [\"I will never\", [\n      \"Hit, flog, slap, kneel, humiliate or use any physical or degrading punishment.\",\n      \"Have any sexual or romantic contact or relationship with a learner, or use sexual language, gestures or images with them.\",\n      \"Ask for or accept sex, money, gifts or favours in exchange for marks, grades, admission, results or any school service (\\\"sex-for-grades\\\").\",\n      \"Take learners to my home, hotel or private place, or give them lifts alone, without written permission from the Head and the parent.\",\n      \"Contact learners on private social media or messaging for non-school reasons, or keep their photos on my personal phone.\",\n      \"Use a learner for domestic work, trading or any labour for my benefit.\",\n      \"Ignore, hide or try to settle privately a concern about abuse, or warn the person who is suspected.\",\n      \"Share safeguarding information in WhatsApp groups or with people who do not need it.\"\n    ]],\n    [\"I understand\", [\n      \"Learners can report concerns anonymously through Speak Up, WhatsApp or USSD.\",\n      \"An allegation against me will be handled by the Head/Proprietor and may be referred to the police, the State Ministry, NAPTIP or TRCN.\",\n      \"Reporting a genuine concern in good faith is my duty and I will be protected for doing it.\"\n    ]]\n  ]\n};\n\nconst q = (prompt, options, answer) => ({ prompt, options, answer });\nexport const COURSES = {\n  \"recognise-respond\": { title: \"Recognise, respond, record, report\", mins: 5, cards: [\n    \"Abuse can be physical, sexual, emotional or neglect. Signs include unexplained injuries, fear of going home, sudden changes in behaviour, hunger, poor hygiene, frequent absence or sexual knowledge beyond the child's age.\",\n    \"If a child tells you something: stay calm, listen, and let them speak in their own words. Do not ask leading questions such as \\\"Did your uncle do this?\\\".\",\n    \"Never promise to keep a secret. Say: \\\"I believe you, and I have to tell the people whose job is to help keep you safe.\\\"\",\n    \"Write the child's exact words, the date and time, and what you saw. Report to the Child Protection Focal Officer the same day using SafeGuard. Do not investigate or confront anyone.\"],\n    quiz: [q(\"A pupil tells you a family member hurts her. What do you say first?\", [\"\\\"Are you sure? That's a serious thing to say.\\\"\", \"\\\"Thank you for telling me. I believe you. I need to tell someone who can help.\\\"\", \"\\\"I promise I won't tell anyone.\\\"\"], 1),\n      q(\"What should you record?\", [\"Your opinion of the family\", \"The child's exact words, date, time and what you saw\", \"Nothing until you are certain\"], 1),\n      q(\"Who do you report to?\", [\"The child's class WhatsApp group\", \"The suspected abuser, to hear their side\", \"The Child Protection Focal Officer, the same day\"], 2)] },\n  \"code-of-conduct\": { title: \"Professional boundaries and the Code of Conduct\", mins: 5, cards: [\n    \"Every adult in school, including guards, drivers and vendors, signs the Child Protection Code of Conduct. It protects learners and it protects you.\",\n    \"Stay visible: keep doors open, avoid being alone with a learner in a private place, and never give lifts or take learners home without written permission.\",\n    \"No sexual or romantic contact with any learner, ever, including students over 18 in your class or department. Offering grades or favours for sex or money is a crime.\",\n    \"If you see a colleague break the Code, report it to the Head (or the Proprietor if it is the Head). Staying silent puts children at risk.\"],\n    quiz: [q(\"A student asks you for a lift home alone. You should:\", [\"Give the lift; it is kind\", \"Decline unless the Head and parent have agreed in writing\", \"Agree if it is not far\"], 1),\n      q(\"A colleague is messaging a student late at night on WhatsApp. You:\", [\"Ignore it\", \"Warn the colleague privately\", \"Report it to the Head/Proprietor\"], 2),\n      q(\"Who must sign the Code of Conduct?\", [\"Teachers only\", \"Everyone who works at or for the school\", \"Only new staff\"], 1)] },\n  \"positive-discipline\": { title: \"Positive discipline instead of corporal punishment\", mins: 5, cards: [\n    \"Corporal and humiliating punishment harms learning and wellbeing, and the Child's Rights Act and the national safe-schools policy require schools to replace it with positive discipline.\",\n    \"Prevent problems: clear class rules made with learners, routines, praise for good behaviour, and engaging lessons.\",\n    \"When rules are broken, use calm, fair, proportionate consequences: a warning, a restorative conversation, loss of a privilege, or a meeting with parents.\",\n    \"Never hit, flog, make learners kneel in the sun, insult or shame them. Record serious behaviour and involve the form tutor or counsellor.\"],\n    quiz: [q(\"A pupil keeps talking in class. A positive response is:\", [\"Flog him so others learn\", \"Remind him of the rule, then move his seat and talk with him after class\", \"Make him kneel outside\"], 1),\n      q(\"Making a learner stand in the sun as punishment is:\", [\"Acceptable if short\", \"Humiliating punishment and not allowed\", \"Allowed for seniors\"], 1),\n      q(\"Rules work best when:\", [\"Learners help to make them and they are applied fairly\", \"They are secret\", \"Only the teacher knows them\"], 0)] },\n  bullying: { title: \"Stopping bullying\", mins: 5, cards: [\n    \"Bullying is repeated, deliberate hurting: hitting, name-calling, exclusion, extortion of food or money, initiation in hostels, or online messages.\",\n    \"Take every report seriously. Make the target safe first, then hear both sides calmly.\",\n    \"Use restorative approaches and clear consequences. Inform parents. Watch hostels, toilets and back of classes where bullying hides.\",\n    \"Record incidents in SafeGuard so patterns can be seen and acted on.\"],\n    quiz: [q(\"Senior students take juniors' food in the hostel every night. This is:\", [\"Tradition\", \"Bullying and must be reported\", \"Not a school matter\"], 1),\n      q(\"First step when a learner reports bullying:\", [\"Make sure they are safe\", \"Punish the whole class\", \"Tell them to fight back\"], 0),\n      q(\"Why record each incident?\", [\"To punish more\", \"So patterns can be spotted and stopped\", \"It is not needed\"], 1)] },\n  \"online-safety\": { title: \"Online safety and cyberbullying\", mins: 5, cards: [\n    \"Learners face cyberbullying, sextortion, grooming and sharing of intimate images. Sharing sexual images of anyone under 18 is a serious crime, even between young people.\",\n    \"If you learn about an image: do not forward, download or ask to see it. Note the platform, usernames and dates, and report to the Child Protection Focal Officer.\",\n    \"Support the learner: they are not in trouble for being a victim. Help them block, report and save evidence only through the CPO and police.\",\n    \"Never use personal accounts to contact learners. Use official school channels.\"],\n    quiz: [q(\"A pupil shows you a nude image of a classmate on her phone. You:\", [\"Forward it to the CPO as evidence\", \"Do not view or share it; report to the CPO immediately\", \"Delete it and forget it\"], 1),\n      q(\"A learner being blackmailed online is:\", [\"A victim who needs support\", \"To be suspended\", \"Responsible for it\"], 0),\n      q(\"Contacting learners on your personal Instagram is:\", [\"Fine\", \"Against the Code of Conduct\", \"Fine after school hours\"], 1)] },\n  harassment: { title: \"Sexual harassment and sex-for-grades\", mins: 5, cards: [\n    \"Sexual harassment includes unwanted touching, comments, requests for sex, and demands for sex or money for grades or admission. The VAPP Act covers learners of all ages, including students over 18.\",\n    \"Power makes consent impossible: any sexual contact between staff and their students is misconduct, and offering grades for sex is a crime.\",\n    \"Students can report anonymously through Speak Up, WhatsApp or USSD. Allegations against staff are sealed and go only to the Head/Proprietor.\",\n    \"Never pressure a student to withdraw a complaint or settle it privately.\"],\n    quiz: [q(\"A lecturer hints that a student can pass if she 'sees him'. This is:\", [\"A private matter\", \"Sex-for-grades: report it\", \"Normal mentoring\"], 1),\n      q(\"Who handles allegations against staff?\", [\"Any colleague\", \"The Head/Proprietor (sealed from other staff)\", \"The accused person's friends\"], 1),\n      q(\"A student over 18 dating her own lecturer is:\", [\"Fine because she is an adult\", \"Professional misconduct because of the power imbalance\", \"Fine if grades are not mentioned\"], 1)] },\n  \"mental-health\": { title: \"Mental health, self-harm and substance use\", mins: 5, cards: [\n    \"Signs of distress: withdrawal, falling grades, talk of hopelessness, giving away belongings, injuries they hide, or drug and alcohol use.\",\n    \"If a learner talks about suicide, take it seriously. Stay with them, remove anything they could use to harm themselves, and get help immediately.\",\n    \"Listen without judging. Do not promise secrecy. Tell the CPO and, if there is immediate risk, arrange urgent medical care.\",\n    \"Look after yourself too: talk to your line manager or counsellor after difficult conversations.\"],\n    quiz: [q(\"A student says she wants to end her life tonight. You:\", [\"Tell her to pray and go home\", \"Stay with her and get urgent help now\", \"Promise to keep it secret\"], 1),\n      q(\"Asking a learner directly about suicidal thoughts:\", [\"Puts the idea in their head\", \"Is safe and can save a life\", \"Is not your job\"], 1),\n      q(\"After a learner discloses self-harm you should:\", [\"Report to the CPO the same day\", \"Wait to see if it happens again\", \"Tell their friends\"], 0)] },\n  \"campus-security\": { title: \"Campus security, cultism and emergencies\", mins: 5, cards: [\n    \"Know your school's emergency drill: alarm, lockdown or evacuation points, and who calls 112 and NSCDC (199).\",\n    \"Gate staff log every visitor, check ID, issue a badge and escort visitors. Children are released only to authorised adults.\",\n    \"Report strangers near the school, threats, cult signs (symbols, initiation, intimidation) and missing learners immediately.\",\n    \"After any incident, record what happened in SafeGuard once everyone is safe.\"],\n    quiz: [q(\"An unknown adult says he has come to collect a pupil. The guard:\", [\"Lets him in\", \"Checks he is authorised by the school and parent before release\", \"Asks the pupil to decide\"], 1),\n      q(\"Gunmen are seen near the school. First action:\", [\"Record it in SafeGuard\", \"Raise the alarm, follow the drill and call 112/NSCDC\", \"Wait for the Head\"], 1),\n      q(\"Every visitor should be:\", [\"Logged, ID-checked, badged and escorted\", \"Allowed in if they look respectable\", \"Logged only if a stranger\"], 0)] },\n  trafficking: { title: \"Trafficking and child labour\", mins: 5, cards: [\n    \"Signs: a new 'guardian', a child doing long hours of work or hawking, missing school, no documents, fear, or talk of travel for work abroad or to another state.\",\n    \"Domestic servitude (a 'house help' child not in school) and forced begging are forms of exploitation.\",\n    \"Do not confront suspected traffickers. Report to the CPO immediately; NAPTIP (short code 627) leads investigations.\",\n    \"Keep the child safe at school and record what they say in their own words.\"],\n    quiz: [q(\"A pupil says a woman is arranging 'work in Lagos' for her during the holidays. You:\", [\"Report to the CPO today\", \"Ask the woman about it\", \"Ignore it\"], 0),\n      q(\"Who leads trafficking investigations?\", [\"The school\", \"NAPTIP and the police\", \"The child's relatives\"], 1),\n      q(\"A child house-help who does not attend school is:\", [\"Normal\", \"A possible sign of exploitation to report\", \"None of your business\"], 1)] },\n  \"harmful-practices\": { title: \"FGM, child marriage and harmful practices\", mins: 5, cards: [\n    \"Harmful practices include FGM, child or forced marriage, and some initiation rites. Under the Child's Rights Act (where it applies) a marriage of anyone under 18 is void.\",\n    \"Signs: talk of a special ceremony or trip, a girl withdrawn from school, sudden engagement, fear of the holidays.\",\n    \"Act before it happens: report to the CPO immediately so the State Ministry can work with the family.\",\n    \"Respect culture while putting the child's safety first. Never shame the child.\"],\n    quiz: [q(\"A 14-year-old says she will be married after the term ends. You:\", [\"Report to the CPO immediately\", \"Congratulate her\", \"Wait until after the wedding\"], 0),\n      q(\"When is the best time to act on FGM risk?\", [\"Before the trip or ceremony\", \"After it happens\", \"Never\"], 0),\n      q(\"Reporting harmful practices is:\", [\"Disrespecting culture\", \"Protecting the child, which is your duty\", \"Optional\"], 1)] }\n};\n"}, "/assets/js/offline.js": {"t": "text/javascript; charset=utf-8", "b": "// Offline outbox: reports made without signal are encrypted on the phone (AES-GCM, non-extractable key kept in IndexedDB),\n// then sent automatically when the connection returns. Each report has a clientId, so a retry never creates a duplicate.\n// Nothing is kept on the phone after it has been sent. Case records are never cached on devices.\nconst DB = \"safeguard-outbox\", V = 1;\nfunction idb() {\n  return new Promise((res, rej) => { const r = indexedDB.open(DB, V); r.onupgradeneeded = () => { r.result.createObjectStore(\"keys\"); r.result.createObjectStore(\"outbox\", { keyPath: \"clientId\" }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });\n}\nconst tx = async (store, mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); t.onerror = () => rej(t.error); }); };\nasync function key() {\n  let k = await tx(\"keys\", \"readonly\", s => s.get(\"k\"));\n  if (k) return k;\n  k = await crypto.subtle.generateKey({ name: \"AES-GCM\", length: 256 }, false, [\"encrypt\", \"decrypt\"]);\n  await tx(\"keys\", \"readwrite\", s => s.put(k, \"k\"));\n  return k;\n}\nexport async function queue(item) {\n  const iv = crypto.getRandomValues(new Uint8Array(12));\n  const ct = await crypto.subtle.encrypt({ name: \"AES-GCM\", iv }, await key(), new TextEncoder().encode(JSON.stringify(item.body)));\n  await tx(\"outbox\", \"readwrite\", s => s.put({ clientId: item.body.clientId, path: item.path, iv, ct, at: Date.now(), label: item.label || \"Report\" }));\n}\nexport async function remove(clientId) { await tx(\"outbox\", \"readwrite\", s => s.delete(clientId)); }\nexport async function pending() { return (await tx(\"outbox\", \"readonly\", s => s.getAll())) || []; }\nexport async function flush(send) {\n  const items = await pending(); let sent = 0;\n  for (const it of items) {\n    try {\n      const body = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: \"AES-GCM\", iv: it.iv }, await key(), it.ct)));\n      await send(it.path, body);\n      await tx(\"outbox\", \"readwrite\", s => s.delete(it.clientId)); sent++;\n    } catch (e) {   // keep the report; never drop it silently. Show the problem so the reporter can fix or retry.\n      await tx(\"outbox\", \"readwrite\", s => s.put({ ...it, error: (e && e.message) || \"Could not send\" }));\n      if (!e || !e.status || e.status >= 500 || e.status === 401 || e.status === 429) break;\n    }\n  }\n  return sent;\n}\n"}, "/assets/icon.svg": {"t": "image/svg+xml", "b": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\"><rect width=\"64\" height=\"64\" rx=\"14\" fill=\"#0f3d3e\"/><path d=\"M32 10 50 17v13c0 12-8 20-18 24-10-4-18-12-18-24V17z\" fill=\"#f2c14e\"/><path d=\"M24 32l6 6 11-13\" fill=\"none\" stroke=\"#0f3d3e\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>\n"}};
// SafeGuard NG: safeguarding case management for Nigerian schools, colleges and universities.
// Cloudflare Worker + D1. Built into one file (tools/bundle.sh → dist/worker.js) so it can be pasted into the dashboard.
//
// Separation: this Worker has its own database. Case content is encrypted with AES-256-GCM, using a key per institution
// derived from VAULT_KEY. Platform admins manage institutions but cannot read cases. The CPD platform is reached only through
// a Cloudflare service binding (CPD) for training status and for sending email.
//
// Settings (Cloudflare dashboard > Worker > Settings):
//  DB              D1 binding (tables are created on first use)
//  VAULT_KEY       Secret. 32 random bytes, base64. Generate it on the setup page (it is made in your browser). Never change it.
//  AUTH_PEPPER     Secret. Any long random text (hashes sign-in codes and phone numbers).
//  ADMIN_EMAILS    Platform admins (create institutions; no access to case content)
//  SITE_URL        Where the app is served (for links in emails), e.g. https://safeguard.bsoedu.org
//  ALLOWED_ORIGINS Comma-separated origins allowed to call the API
//  CPD             Service binding to the CPD Worker (trcn-ai-tutor): email + training status
//  WA_TOKEN, WA_PHONE_ID, WA_VERIFY_TOKEN, WA_APP_SECRET, WA_ALERT_TEMPLATE   WhatsApp Cloud API (off until set)
//  USSD_PATH_TOKEN, AT_USERNAME, AT_API_KEY, AT_SENDER   Africa's Talking USSD/SMS (off until set)
//  DEV_SHOW_CODE   "true" only for local testing

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const now = () => new Date().toISOString();
const str = (v, n = 500) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const int = (v, d = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function sha256(s) { return hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s)); }
const rid = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));
const code = (n, chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789") => [...crypto.getRandomValues(new Uint8Array(n))].map(b => chars[b % chars.length]).join("");
const digits = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b % 10).join("");
async function readJson(req, max = 4_000_000) {
  const t = await req.text(); if (t.length > max) throw new HttpError(413, "Too large");
  try { return t ? JSON.parse(t) : {}; } catch { throw new HttpError(400, "Bad JSON"); }
}
const hours = h => new Date(Date.now() + h * 3600_000).toISOString();

// ---------------------------------------------------------------- crypto vault
const keyCache = new Map();
async function instKey(env, instId) {
  if (!env.VAULT_KEY) throw new HttpError(503, "The vault key is not set. Add VAULT_KEY to the Worker (see the setup page) before recording cases.");
  if (keyCache.has(instId)) return keyCache.get(instId);
  const raw = unb64(env.VAULT_KEY.trim());
  if (raw.length < 32) throw new HttpError(503, "VAULT_KEY must be 32 bytes (base64).");
  const base = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("safeguard-ng-v1"), info: enc.encode(`inst:${instId}`) }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  keyCache.set(instId, k); return k;
}
async function seal(env, instId, aad, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(aad) }, await instKey(env, instId), enc.encode(JSON.stringify(obj ?? null)));
  return `v1.${b64(iv)}.${b64(ct)}`;
}
async function open(env, instId, aad, blob) {
  if (!blob) return null;
  const [, iv, ct] = String(blob).split(".");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv), additionalData: enc.encode(aad) }, await instKey(env, instId), unb64(ct));
  return JSON.parse(dec.decode(pt));
}

// ---------------------------------------------------------------- schema
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS inst (id TEXT PRIMARY KEY, name TEXT, code TEXT UNIQUE, state TEXT, lga TEXT, tier TEXT, address TEXT, phone TEXT, settings TEXT, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, inst_id TEXT, email TEXT, phone_hash TEXT, phone_last4 TEXT, name TEXT, role TEXT, active INTEGER DEFAULT 1, created_at TEXT, last_login TEXT)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (email, inst_id)`,
  `CREATE TABLE IF NOT EXISTS otp (email TEXT PRIMARY KEY, hash TEXT, expires INTEGER, tries INTEGER)`,
  `CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT, expires INTEGER, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS cases (id TEXT PRIMARY KEY, inst_id TEXT, ref TEXT, client_id TEXT, created_at TEXT, updated_at TEXT, reporter_id TEXT, channel TEXT, category TEXT, tier INTEGER, status TEXT, silo INTEGER DEFAULT 0, silo_scope TEXT, age_band TEXT, sex TEXT, danger INTEGER DEFAULT 0, incident_at TEXT, sla_due TEXT, first_action_at TEXT, closed_at TEXT, outcome TEXT, track_hash TEXT, pin_hash TEXT, enc TEXT)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS cases_client ON cases (inst_id, client_id)`,
  `CREATE INDEX IF NOT EXISTS cases_inst ON cases (inst_id, status)`,
  `CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, case_id TEXT, inst_id TEXT, at TEXT, author_id TEXT, kind TEXT, enc TEXT)`,
  `CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, case_id TEXT, inst_id TEXT, at TEXT, author_id TEXT, mime TEXT, size INTEGER, enc TEXT)`,
  `CREATE TABLE IF NOT EXISTS referrals (id TEXT PRIMARY KEY, case_id TEXT, inst_id TEXT, agency TEXT, created_at TEXT, created_by TEXT, method TEXT, sent_at TEXT, due_at TEXT, reference TEXT, outcome TEXT, enc TEXT)`,
  `CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, inst_id TEXT, actor TEXT, role TEXT, action TEXT, target TEXT, basis TEXT, detail TEXT, prev TEXT, hash TEXT)`,
  `CREATE TABLE IF NOT EXISTS breaches (id TEXT PRIMARY KEY, inst_id TEXT, detected_at TEXT, kind TEXT, detail TEXT, status TEXT, deadline TEXT, assessed_by TEXT, notified_ndpc_at TEXT, ndpc_ref TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS directory (id TEXT PRIMARY KEY, inst_id TEXT, state TEXT, zone TEXT, agency TEXT, name TEXT, phone TEXT, email TEXT, web TEXT, address TEXT, source TEXT, verified_by TEXT, verified_at TEXT, notes TEXT, created_at TEXT, replaces TEXT)`,
  `CREATE TABLE IF NOT EXISTS roster (id TEXT PRIMARY KEY, inst_id TEXT, name TEXT, job TEXT, phone_last4 TEXT, email TEXT, user_id TEXT, active INTEGER DEFAULT 1, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS coc (id TEXT PRIMARY KEY, inst_id TEXT, roster_id TEXT, signed_name TEXT, signed_at TEXT, version TEXT, witness_id TEXT)`,
  `CREATE TABLE IF NOT EXISTS learning (inst_id TEXT, roster_id TEXT, course TEXT, assigned_at TEXT, reason TEXT, completed_at TEXT, score INTEGER, PRIMARY KEY (roster_id, course))`,
  `CREATE TABLE IF NOT EXISTS patterns (id TEXT PRIMARY KEY, inst_id TEXT, category TEXT, count INTEGER, window_days INTEGER, detected_at TEXT, course TEXT)`,
  `CREATE TABLE IF NOT EXISTS visitors (id TEXT PRIMARY KEY, inst_id TEXT, name TEXT, phone_last4 TEXT, org TEXT, purpose TEXT, host TEXT, id_checked INTEGER, badge TEXT, in_at TEXT, out_at TEXT, logged_by TEXT)`,
  `CREATE TABLE IF NOT EXISTS checklist (inst_id TEXT, item TEXT, status TEXT, evidence TEXT, updated_at TEXT, updated_by TEXT, PRIMARY KEY (inst_id, item))`,
  `CREATE TABLE IF NOT EXISTS wa (phone_hash TEXT PRIMARY KEY, state TEXT, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS rate (key TEXT PRIMARY KEY, count INTEGER, window_start INTEGER)`
];
const MIGRATIONS = [`ALTER TABLE directory ADD COLUMN replaces TEXT`];
let ready = false;
async function ensureSchema(env) {
  if (ready) return;
  if (!env.DB) throw new HttpError(503, "Database not connected (add a D1 binding named DB).");
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  for (const m of MIGRATIONS) { try { await env.DB.prepare(m).run(); } catch { /* already applied */ } }
  const n = await env.DB.prepare("SELECT COUNT(*) n FROM directory WHERE inst_id IS NULL").first();
  if (!n?.n) await env.DB.batch(DIRECTORY_SEED.map(d => env.DB.prepare("INSERT INTO directory (id, inst_id, state, zone, agency, name, phone, email, web, address, source, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(rid(8), d.state || null, d.zone || null, d.agency, d.name, d.phone || null, d.email || null, d.web || null, d.address || null, d.source || null, now())));
  ready = true;
}

// ---------------------------------------------------------------- audit chain + breach monitor
async function audit(env, ctx, action, target = "", detail = null) {
  const prev = (await env.DB.prepare("SELECT hash FROM audit ORDER BY id DESC LIMIT 1").first())?.hash || "genesis";
  const row = { at: now(), inst: ctx.inst || null, actor: ctx.actor || "system", role: ctx.role || "", action, target: String(target || ""), basis: ctx.basis || "", detail: detail ? JSON.stringify(detail).slice(0, 1000) : "" };
  const hash = await sha256(prev + JSON.stringify(row));
  await env.DB.prepare("INSERT INTO audit (at, inst_id, actor, role, action, target, basis, detail, prev, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(row.at, row.inst, row.actor, row.role, action, row.target, row.basis, row.detail, prev, hash).run();
  if (["case.read", "case.export", "auth.fail", "access.denied", "referral.packet"].includes(action)) await watch(env, ctx, action);
}
const WATCH = { "case.read": [40, 3600, "Unusual volume of case reads by one user"], "case.export": [10, 86400, "Unusual number of exports"], "auth.fail": [15, 3600, "Many failed sign-ins"], "access.denied": [10, 3600, "Repeated attempts to open cases without permission"], "referral.packet": [15, 86400, "Unusual number of referral packets generated"] };
async function watch(env, ctx, action) {
  const [max, win, label] = WATCH[action];
  const since = new Date(Date.now() - win * 1000).toISOString();
  const who = action === "auth.fail" ? ctx.inst || ctx.actor : ctx.actor;
  const col = action === "auth.fail" && ctx.inst ? "inst_id" : "actor";
  const c = await env.DB.prepare(`SELECT COUNT(*) n FROM audit WHERE action = ? AND ${col} = ? AND at > ?`).bind(action, who, since).first();
  if ((c?.n || 0) < max) return;
  const open = await env.DB.prepare("SELECT id FROM breaches WHERE kind = ? AND detail LIKE ? AND detected_at > ?").bind(action, `%${who}%`, since).first();
  if (open) return;
  const id = rid(8);
  await env.DB.prepare("INSERT INTO breaches (id, inst_id, detected_at, kind, detail, status, deadline) VALUES (?, ?, ?, ?, ?, 'suspected', ?)")
    .bind(id, ctx.inst || null, now(), action, `${label}: ${who} (${c.n} in ${win / 3600} h)`, hours(72)).run();
  await notifyRoles(env, ctx.inst, ["head", "proprietor", "cpo"], "Possible data breach detected: action needed within 72 hours",
    `SafeGuard detected: ${label} (${c.n} events). Open SafeGuard > Data protection to assess it. If personal data was exposed and there is a risk to people, the NDPA 2023 requires notifying the NDPC within 72 hours of becoming aware.`, true);
}

// ---------------------------------------------------------------- email via CPD binding (no secrets here)
async function mail(env, to, subject, text) {
  if (!to) return false;
  try {
    if (env.CPD) { const r = await env.CPD.fetch("https://sg.internal/internal/sg/mail", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to, subject: `[SafeGuard] ${subject}`, text }) }); return r.ok; }
    if (env.DEV_SHOW_CODE === "true") { console.log("MAIL", to, subject); return true; }
  } catch (e) { console.error("mail", e.message); }
  return false;
}
async function notifyRoles(env, instId, roles, subject, text, admins = false) {
  const rows = instId ? (await env.DB.prepare(`SELECT email FROM users WHERE inst_id = ? AND active = 1 AND role IN (${roles.map(() => "?").join(",")})`).bind(instId, ...roles).all()).results || [] : [];
  const to = [...new Set([...rows.map(r => r.email), ...(admins ? adminList(env) : [])])].filter(Boolean);
  for (const t of to) await mail(env, t, subject, `${text}\n\nOpen SafeGuard: ${env.SITE_URL || ""}\n\n(No case details are sent by email.)`);
}
const adminList = env => String(env.ADMIN_EMAILS || "").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);

// ---------------------------------------------------------------- auth
async function rateLimit(env, key, max, windowSec) {
  const t = Math.floor(Date.now() / 1000), w = t - (t % windowSec);
  const row = await env.DB.prepare("SELECT count, window_start FROM rate WHERE key = ?").bind(key).first();
  if (!row || row.window_start !== w) { await env.DB.prepare("INSERT INTO rate (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = ?").bind(key, w, w).run(); return; }
  if (row.count >= max) throw new HttpError(429, "Too many attempts. Please wait and try again.");
  await env.DB.prepare("UPDATE rate SET count = count + 1 WHERE key = ?").bind(key).run();
}
const pep = (env, s) => sha256(`${env.AUTH_PEPPER || "dev-pepper"}|${s}`);
async function authStart(req, env) {
  const b = await readJson(req); const email = str(b.email, 200).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  await rateLimit(env, `otp:${email}`, 5, 900);
  const known = await env.DB.prepare("SELECT id FROM users WHERE email = ? AND active = 1").bind(email).first();
  const c = digits(6);
  if (known || adminList(env).includes(email)) {
    await env.DB.prepare("INSERT INTO otp (email, hash, expires, tries) VALUES (?, ?, ?, 0) ON CONFLICT(email) DO UPDATE SET hash = excluded.hash, expires = excluded.expires, tries = 0").bind(email, await pep(env, c), Date.now() + 10 * 60_000).run();
    await mail(env, email, "Your sign-in code", `Your SafeGuard sign-in code is ${c}. It expires in 10 minutes. If you did not ask for it, ignore this email.`);
  }
  return { ok: true, ...(env.DEV_SHOW_CODE === "true" ? { devCode: c } : {}) };   // same reply whether or not the email is known
}
async function authVerify(req, env) {
  const b = await readJson(req); const email = str(b.email, 200).toLowerCase(), c = str(b.code, 10);
  const row = await env.DB.prepare("SELECT * FROM otp WHERE email = ?").bind(email).first();
  if (!row || row.expires < Date.now() || row.tries >= 5 || row.hash !== await pep(env, c)) {
    if (row) await env.DB.prepare("UPDATE otp SET tries = tries + 1 WHERE email = ?").bind(email).run();
    const u = await env.DB.prepare("SELECT inst_id FROM users WHERE email = ?").bind(email).first();
    await audit(env, { actor: email, inst: u?.inst_id }, "auth.fail", email);
    throw new HttpError(400, "That code is not right or has expired.");
  }
  await env.DB.prepare("DELETE FROM otp WHERE email = ?").bind(email).run();
  let users = (await env.DB.prepare("SELECT u.*, i.name inst_name FROM users u LEFT JOIN inst i ON i.id = u.inst_id WHERE u.email = ? AND u.active = 1").bind(email).all()).results || [];
  if (!users.length && adminList(env).includes(email)) {
    const id = rid(8); await env.DB.prepare("INSERT INTO users (id, inst_id, email, name, role, created_at) VALUES (?, NULL, ?, ?, 'platform', ?)").bind(id, email, email, now()).run();
    users = [{ id, email, role: "platform", inst_id: null }];
  }
  const pick = users.find(u => u.id === b.userId) || users[0];
  const tok = rid(24);
  await env.DB.prepare("INSERT INTO sessions (hash, user_id, expires, created_at) VALUES (?, ?, ?, ?)").bind(await sha256(tok), pick.id, Date.now() + 12 * 3600_000, now()).run();
  await env.DB.prepare("UPDATE users SET last_login = ? WHERE id = ?").bind(now(), pick.id).run();
  await audit(env, { actor: email, inst: pick.inst_id, role: pick.role }, "auth.login");
  return { token: tok, accounts: users.length > 1 ? users.map(u => ({ id: u.id, inst: u.inst_name, role: u.role })) : undefined };
}
async function currentUser(req, env) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!t) throw new HttpError(401, "Please sign in.");
  const s = await env.DB.prepare("SELECT s.expires, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ?").bind(await sha256(t)).first();
  if (!s || s.expires < Date.now() || !s.active) throw new HttpError(401, "Your session has ended. Please sign in again.");
  s.isAdmin = adminList(env).includes(s.email);
  return s;
}
const ROLES = {
  staff: "Staff (can report concerns)", security: "Security / gate (visitor log + report)", cpo: "Child Protection Focal Officer", deputy_cpo: "Deputy Focal Officer",
  committee: "School Safety Committee member", head: "Head / Principal / Vice-Chancellor", proprietor: "Proprietor / Governing Board", auditor: "Inspector / Quality Assurance (reports only)"
};
const CASE_ROLES = ["cpo", "deputy_cpo", "head", "proprietor"];
const need = (u, roles) => { if (!roles.includes(u.role)) throw new HttpError(403, "Your role cannot do this."); };
const ctxOf = (u, basis = "") => ({ actor: u.email, inst: u.inst_id, role: u.role, basis });

// Who may see a case. Silo cases (allegations against staff) only reach the Head (or the Proprietor/Board if about the Head).
function canSee(u, c) {
  if (u.inst_id !== c.inst_id) return false;
  if (c.silo) return c.silo_scope === "proprietor" ? u.role === "proprietor" : ["head", "proprietor"].includes(u.role);
  return CASE_ROLES.includes(u.role);
}

// ---------------------------------------------------------------- meta (single source for the app)
function meta() {
  return { tiers: TIERS, agencies: AGENCIES, law: LAW, categories: Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, { label: v.label, tier: v.tier, silo: !!v.silo, guidance: v.guidance, sarc: !!v.sarc }])),
    guidance: GUIDANCE, bases: LAWFUL_BASES, states: Object.fromEntries(Object.entries(STATES).map(([k, v]) => [k, v.name])), roles: ROLES, checklist: CHECKLIST };
}

// ---------------------------------------------------------------- routing engine
function stateLaw(st) {
  const s = STATES[st] || STATES.FC;
  const t = x => `${x.title}${x.year && !x.title.includes(String(x.year)) ? ` (${x.year})` : ""}${x.verify && !/confirm/i.test(x.title) ? " [confirm title/year with the State Ministry of Justice]" : ""}`;
  return { crl: t(s.crl), vapp: t(s.vapp), name: s.name, zone: s.naptip_zone, gbv: s.gbv };
}
async function route(env, inst, c) {
  const cat = CATEGORIES[c.category] || CATEGORIES.other;
  const sl = stateLaw(inst.state);
  const adult = c.age_band === "18+";
  let agencies = [...cat.agencies];
  if (c.tier === 4 && !agencies.includes("EMERGENCY")) agencies.unshift("EMERGENCY");
  if (c.tier <= 2) agencies = agencies.filter(a => ["SMWA", "LEA_SOCIAL", "SUBEB_MOE", "HEALTH", "TRCN"].includes(a));   // in-school management; statutory partners only for advice
  if (adult) agencies = agencies.map(a => a === "POLICE_JWC" ? "POLICE_GENDER" : a).filter(a => a !== "SMWA" || c.category === "domestic");
  if (inst.state === "FC" && agencies.includes("STATE_GBV")) agencies = agencies.filter(a => a !== "STATE_GBV").concat(agencies.includes("NAPTIP") ? [] : ["NAPTIP"]);
  agencies = [...new Set(agencies)];
  const laws = cat.law.map(k => LAW[k].replace("{CRL}", sl.crl).replace("{VAPP}", sl.vapp));
  if (adult && laws[0]?.startsWith("Child's Rights")) laws.shift();
  const dir = (await env.DB.prepare("SELECT * FROM directory WHERE (inst_id IS NULL OR inst_id = ?) AND (state IS NULL OR state = ?) AND (zone IS NULL OR zone = ?) ORDER BY inst_id IS NULL, verified_at IS NULL")
    .bind(inst.id, inst.state, sl.zone).all()).results || [];
  const replaced = new Set(dir.map(d => d.replaces).filter(Boolean));
  for (let i = dir.length - 1; i >= 0; i--) if (replaced.has(dir[i].id)) dir.splice(i, 1);
  const steps = [];
  if (c.tier === 4) steps.push("Danger now: call 112 (and NSCDC 199 for attacks on schools). Make the child safe first; record afterwards.");
  if (cat.sarc && c.incident_at && Date.now() - Date.parse(c.incident_at) < 72 * 3600_000) steps.push("Sexual assault within the last 72 hours: arrange urgent medical care at a SARC or hospital (emergency contraception, HIV PEP, forensic evidence).");
  if (cat.silo) steps.push("Allegation against staff: the Head/Proprietor manages this. Do not tell the staff member before the police/Ministry advise. Consider suspension pending investigation, report to TRCN for registered teachers, and keep the matter sealed.");
  if (c.tier === 3) steps.push("Refer to the statutory agency today, by phone first, then send the referral packet. Record the name of the person you spoke to and any reference number.");
  if (c.tier <= 2) steps.push("Manage in school with a support plan; involve parents/guardians unless that would put the child at risk. Escalate if the concern grows.");
  return {
    state: sl.name, laws, steps,
    agencies: agencies.map(a => ({ type: a, ...AGENCIES[a], contacts: dir.filter(d => d.agency === a).map(d => ({ id: d.id, name: d.name, phone: d.phone, email: d.email, web: d.web, address: d.address, source: d.source, verified: !!d.verified_at, verified_at: d.verified_at, local: !!d.inst_id })) }))
  };
}

// ---------------------------------------------------------------- cases
const AGE_BANDS = ["under5", "5-11", "12-17", "18+", "unknown"];
async function nextRef(env, inst) {
  const y = new Date().getFullYear();
  const n = await env.DB.prepare("SELECT COUNT(*) n FROM cases WHERE inst_id = ? AND ref LIKE ?").bind(inst.id, `${inst.code}-${y}-%`).first();
  return `${inst.code}-${y}-${String((n?.n || 0) + 1).padStart(4, "0")}`;
}
function cleanBody(b) {
  return {
    child: { name: str(b.child?.name, 120), class: str(b.child?.class, 60), age: str(b.child?.age, 10), sex: str(b.child?.sex, 10), sen: str(b.child?.sen, 200), other: str(b.child?.other, 300) },
    what: str(b.what, 6000), words: str(b.words, 4000), where: str(b.where, 200), when: str(b.when, 40), who: str(b.who, 600), witnesses: str(b.witnesses, 600),
    alleged: { name: str(b.alleged?.name, 120), relation: str(b.alleged?.relation, 80), isStaff: !!b.alleged?.isStaff, isHead: !!b.alleged?.isHead },
    actions: str(b.actions, 2000), bodymap: Array.isArray(b.bodymap) ? b.bodymap.slice(0, 40).map(m => ({ side: m.side === "back" ? "back" : "front", x: +m.x || 0, y: +m.y || 0, note: str(m.note, 200) })) : [],
    reporter: { name: str(b.reporter?.name, 120), role: str(b.reporter?.role, 80) }
  };
}
async function createCase(env, inst, b, { channel, reporter = null, user = null }) {
  const category = CATEGORIES[b.category] ? b.category : "other";
  const cat = CATEGORIES[category];
  const body = cleanBody(b);
  const silo = cat.silo || body.alleged.isStaff ? 1 : 0;
  const scope = silo ? (body.alleged.isHead ? "proprietor" : "head") : null;
  const danger = b.danger ? 1 : 0;
  const tier = danger ? 4 : silo ? Math.max(cat.tier, 3) : cat.tier;
  const id = rid(12), ref = await nextRef(env, inst), at = now();
  const client = str(b.clientId, 64) || null;
  if (client) { const dup = await env.DB.prepare("SELECT id, ref FROM cases WHERE inst_id = ? AND client_id = ?").bind(inst.id, client).first(); if (dup) return { id: dup.id, ref: dup.ref, duplicate: true }; }
  const age = AGE_BANDS.includes(b.ageBand) ? b.ageBand : "unknown";
  const incident = /^\d{4}-\d{2}-\d{2}/.test(b.when || "") ? new Date(b.when).toISOString() : null;
  await env.DB.prepare(`INSERT INTO cases (id, inst_id, ref, client_id, created_at, updated_at, reporter_id, channel, category, tier, status, silo, silo_scope, age_band, sex, danger, incident_at, sla_due, enc)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, inst.id, ref, client, at, at, reporter, channel, category, tier, silo, scope, age, str(b.child?.sex, 10) || null, danger, incident, hours(Math.min(TIERS[tier].sla_hours, 24)), await seal(env, inst.id, `case:${id}`, body)).run();
  // Photos (already downscaled on the phone)
  for (const f of (Array.isArray(b.photos) ? b.photos.slice(0, 6) : [])) {
    if (typeof f?.data !== "string" || f.data.length > 900_000) continue;
    const fid = rid(10); await env.DB.prepare("INSERT INTO files (id, case_id, inst_id, at, author_id, mime, size, enc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(fid, id, inst.id, at, reporter, str(f.mime, 40) || "image/jpeg", f.data.length, await seal(env, inst.id, `file:${fid}`, f.data)).run();
  }
  await audit(env, user ? ctxOf(user) : { actor: channel, inst: inst.id }, "case.create", ref, { category, tier, silo, channel });
  const who = silo ? (scope === "proprietor" ? ["proprietor"] : ["head", "proprietor"]) : ["cpo", "deputy_cpo", ...(tier >= 3 ? ["head"] : [])];
  await notifyRoles(env, inst.id, who, `${tier === 4 ? "EMERGENCY " : tier === 3 ? "URGENT " : ""}New safeguarding concern ${ref}`,
    `A new ${tier === 4 ? "EMERGENCY " : ""}concern (${TIERS[tier].label}) was recorded at ${inst.name} via ${channel}. ${silo ? "It is sealed: an allegation involving staff." : ""} Please review it in SafeGuard now.`);
  if (silo || tier >= 3) await waAlert(env, inst.id, who, ref, tier);
  return { id, ref, tier, silo: !!silo };
}
async function instOf(env, id) { const i = await env.DB.prepare("SELECT * FROM inst WHERE id = ?").bind(id).first(); if (!i) throw new HttpError(404, "Institution not found"); return i; }
async function listCases(env, u, url) {
  if (u.role === "staff" || u.role === "security" || u.role === "committee") {
    const rows = (await env.DB.prepare("SELECT id, ref, created_at, category, status, tier FROM cases WHERE inst_id = ? AND reporter_id = ? ORDER BY created_at DESC LIMIT 100").bind(u.inst_id, u.id).all()).results;
    return { cases: rows, mine: true };
  }
  need(u, CASE_ROLES);
  const st = str(url.searchParams.get("status"), 20);
  const rows = (await env.DB.prepare(`SELECT id, ref, created_at, updated_at, channel, category, tier, status, silo, silo_scope, age_band, danger, sla_due, first_action_at, closed_at, inst_id FROM cases WHERE inst_id = ? ${st ? "AND status = ?" : "AND status != 'closed'"} ORDER BY tier DESC, created_at DESC LIMIT 300`)
    .bind(...[u.inst_id, st].filter(Boolean)).all()).results || [];
  return { cases: rows.filter(c => canSee(u, c)).map(c => ({ ...c, overdue: !c.first_action_at && c.status !== "closed" && c.sla_due < now() })) };
}
async function getCase(env, u, id, basis) {
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  if (!c) throw new HttpError(404, "Not found");
  const mineOnly = c.reporter_id === u.id && !canSee(u, c);
  if (!canSee(u, c) && !mineOnly) { await audit(env, ctxOf(u), "access.denied", c.ref); throw new HttpError(403, "This record is restricted."); }
  if (mineOnly) return { case: { id: c.id, ref: c.ref, created_at: c.created_at, category: c.category, status: c.status }, mine: true };
  if (!LAWFUL_BASES[basis]) throw new HttpError(428, "Choose the lawful basis for opening this record.");
  const inst = await instOf(env, c.inst_id);
  const body = await open(env, c.inst_id, `case:${c.id}`, c.enc);
  const notes = await Promise.all(((await env.DB.prepare("SELECT n.*, u.name author, u.role author_role FROM notes n LEFT JOIN users u ON u.id = n.author_id WHERE case_id = ? ORDER BY at").bind(id).all()).results || [])
    .map(async n => ({ id: n.id, at: n.at, kind: n.kind, author: n.author || (n.kind === "msg_in" ? "Reporter" : "System"), author_role: n.author_role, ...(await open(env, c.inst_id, `note:${n.id}`, n.enc)) })));
  const files = (await env.DB.prepare("SELECT id, at, mime, size FROM files WHERE case_id = ?").bind(id).all()).results || [];
  const refs = await Promise.all(((await env.DB.prepare("SELECT * FROM referrals WHERE case_id = ? ORDER BY created_at").bind(id).all()).results || []).map(async r => ({ ...r, enc: undefined, ...(await open(env, c.inst_id, `ref:${r.id}`, r.enc)) })));
  const reporter = c.reporter_id ? await env.DB.prepare("SELECT name, role, email FROM users WHERE id = ?").bind(c.reporter_id).first() : null;
  await audit(env, ctxOf(u, basis), "case.read", c.ref);
  const { enc: _e, pin_hash, track_hash, ...meta } = c;
  return { case: { ...meta, body, notes, files, referrals: refs, reporter, routing: await route(env, inst, c), inst: { name: inst.name, state: inst.state, tier: inst.tier, phone: inst.phone, address: inst.address } } };
}
async function updateCase(req, env, u, id) {
  const b = await readJson(req);
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  if (!c || !canSee(u, c)) { await audit(env, ctxOf(u), "access.denied", c?.ref || id); throw new HttpError(403, "This record is restricted."); }
  const sets = [], vals = [], changes = {};
  if (b.tier && TIERS[b.tier] && +b.tier !== c.tier) { sets.push("tier = ?", "sla_due = ?"); vals.push(+b.tier, c.first_action_at ? c.sla_due : hours(TIERS[b.tier].sla_hours)); changes.tier = [c.tier, +b.tier]; }
  if (b.category && CATEGORIES[b.category] && b.category !== c.category) { sets.push("category = ?"); vals.push(b.category); changes.category = [c.category, b.category]; if (CATEGORIES[b.category].silo && !c.silo) { sets.push("silo = 1", "silo_scope = 'head'"); changes.silo = 1; } }
  if (b.status && ["new", "triaged", "referred", "monitoring", "closed"].includes(b.status) && b.status !== c.status) {
    if (b.status === "closed" && !str(b.outcome, 2000)) throw new HttpError(400, "Record the outcome before closing.");
    sets.push("status = ?"); vals.push(b.status); changes.status = [c.status, b.status];
    if (b.status === "closed") { sets.push("closed_at = ?", "outcome = ?"); vals.push(now(), str(b.outcome, 2000)); }
  }
  if (b.ageBand && AGE_BANDS.includes(b.ageBand)) { sets.push("age_band = ?"); vals.push(b.ageBand); }
  if (b.body) { const old = await open(env, c.inst_id, `case:${c.id}`, c.enc); sets.push("enc = ?"); vals.push(await seal(env, c.inst_id, `case:${c.id}`, { ...old, ...cleanBody({ ...old, ...b.body }) })); changes.body = true; }
  if (!sets.length) return { ok: true };
  if (!c.first_action_at) { sets.push("first_action_at = ?"); vals.push(now()); }
  sets.push("updated_at = ?"); vals.push(now());
  await env.DB.prepare(`UPDATE cases SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, id).run();
  await addNote(env, c, u, "decision", { text: str(b.reason, 2000) || "Updated", changes });
  await audit(env, ctxOf(u, b.basis), "case.update", c.ref, changes);
  return { ok: true };
}
async function addNote(env, c, u, kind, payload) {
  const id = rid(10);
  await env.DB.prepare("INSERT INTO notes (id, case_id, inst_id, at, author_id, kind, enc) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, c.id, c.inst_id, now(), u?.id || null, kind, await seal(env, c.inst_id, `note:${id}`, payload)).run();
  return id;
}
async function postNote(req, env, u, id) {
  const b = await readJson(req);
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  const reporterAdding = c && c.reporter_id === u.id && !canSee(u, c);
  if (!c || (!canSee(u, c) && !reporterAdding)) throw new HttpError(403, "This record is restricted.");
  const kind = reporterAdding ? "reporter_info" : ["note", "action", "msg_out", "meeting", "parent_contact"].includes(b.kind) ? b.kind : "note";
  const text = str(b.text, 6000); if (!text) throw new HttpError(400, "Write something first.");
  await addNote(env, c, u, kind, { text });
  const upd = ["updated_at = ?"], v = [now()];
  if (!reporterAdding && !c.first_action_at) { upd.push("first_action_at = ?"); v.push(now()); }
  await env.DB.prepare(`UPDATE cases SET ${upd.join(", ")} WHERE id = ?`).bind(...v, id).run();
  await audit(env, ctxOf(u), `note.${kind}`, c.ref);
  if (reporterAdding) await notifyRoles(env, c.inst_id, c.silo ? ["head", "proprietor"] : ["cpo", "deputy_cpo"], `More information added to ${c.ref}`, "The person who reported a concern has added information.");
  return { ok: true };
}
async function getFile(env, u, fid) {
  const f = await env.DB.prepare("SELECT f.*, c.silo, c.silo_scope, c.ref FROM files f JOIN cases c ON c.id = f.case_id WHERE f.id = ?").bind(fid).first();
  if (!f || !canSee(u, f)) throw new HttpError(403, "Restricted");
  await audit(env, ctxOf(u), "file.read", f.ref);
  return { mime: f.mime, data: await open(env, f.inst_id, `file:${fid}`, f.enc) };
}
async function addReferral(req, env, u, id) {
  const b = await readJson(req);
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  if (!c || !canSee(u, c)) throw new HttpError(403, "This record is restricted.");
  if (!AGENCIES[b.agency]) throw new HttpError(400, "Choose the agency.");
  const rfid = rid(10), at = now();
  const sla = b.agency === "SARC" ? 72 : b.agency === "EMERGENCY" || b.agency === "NSCDC" ? 1 : 72;
  await env.DB.prepare("INSERT INTO referrals (id, case_id, inst_id, agency, created_at, created_by, method, sent_at, due_at, reference, outcome, enc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(rfid, id, c.inst_id, b.agency, at, u.id, str(b.method, 40) || "phone", str(b.sentAt, 30) || at, hours(sla), str(b.reference, 80), str(b.outcome, 40) || "awaiting", await seal(env, c.inst_id, `ref:${rfid}`, { contact: str(b.contact, 300), spokeTo: str(b.spokeTo, 120), advice: str(b.advice, 2000) })).run();
  await env.DB.prepare("UPDATE cases SET status = CASE WHEN status IN ('new','triaged') THEN 'referred' ELSE status END, first_action_at = COALESCE(first_action_at, ?), updated_at = ? WHERE id = ?").bind(at, at, id).run();
  await audit(env, ctxOf(u, b.basis || "legal"), "referral.create", c.ref, { agency: b.agency, method: b.method });
  return { ok: true, id: rfid };
}
async function updateReferral(req, env, u, rfid) {
  const b = await readJson(req);
  const r = await env.DB.prepare("SELECT r.*, c.silo, c.silo_scope, c.ref FROM referrals r JOIN cases c ON c.id = r.case_id WHERE r.id = ?").bind(rfid).first();
  if (!r || !canSee(u, r)) throw new HttpError(403, "Restricted");
  const old = await open(env, r.inst_id, `ref:${rfid}`, r.enc);
  await env.DB.prepare("UPDATE referrals SET outcome = ?, reference = COALESCE(?, reference), enc = ? WHERE id = ?").bind(str(b.outcome, 40) || r.outcome, str(b.reference, 80) || null, await seal(env, r.inst_id, `ref:${rfid}`, { ...old, advice: str(b.advice, 2000) || old.advice }), rfid).run();
  await audit(env, ctxOf(u), "referral.update", r.ref, { outcome: b.outcome });
  return { ok: true };
}
async function packetLog(req, env, u, id) {
  const b = await readJson(req);
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  if (!c || !canSee(u, c)) throw new HttpError(403, "Restricted");
  await audit(env, ctxOf(u, b.basis || "legal"), "referral.packet", c.ref, { agency: str(b.agency, 20) });
  await audit(env, ctxOf(u, b.basis || "legal"), "case.export", c.ref, { agency: str(b.agency, 20) });
  return { ok: true };
}

// ---------------------------------------------------------------- Speak Up (anonymous; web, WhatsApp, USSD)
async function speakupInfo(env, codeIn) {
  const i = await env.DB.prepare("SELECT id, name, state, tier FROM inst WHERE code = ?").bind(str(codeIn, 12).toUpperCase()).first();
  if (!i) throw new HttpError(404, "School code not found. Check the code on your school's Speak Up poster.");
  return { name: i.name, state: i.state, tier: i.tier };
}
// Requests that come through the bsoedu.org relay (Azure) carry the user's address in x-sg-client-ip.
// Trust it only when the relay proves itself with the shared RELAY_SECRET; otherwise use Cloudflare's own value.
function clientIp(req, env) {
  const cf = req.headers.get("CF-Connecting-IP") || "local", sec = env.RELAY_SECRET, got = req.headers.get("x-sg-relay") || "";
  if (!sec || got.length !== sec.length) return cf;
  let d = 0; for (let i = 0; i < sec.length; i++) d |= sec.charCodeAt(i) ^ got.charCodeAt(i);
  const ip = (req.headers.get("x-sg-client-ip") || "").trim();
  return d === 0 && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : cf;
}

async function speakupCreate(env, codeIn, b, channel, ipKey) {
  await rateLimit(env, `su:${ipKey}`, 8, 3600);
  const inst = await env.DB.prepare("SELECT * FROM inst WHERE code = ?").bind(str(codeIn, 12).toUpperCase()).first();
  if (!inst) throw new HttpError(404, "School code not found.");
  if (!str(b.what, 6000)) throw new HttpError(400, "Please say what happened.");
  const track = code(8), pin = digits(4);
  const r = await createCase(env, inst, { ...b, clientId: null, reporter: { name: b.contactOk ? str(b.reporterName, 80) : "", role: str(b.reporterRole, 40) || "student" } }, { channel });
  await env.DB.prepare("UPDATE cases SET track_hash = ?, pin_hash = ? WHERE id = ?").bind(await pep(env, track), await pep(env, `${track}:${pin}`), r.id).run();
  return { track, pin, ref: r.ref };
}
async function speakupCase(env, track, pin) {
  const c = await env.DB.prepare("SELECT * FROM cases WHERE track_hash = ?").bind(await pep(env, str(track, 12).toUpperCase())).first();
  if (!c || c.pin_hash !== await pep(env, `${str(track, 12).toUpperCase()}:${str(pin, 6)}`)) { await rateLimit(env, `sut:${track}`, 10, 3600); throw new HttpError(404, "Code or PIN not recognised."); }
  return c;
}
async function speakupThread(env, b) {
  const c = await speakupCase(env, b.track, b.pin);
  const notes = ((await env.DB.prepare("SELECT id, at, kind, enc FROM notes WHERE case_id = ? AND kind IN ('msg_in','msg_out') ORDER BY at").bind(c.id).all()).results || []);
  const msgs = await Promise.all(notes.map(async n => ({ at: n.at, from: n.kind === "msg_in" ? "you" : "school", text: (await open(env, c.inst_id, `note:${n.id}`, n.enc))?.text })));
  const label = { new: "Received", triaged: "Being looked at", referred: "Passed to the right people for help", monitoring: "Being followed up", closed: "Closed" }[c.status] || "Received";
  return { status: c.status, label, messages: msgs };
}
async function speakupReply(env, b) {
  const c = await speakupCase(env, b.track, b.pin);
  const text = str(b.text, 3000); if (!text) throw new HttpError(400, "Write a message.");
  await addNote(env, c, null, "msg_in", { text });
  await env.DB.prepare("UPDATE cases SET updated_at = ? WHERE id = ?").bind(now(), c.id).run();
  await notifyRoles(env, c.inst_id, c.silo ? ["head", "proprietor"] : ["cpo", "deputy_cpo"], `New Speak Up message on ${c.ref}`, "The anonymous reporter sent a new message.");
  return { ok: true };
}

// ---------------------------------------------------------------- WhatsApp Cloud API (off until WA_* are set)
async function waSend(env, to, body) {
  if (!env.WA_TOKEN || !env.WA_PHONE_ID) return false;
  const r = await fetch(`https://graph.facebook.com/v21.0/${env.WA_PHONE_ID}/messages`, { method: "POST", headers: { authorization: `Bearer ${env.WA_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to, ...body }) });
  if (!r.ok) console.error("wa", r.status, (await r.text()).slice(0, 300));
  return r.ok;
}
const waText = (env, to, text) => waSend(env, to, { type: "text", text: { body: text.slice(0, 4000) } });
async function waAlert(env, instId, roles, ref, tier) {
  // Alert numbers are set by the Head/CPO in Settings (phones are otherwise stored only as hashes). The template carries no case details.
  if (!env.WA_TOKEN || !env.WA_ALERT_TEMPLATE) return;
  const inst = await env.DB.prepare("SELECT settings FROM inst WHERE id = ?").bind(instId).first();
  const s = JSON.parse(inst?.settings || "{}");
  for (const to of (s.alert_numbers || []).slice(0, 5)) await waSend(env, to, { type: "template", template: { name: env.WA_ALERT_TEMPLATE, language: { code: "en" }, components: [{ type: "body", parameters: [{ type: "text", text: ref }, { type: "text", text: TIERS[tier].label }] }] } });
}
async function waWebhook(req, env, url) {
  if (req.method === "GET") {
    if (env.WA_VERIFY_TOKEN && url.searchParams.get("hub.verify_token") === env.WA_VERIFY_TOKEN) return new Response(url.searchParams.get("hub.challenge") || "");
    return new Response("Forbidden", { status: 403 });
  }
  if (!env.WA_APP_SECRET) return new Response("WhatsApp not configured", { status: 503 });
  const raw = await req.text();
  const key = await crypto.subtle.importKey("raw", enc.encode(env.WA_APP_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = "sha256=" + hex(await crypto.subtle.sign("HMAC", key, enc.encode(raw)));
  if (sig !== req.headers.get("x-hub-signature-256")) return new Response("Bad signature", { status: 401 });
  const body = JSON.parse(raw || "{}");
  let claimed = false;   // tells a forwarding system (shared number) whether SafeGuard took the conversation
  for (const e of body.entry || []) for (const ch of e.changes || []) for (const m of ch.value?.messages || []) {
    const from = m.from, text = (m.text?.body || m.interactive?.list_reply?.id || m.interactive?.button_reply?.id || "").trim();
    try { const reply = await waFlow(env, from, text); if (reply !== null) { claimed = true; if (reply) await waText(env, from, reply); } } catch (err) { console.error("waflow", err.message); }
  }
  return new Response(JSON.stringify({ claimed }), { headers: { "content-type": "application/json" } });
}
const WA_CATS = [["1", "physical", "Someone is hurting a child"], ["2", "sexual", "Sexual abuse or harassment"], ["3", "bullying", "Bullying"], ["4", "staff", "A teacher/staff member did something wrong"], ["5", "security", "Danger or attack at school"], ["6", "neglect", "Child not cared for"], ["7", "other", "Something else"]];
async function waFlow(env, from, text) {
  const ph = await pep(env, `phone:${from}`);
  const row = await env.DB.prepare("SELECT state FROM wa WHERE phone_hash = ?").bind(ph).first();
  const s = JSON.parse(row?.state || "{}");
  const save = st => env.DB.prepare("INSERT INTO wa (phone_hash, state, updated_at) VALUES (?, ?, ?) ON CONFLICT(phone_hash) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at").bind(ph, JSON.stringify(st), now()).run();
  const t = text.toUpperCase();
  // Shared number (WA_SHARED=true): the same WhatsApp number serves other services too, so SafeGuard only answers
  // conversations that start with SAFEGUARD or SPEAK UP (not REPORT: EstateCopilot tenants use that word), and stays silent on everything else.
  const shared = env.WA_SHARED === "true", start = /^(SAFEGUARD|SAFE GUARD|SPEAK ?UP)\b/.test(t);
  if (shared && !s.step && !start) return null;
  await rateLimit(env, `wa:${ph}`, 40, 3600);
  if (!s.step || start || (!shared && ["MENU", "HI", "HELLO", "START"].includes(t))) {
    await save({ step: "code" });
    return "SafeGuard: report a safeguarding concern safely.\nIf someone is in danger now, call 112.\n\nSend your school's Speak Up code (on the school poster). Send STOP at any time to cancel.";
  }
  if (t === "STOP") { await save({}); return `Cancelled. Nothing was sent. Send ${shared ? "SAFEGUARD" : "HI"} to start again.`; }
  if (s.step === "code") {
    const inst = await env.DB.prepare("SELECT id, name FROM inst WHERE code = ?").bind(t).first();
    if (!inst) return "That code was not found. Check the poster and send it again, or send STOP.";
    const staff = await env.DB.prepare("SELECT id FROM users WHERE inst_id = ? AND phone_hash = ? AND active = 1").bind(inst.id, ph).first();
    await save({ step: "cat", code: t, staff: staff?.id || null });
    return `${inst.name}.\nWhat is the concern? Reply with a number:\n${WA_CATS.map(c => `${c[0]}. ${c[2]}`).join("\n")}`;
  }
  if (s.step === "cat") {
    const c = WA_CATS.find(c => c[0] === t); if (!c) return "Reply with a number from 1 to 7.";
    await save({ ...s, step: "danger", cat: c[1] });
    return "Is a child in danger right now? Reply 1 for YES or 2 for NO.";
  }
  if (s.step === "danger") {
    if (!["1", "2"].includes(t)) return "Reply 1 for YES or 2 for NO.";
    await save({ ...s, step: "what", danger: t === "1" });
    return `${t === "1" ? "If you can, call 112 now. The school will be alerted.\n\n" : ""}Briefly, what happened, where and when? Please use initials, not full names. Do not send photos of children.`;
  }
  if (s.step === "what") {
    if (text.length < 5) return "Please write a little more about what happened.";
    const inst = await env.DB.prepare("SELECT * FROM inst WHERE code = ?").bind(s.code).first();
    if (s.staff) {
      const r = await createCase(env, inst, { category: s.cat, danger: s.danger, what: text }, { channel: "whatsapp", reporter: s.staff });
      await save({});
      return `Thank you. Your report ${r.ref} has been sent to the school's Child Protection Officer. Add details in the SafeGuard app. Do not discuss it in WhatsApp groups.`;
    }
    const r = await speakupCreate(env, s.code, { category: s.cat, danger: s.danger, what: text }, "whatsapp", ph);
    await save({});
    return `Thank you. Your report has been sent safely to the school's Child Protection Officer.\nYour code: ${r.track}\nYour PIN: ${r.pin}\nKeep them private. Use them on the Speak Up page to see replies. You can delete this chat now.`;
  }
  await save({}); return `Send ${shared ? "SAFEGUARD" : "HI"} to start a report.`;
}

// ---------------------------------------------------------------- USSD (Africa's Talking; stateless: text is the full path)
const USSD_CATS = [["physical", "Someone hurting a child"], ["sexual", "Sexual abuse/harassment"], ["bullying", "Bullying"], ["staff", "Teacher/staff misconduct"], ["security", "Danger/attack at school"], ["other", "Other"]];
async function ussd(req, env) {
  const f = await req.formData();
  const parts = String(f.get("text") || "").split("*").filter((x, i, a) => !(x === "" && a.length === 1));
  const phone = String(f.get("phoneNumber") || "");
  const ph = await pep(env, `phone:${phone}`);
  const out = (t, end = false) => new Response(`${end ? "END" : "CON"} ${t}`, { headers: { "content-type": "text/plain" } });
  try { await rateLimit(env, `ussd:${ph}`, 30, 3600); } catch { return out("Too many attempts. Try later.", true); }
  if (!parts.length) return out("SafeGuard schools\nDanger now? Call 112\n1. Report a concern\n2. Check my report");
  if (parts[0] === "1") {
    if (parts.length === 1) return out("Enter your school's Speak Up code:");
    const inst = await env.DB.prepare("SELECT * FROM inst WHERE code = ?").bind(parts[1].toUpperCase()).first();
    if (!inst) return out("School code not found. Check the poster and dial again.", true);
    if (parts.length === 2) return out(`${inst.name.slice(0, 40)}\nWhat is it about?\n${USSD_CATS.map((c, i) => `${i + 1}. ${c[1]}`).join("\n")}`);
    const cat = USSD_CATS[int(parts[2]) - 1]; if (!cat) return out("Invalid choice.", true);
    if (parts.length === 3) return out("Is a child in danger now?\n1. Yes\n2. No");
    if (parts.length === 4) return out(`${parts[3] === "1" ? "Call 112 if you can.\n" : ""}Type what happened (where, when). Use initials:`);
    const what = parts.slice(4).join(" ").slice(0, 300);
    const r = await speakupCreate(env, inst.code, { category: cat[0], danger: parts[3] === "1", what }, "ussd", ph);
    if (env.AT_API_KEY && env.AT_USERNAME) await smsSend(env, phone, `SafeGuard: report received. Code ${r.track} PIN ${r.pin}. Keep private. Dial again and choose 2 to check.`);
    return out(`Report sent to the school safeguarding officer.\nCode: ${r.track}\nPIN: ${r.pin}\nKeep them private.`, true);
  }
  if (parts[0] === "2") {
    if (parts.length === 1) return out("Enter your report code:");
    if (parts.length === 2) return out("Enter your PIN:");
    try { const th = await speakupThread(env, { track: parts[1], pin: parts[2] }); const last = th.messages.filter(m => m.from === "school").pop(); return out(`Status: ${th.label}${last ? `\nSchool says: ${last.text.slice(0, 90)}` : ""}`, true); }
    catch { return out("Code or PIN not recognised.", true); }
  }
  return out("Invalid choice.", true);
}
async function smsSend(env, to, message) {
  try {
    const body = new URLSearchParams({ username: env.AT_USERNAME, to, message, ...(env.AT_SENDER ? { from: env.AT_SENDER } : {}) });
    await fetch(env.AT_USERNAME === "sandbox" ? "https://api.sandbox.africastalking.com/version1/messaging" : "https://api.africastalking.com/version1/messaging", { method: "POST", headers: { apiKey: env.AT_API_KEY, accept: "application/json", "content-type": "application/x-www-form-urlencoded" }, body });
  } catch (e) { console.error("sms", e.message); }
}

// ---------------------------------------------------------------- staff, Code of Conduct, micro-courses, CPD compliance (Loop 1)
async function roster(env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor", "committee", "auditor"]);
  const rows = (await env.DB.prepare("SELECT * FROM roster WHERE inst_id = ? AND active = 1 ORDER BY name").bind(u.inst_id).all()).results || [];
  const coc = (await env.DB.prepare("SELECT roster_id, MAX(signed_at) signed_at, version FROM coc WHERE inst_id = ? GROUP BY roster_id").bind(u.inst_id).all()).results || [];
  const learn = (await env.DB.prepare("SELECT * FROM learning WHERE inst_id = ?").bind(u.inst_id).all()).results || [];
  const inst = await instOf(env, u.inst_id); const s = JSON.parse(inst.settings || "{}");
  const required = s.required_courses || ["recognise-respond", "code-of-conduct", "positive-discipline"];
  const cpd = await cpdStatus(env, rows.map(r => r.email).filter(Boolean));
  return { required, staff: rows.map(r => {
    const mine = learn.filter(l => l.roster_id === r.id), done = new Set(mine.filter(l => l.completed_at).map(l => l.course));
    const signed = coc.find(c => c.roster_id === r.id);
    const missing = required.filter(c => !done.has(c));
    const assigned = mine.filter(l => !l.completed_at).map(l => ({ course: l.course, reason: l.reason, assigned_at: l.assigned_at }));
    return { ...r, coc: signed?.signed_at || null, done: [...done], assigned, missing, cpd: cpd[r.email] || null, ready: !!signed && !missing.length };
  }) };
}
async function cpdStatus(env, emails) {
  if (!env.CPD || !emails.length) return {};
  try { const r = await env.CPD.fetch("https://sg.internal/internal/sg/compliance", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ emails: emails.slice(0, 500) }) }); return r.ok ? (await r.json()).byEmail || {} : {}; }
  catch { return {}; }
}
async function rosterAdd(req, env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor"]);
  const b = await readJson(req); const list = Array.isArray(b.staff) ? b.staff : [b];
  let n = 0;
  for (const p of list.slice(0, 500)) {
    const name = str(p.name, 120); if (!name) continue;
    await env.DB.prepare("INSERT INTO roster (id, inst_id, name, job, phone_last4, email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(rid(8), u.inst_id, name, str(p.job, 60) || "teacher", str(p.phone, 20).replace(/\D/g, "").slice(-4) || null, str(p.email, 200).toLowerCase() || null, now()).run(); n++;
  }
  await audit(env, ctxOf(u), "roster.add", "", { n });
  return { ok: true, added: n };
}
async function rosterRemove(env, u, id) { need(u, ["cpo", "head", "proprietor"]); await env.DB.prepare("UPDATE roster SET active = 0 WHERE id = ? AND inst_id = ?").bind(id, u.inst_id).run(); await audit(env, ctxOf(u), "roster.remove", id); return { ok: true }; }
async function cocSign(req, env, u) {
  const b = await readJson(req);
  const r = await env.DB.prepare("SELECT * FROM roster WHERE id = ? AND inst_id = ?").bind(str(b.rosterId, 40), u.inst_id).first();
  if (!r) throw new HttpError(404, "Staff member not found");
  if (!str(b.signedName, 120)) throw new HttpError(400, "Type your full name to sign.");
  if (!b.agree) throw new HttpError(400, "Tick to confirm you have read and agree to the Code of Conduct.");
  await env.DB.prepare("INSERT INTO coc (id, inst_id, roster_id, signed_name, signed_at, version, witness_id) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(rid(8), u.inst_id, r.id, str(b.signedName, 120), now(), str(b.version, 20) || "2026.1", u.id).run();
  await audit(env, ctxOf(u), "coc.sign", r.name);
  return { ok: true };
}
async function learnDone(req, env, u) {
  const b = await readJson(req);
  const r = await env.DB.prepare("SELECT * FROM roster WHERE id = ? AND inst_id = ?").bind(str(b.rosterId, 40), u.inst_id).first();
  if (!r) throw new HttpError(404, "Staff member not found");
  const course = str(b.course, 40), score = int(b.score);
  if (score < 2) throw new HttpError(400, "Pass the check (2 out of 3) to complete the course.");
  await env.DB.prepare("INSERT INTO learning (inst_id, roster_id, course, assigned_at, reason, completed_at, score) VALUES (?, ?, ?, ?, 'self', ?, ?) ON CONFLICT(roster_id, course) DO UPDATE SET completed_at = excluded.completed_at, score = excluded.score").bind(u.inst_id, r.id, course, now(), now(), score).run();
  await audit(env, ctxOf(u), "learning.complete", r.name, { course, score });
  return { ok: true };
}
async function myRoster(env, u) { return env.DB.prepare("SELECT * FROM roster WHERE inst_id = ? AND (user_id = ? OR (email = ? AND email IS NOT NULL)) AND active = 1").bind(u.inst_id, u.id, u.email).first(); }

// ---------------------------------------------------------------- patterns → training (Loop 2)
async function detectPatterns(env) {
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const rows = (await env.DB.prepare("SELECT inst_id, category, COUNT(*) n FROM cases WHERE created_at > ? GROUP BY inst_id, category").bind(since).all()).results || [];
  let fired = 0;
  for (const r of rows) {
    const th = PATTERN_THRESHOLD[r.category] || PATTERN_THRESHOLD.default;
    if (r.n < th) continue;
    const recent = await env.DB.prepare("SELECT id FROM patterns WHERE inst_id = ? AND category = ? AND detected_at > ?").bind(r.inst_id, r.category, since).first();
    if (recent) continue;
    const course = PATTERN_COURSES[r.category] || "recognise-respond";
    await env.DB.prepare("INSERT INTO patterns (id, inst_id, category, count, window_days, detected_at, course) VALUES (?, ?, ?, ?, 30, ?, ?)").bind(rid(8), r.inst_id, r.category, r.n, now(), course).run();
    const staff = (await env.DB.prepare("SELECT id FROM roster WHERE inst_id = ? AND active = 1").bind(r.inst_id).all()).results || [];
    for (const s of staff) await env.DB.prepare("INSERT INTO learning (inst_id, roster_id, course, assigned_at, reason) VALUES (?, ?, ?, ?, ?) ON CONFLICT(roster_id, course) DO UPDATE SET assigned_at = excluded.assigned_at, reason = excluded.reason, completed_at = NULL").bind(r.inst_id, s.id, course, now(), `Pattern: ${CATEGORIES[r.category]?.label || r.category}`).run();
    await audit(env, { actor: "system", inst: r.inst_id }, "pattern.detected", r.category, { count: r.n, course });
    await notifyRoles(env, r.inst_id, ["cpo", "head", "committee"], "Pattern detected: refresher training assigned",
      `SafeGuard noticed ${r.n} concerns about "${CATEGORIES[r.category]?.label || r.category}" in the last 30 days. A 5-minute refresher ("${course}") has been assigned to all staff. Please discuss at the next School Safety Committee meeting.`);
    if (env.CPD) { try { await env.CPD.fetch("https://sg.internal/internal/sg/pattern", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "safeguarding.pattern.detected", category: r.category, course, count: r.n, state: (await instOf(env, r.inst_id)).state }) }); } catch { /* optional */ } }
    fired++;
  }
  return fired;
}
async function slaSweep(env) {
  const due = (await env.DB.prepare("SELECT id, inst_id, ref, tier, silo, silo_scope FROM cases WHERE status != 'closed' AND first_action_at IS NULL AND sla_due < ?").bind(now()).all()).results || [];
  const byInst = {};
  for (const c of due) (byInst[c.inst_id] ||= []).push(c);
  for (const [inst, list] of Object.entries(byInst)) await notifyRoles(env, inst, ["cpo", "deputy_cpo", "head"], `${list.length} concern(s) past their response time`, `These concerns have had no recorded action within their response time: ${list.map(c => c.silo ? "(sealed case)" : c.ref).join(", ")}.`);
  const br = (await env.DB.prepare("SELECT * FROM breaches WHERE status = 'suspected' AND deadline < ?").bind(hours(24)).all()).results || [];
  for (const b of br) await notifyRoles(env, b.inst_id, ["head", "proprietor"], "Data breach assessment due within 24 hours", `A suspected breach (${b.kind}) detected ${b.detected_at} must be assessed. NDPC notification deadline: ${b.deadline}.`, true);
  return { overdue: due.length, breaches: br.length };
}

// ---------------------------------------------------------------- dashboards and dossier (Loop 4)
async function stats(env, u) {
  need(u, [...CASE_ROLES, "committee", "auditor"]);
  const q = (sql, ...v) => env.DB.prepare(sql).bind(u.inst_id, ...v).all().then(r => r.results || []);
  const since = new Date(Date.now() - 365 * 86400_000).toISOString();
  const [byCat, byTier, byStatus, sla, refs, open, pats] = await Promise.all([
    q("SELECT category, COUNT(*) n FROM cases WHERE inst_id = ? AND created_at > ? GROUP BY category", since),
    q("SELECT tier, COUNT(*) n FROM cases WHERE inst_id = ? AND created_at > ? GROUP BY tier", since),
    q("SELECT status, COUNT(*) n FROM cases WHERE inst_id = ? GROUP BY status"),
    env.DB.prepare("SELECT COUNT(*) total, SUM(CASE WHEN first_action_at IS NOT NULL AND first_action_at <= sla_due THEN 1 ELSE 0 END) on_time, SUM(CASE WHEN first_action_at IS NULL AND sla_due < ? AND status != 'closed' THEN 1 ELSE 0 END) overdue FROM cases WHERE inst_id = ? AND created_at > ?").bind(now(), u.inst_id, since).all().then(r => r.results || []),
    q("SELECT agency, COUNT(*) n, SUM(CASE WHEN outcome = 'accepted' THEN 1 ELSE 0 END) accepted FROM referrals WHERE inst_id = ? GROUP BY agency"),
    q("SELECT COUNT(*) n FROM cases WHERE inst_id = ? AND status != 'closed'"),
    q("SELECT category, count, detected_at, course FROM patterns WHERE inst_id = ? ORDER BY detected_at DESC LIMIT 10")
  ]);
  return { byCat, byTier, byStatus, sla: sla[0] || {}, refs, open: open[0]?.n || 0, patterns: pats };
}
async function dossier(env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor", "committee", "auditor"]);
  const inst = await instOf(env, u.inst_id);
  const [st, ros, chk, vis, br] = await Promise.all([stats(env, { ...u, role: "auditor" }), roster(env, { ...u, role: "auditor" }),
    env.DB.prepare("SELECT * FROM checklist WHERE inst_id = ?").bind(u.inst_id).all().then(r => r.results || []),
    env.DB.prepare("SELECT COUNT(*) n, COUNT(DISTINCT substr(in_at,1,10)) days FROM visitors WHERE inst_id = ? AND in_at > ?").bind(u.inst_id, new Date(Date.now() - 90 * 86400_000).toISOString()).first(),
    env.DB.prepare("SELECT kind, detected_at, status, notified_ndpc_at FROM breaches WHERE inst_id = ? ORDER BY detected_at DESC LIMIT 20").bind(u.inst_id).all().then(r => r.results || [])]);
  const staff = ros.staff, n = staff.length || 1;
  await audit(env, ctxOf(u, "public"), "dossier.generate");
  return { inst: { name: inst.name, state: STATES[inst.state]?.name, lga: inst.lga, tier: inst.tier, code: inst.code }, generated: now(), stats: st,
    staff: { total: staff.length, coc: staff.filter(s => s.coc).length, ready: staff.filter(s => s.ready).length, pct_coc: Math.round(100 * staff.filter(s => s.coc).length / n), pct_ready: Math.round(100 * staff.filter(s => s.ready).length / n), cpd_certified: staff.filter(s => s.cpd?.certificates?.length).length },
    checklist: CHECKLIST.map(([k, label]) => ({ key: k, label, ...(chk.find(c => c.item === k) || { status: "not_started" }) })), visitors: vis, breaches: br, law: stateLaw(inst.state) };
}

// ---------------------------------------------------------------- visitors, checklist, directory, breaches, admin
async function visitorsList(env, u, url) {
  need(u, ["security", "cpo", "deputy_cpo", "head", "proprietor", "committee"]);
  const day = str(url.searchParams.get("day"), 10) || now().slice(0, 10);
  return { visitors: (await env.DB.prepare("SELECT v.*, u.name logged_by_name FROM visitors v LEFT JOIN users u ON u.id = v.logged_by WHERE v.inst_id = ? AND substr(in_at,1,10) = ? ORDER BY in_at DESC").bind(u.inst_id, day).all()).results || [] };
}
async function visitorIn(req, env, u) {
  need(u, ["security", "cpo", "deputy_cpo", "head", "proprietor"]);
  const b = await readJson(req); if (!str(b.name, 120)) throw new HttpError(400, "Enter the visitor's name.");
  const id = rid(8);
  await env.DB.prepare("INSERT INTO visitors (id, inst_id, name, phone_last4, org, purpose, host, id_checked, badge, in_at, logged_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, u.inst_id, str(b.name, 120), str(b.phone, 20).replace(/\D/g, "").slice(-4) || null, str(b.org, 120), str(b.purpose, 200), str(b.host, 120), b.idChecked ? 1 : 0, str(b.badge, 20), now(), u.id).run();
  return { ok: true, id };
}
async function visitorOut(env, u, id) { need(u, ["security", "cpo", "deputy_cpo", "head", "proprietor"]); await env.DB.prepare("UPDATE visitors SET out_at = ? WHERE id = ? AND inst_id = ?").bind(now(), id, u.inst_id).run(); return { ok: true }; }
async function checklistGet(env, u) { need(u, [...CASE_ROLES, "committee", "auditor"]); const rows = (await env.DB.prepare("SELECT * FROM checklist WHERE inst_id = ?").bind(u.inst_id).all()).results || []; return { items: CHECKLIST.map(([k, l]) => ({ key: k, label: l, ...(rows.find(r => r.item === k) || { status: "not_started" }) })) }; }
async function checklistSet(req, env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor", "committee"]);
  const b = await readJson(req); if (!CHECKLIST.find(c => c[0] === b.item)) throw new HttpError(400, "Unknown item");
  await env.DB.prepare("INSERT INTO checklist (inst_id, item, status, evidence, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(inst_id, item) DO UPDATE SET status = excluded.status, evidence = excluded.evidence, updated_at = excluded.updated_at, updated_by = excluded.updated_by")
    .bind(u.inst_id, b.item, ["done", "in_progress", "not_started"].includes(b.status) ? b.status : "in_progress", str(b.evidence, 500), now(), u.name || u.email).run();
  await audit(env, ctxOf(u), "checklist.update", b.item, { status: b.status });
  return { ok: true };
}
async function directoryGet(env, u) {
  const inst = await instOf(env, u.inst_id); const zone = STATES[inst.state]?.naptip_zone;
  const rows = (await env.DB.prepare("SELECT * FROM directory WHERE (inst_id IS NULL OR inst_id = ?) AND (state IS NULL OR state = ?) AND (zone IS NULL OR zone = ?) ORDER BY agency, inst_id IS NULL").bind(u.inst_id, inst.state, zone).all()).results || [];
  const replaced = new Set(rows.map(r => r.replaces).filter(Boolean));
  return { state: STATES[inst.state]?.name, zone, entries: rows.filter(r => !replaced.has(r.id)).map(r => ({ ...r, verified: !!r.verified_at, local: !!r.inst_id })), agencies: AGENCIES };
}
async function directorySave(req, env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor"]);
  const b = await readJson(req); const inst = await instOf(env, u.inst_id);
  if (!AGENCIES[b.agency] || !str(b.name, 200)) throw new HttpError(400, "Choose the agency and enter a name.");
  if (b.id) {
    const ex = await env.DB.prepare("SELECT * FROM directory WHERE id = ?").bind(b.id).first();
    if (!ex) throw new HttpError(404, "Not found");
    if (ex.inst_id && ex.inst_id !== u.inst_id) throw new HttpError(403, "Not yours");
    if (!ex.inst_id) { // national entry: the school keeps its own verified copy
      await env.DB.prepare("DELETE FROM directory WHERE inst_id = ? AND replaces = ?").bind(u.inst_id, ex.id).run();
      await env.DB.prepare("INSERT INTO directory (id, inst_id, state, zone, agency, name, phone, email, web, address, source, verified_by, verified_at, notes, created_at, replaces) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(rid(8), u.inst_id, inst.state, b.agency, str(b.name, 200), str(b.phone, 80) || ex.phone, str(b.email, 120) || ex.email, str(b.web, 200) || ex.web, str(b.address, 300) || ex.address, ex.source, b.verified ? u.name || u.email : null, b.verified ? now() : null, str(b.notes, 300), now(), ex.id).run();
    } else await env.DB.prepare("UPDATE directory SET agency = ?, name = ?, phone = ?, email = ?, web = ?, address = ?, notes = ?, verified_by = ?, verified_at = ? WHERE id = ?")
      .bind(b.agency, str(b.name, 200), str(b.phone, 80), str(b.email, 120), str(b.web, 200), str(b.address, 300), str(b.notes, 300), b.verified ? u.name || u.email : null, b.verified ? now() : null, b.id).run();
  } else await env.DB.prepare("INSERT INTO directory (id, inst_id, state, agency, name, phone, email, web, address, source, verified_by, verified_at, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'school', ?, ?, ?, ?)")
    .bind(rid(8), u.inst_id, inst.state, b.agency, str(b.name, 200), str(b.phone, 80), str(b.email, 120), str(b.web, 200), str(b.address, 300), b.verified ? u.name || u.email : null, b.verified ? now() : null, str(b.notes, 300), now()).run();
  await audit(env, ctxOf(u), "directory.save", b.agency, { verified: !!b.verified });
  return { ok: true };
}
async function breachesGet(env, u) { need(u, ["head", "proprietor", "cpo"]); return { breaches: (await env.DB.prepare("SELECT * FROM breaches WHERE inst_id = ? ORDER BY detected_at DESC").bind(u.inst_id).all()).results || [] }; }
async function breachSave(req, env, u) {
  need(u, ["head", "proprietor", "cpo"]);
  const b = await readJson(req);
  if (b.id) {
    await env.DB.prepare("UPDATE breaches SET status = ?, notes = ?, assessed_by = ?, notified_ndpc_at = COALESCE(?, notified_ndpc_at), ndpc_ref = COALESCE(?, ndpc_ref) WHERE id = ? AND inst_id = ?")
      .bind(["suspected", "not_a_breach", "contained", "notified", "closed"].includes(b.status) ? b.status : "suspected", str(b.notes, 3000), u.email, b.status === "notified" ? now() : null, str(b.ndpcRef, 80) || null, b.id, u.inst_id).run();
  } else {
    await env.DB.prepare("INSERT INTO breaches (id, inst_id, detected_at, kind, detail, status, deadline, notes) VALUES (?, ?, ?, 'manual', ?, 'suspected', ?, ?)").bind(rid(8), u.inst_id, now(), str(b.detail, 500) || "Reported by staff", hours(72), str(b.notes, 3000)).run();
  }
  await audit(env, ctxOf(u), "breach.update", b.id || "new", { status: b.status });
  return { ok: true };
}
async function auditGet(env, u, url) {
  need(u, ["head", "proprietor", "auditor"]);
  const rows = (await env.DB.prepare("SELECT at, actor, role, action, target, basis, hash FROM audit WHERE inst_id = ? ORDER BY id DESC LIMIT ?").bind(u.inst_id, Math.min(int(url.searchParams.get("n"), 200), 1000)).all()).results || [];
  return { audit: rows.map(r => ({ ...r, target: r.action.startsWith("case") && u.role === "auditor" ? "(case)" : r.target })) };
}
async function verifyChain(env) {
  const rows = (await env.DB.prepare("SELECT * FROM audit ORDER BY id").all()).results || [];
  let prev = "genesis";
  for (const r of rows) {
    const h = await sha256(prev + JSON.stringify({ at: r.at, inst: r.inst_id, actor: r.actor, role: r.role, action: r.action, target: r.target, basis: r.basis, detail: r.detail }));
    if (r.prev !== prev || r.hash !== h) return { ok: false, brokenAt: r.id, entries: rows.length };
    prev = r.hash;
  }
  return { ok: true, entries: rows.length };
}
async function instSettings(req, env, u) {
  const inst = await instOf(env, u.inst_id);
  if (req.method === "GET") return { inst: { ...inst, settings: JSON.parse(inst.settings || "{}") }, users: ["head", "proprietor", "cpo"].includes(u.role) ? (await env.DB.prepare("SELECT id, email, name, role, phone_last4, active, last_login FROM users WHERE inst_id = ? ORDER BY role, name").bind(u.inst_id).all()).results : undefined };
  need(u, ["head", "proprietor", "cpo"]);
  const b = await readJson(req); const s = JSON.parse(inst.settings || "{}");
  if (Array.isArray(b.requiredCourses)) s.required_courses = b.requiredCourses.slice(0, 12).map(x => str(x, 40));
  if (Array.isArray(b.alertNumbers)) s.alert_numbers = b.alertNumbers.slice(0, 5).map(x => str(x, 20).replace(/\D/g, "")).filter(Boolean);
  await env.DB.prepare("UPDATE inst SET name = COALESCE(?, name), lga = COALESCE(?, lga), address = COALESCE(?, address), phone = COALESCE(?, phone), settings = ? WHERE id = ?").bind(str(b.name, 200) || null, str(b.lga, 80) || null, str(b.address, 300) || null, str(b.phone, 40) || null, JSON.stringify(s), u.inst_id).run();
  await audit(env, ctxOf(u), "inst.settings");
  return { ok: true };
}
async function userSave(req, env, u) {
  need(u, ["head", "proprietor", "cpo"]);
  const b = await readJson(req);
  const role = ROLES[b.role] ? b.role : "staff";
  if (["head", "proprietor"].includes(role) && !["head", "proprietor"].includes(u.role)) throw new HttpError(403, "Only the Head or Proprietor can add those roles.");
  const email = str(b.email, 200).toLowerCase(); if (!/@/.test(email)) throw new HttpError(400, "Enter an email address.");
  const phone = str(b.phone, 20).replace(/\D/g, "").replace(/^0/, "234");
  const ex = await env.DB.prepare("SELECT id FROM users WHERE email = ? AND inst_id = ?").bind(email, u.inst_id).first();
  if (ex) await env.DB.prepare("UPDATE users SET name = ?, role = ?, active = ?, phone_hash = COALESCE(?, phone_hash), phone_last4 = COALESCE(?, phone_last4) WHERE id = ?").bind(str(b.name, 120), role, b.active === false ? 0 : 1, phone ? await pep(env, `phone:${phone}`) : null, phone ? phone.slice(-4) : null, ex.id).run();
  else {
    const id = rid(8);
    await env.DB.prepare("INSERT INTO users (id, inst_id, email, phone_hash, phone_last4, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(id, u.inst_id, email, phone ? await pep(env, `phone:${phone}`) : null, phone ? phone.slice(-4) : null, str(b.name, 120), role, now()).run();
    await env.DB.prepare("INSERT INTO roster (id, inst_id, name, job, email, user_id, created_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM roster WHERE inst_id = ? AND email = ?)").bind(rid(8), u.inst_id, str(b.name, 120) || email, role, email, id, now(), u.inst_id, email).run();
    await mail(env, email, "You have been added to SafeGuard", `You have been added to SafeGuard for your school as: ${ROLES[role]}. Sign in with this email at ${env.SITE_URL || ""}. You will get a one-time code; no password is needed.`);
  }
  await audit(env, ctxOf(u), "user.save", email, { role });
  return { ok: true };
}
async function platformInst(req, env, u) {
  if (!u.isAdmin) throw new HttpError(403, "Platform admins only");
  if (req.method === "GET") return { institutions: (await env.DB.prepare("SELECT i.id, i.name, i.code, i.state, i.tier, i.created_at, (SELECT COUNT(*) FROM users WHERE inst_id = i.id) users, (SELECT COUNT(*) FROM cases WHERE inst_id = i.id) + (SELECT COUNT(*) FROM roster WHERE inst_id = i.id) + (SELECT COUNT(*) FROM visitors WHERE inst_id = i.id) + (SELECT COUNT(*) FROM coc WHERE inst_id = i.id) + (SELECT COUNT(*) FROM users WHERE inst_id = i.id AND last_login IS NOT NULL) used FROM inst i ORDER BY created_at DESC").all()).results };
  const b = await readJson(req);
  if (!str(b.name, 200) || !STATES[b.state] || !["basic", "senior", "tertiary", "mixed"].includes(b.tier)) throw new HttpError(400, "Enter the name, state and level.");
  const email = str(b.headEmail, 200).toLowerCase(); if (!/@/.test(email)) throw new HttpError(400, "Enter the Head's email.");
  const cpo = str(b.cpoEmail, 200).toLowerCase();
  if (cpo && !/@/.test(cpo)) throw new HttpError(400, "Check the Child Protection Officer's email.");
  if (cpo && cpo === email) throw new HttpError(400, "The Child Protection Officer must be a different person from the Head. Leave the CPO blank for now; the Head can add them later in Settings.");
  const name = str(b.name, 200);
  if (await env.DB.prepare("SELECT 1 FROM inst WHERE lower(name) = lower(?) AND state = ?").bind(name, b.state).first()) throw new HttpError(409, "A school with this name already exists in this state. Check the list below.");
  const id = rid(8); let c; for (let i = 0; i < 5; i++) { c = code(6); if (!await env.DB.prepare("SELECT 1 FROM inst WHERE code = ?").bind(c).first()) break; }
  const stmts = [
    env.DB.prepare("INSERT INTO inst (id, name, code, state, lga, tier, settings, created_at) VALUES (?, ?, ?, ?, ?, ?, '{}', ?)").bind(id, name, c, b.state, str(b.lga, 80), b.tier, now()),
    env.DB.prepare("INSERT INTO users (id, inst_id, email, name, role, created_at) VALUES (?, ?, ?, ?, 'head', ?)").bind(rid(8), id, email, str(b.headName, 120), now()) ];
  if (cpo) stmts.push(env.DB.prepare("INSERT INTO users (id, inst_id, email, name, role, created_at) VALUES (?, ?, ?, ?, 'cpo', ?)").bind(rid(8), id, cpo, str(b.cpoName, 120), now()));
  await env.DB.batch(stmts);   // all or nothing: no half-created schools
  await audit(env, { actor: u.email, role: "platform", inst: id }, "inst.create", c);
  await mail(env, email, "Your school is set up on SafeGuard", `${name} is now on SafeGuard. Your Speak Up code is ${c}. Sign in with this email at ${env.SITE_URL || ""} to add staff and your Child Protection Officer.`);
  return { ok: true, id, code: c };
}
// Remove a school that was set up by mistake. Only possible while it has never been used: no case, staff roster,
// visitor, Code of Conduct record or sign-in. Anything with records can never be removed this way. The audit log keeps the removal.
async function platformInstRemove(env, u, id) {
  if (!u.isAdmin) throw new HttpError(403, "Platform admins only");
  const i = await env.DB.prepare("SELECT id, name, code FROM inst WHERE id = ?").bind(id).first();
  if (!i) throw new HttpError(404, "Not found");
  const used = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM cases WHERE inst_id = ?1) + (SELECT COUNT(*) FROM roster WHERE inst_id = ?1) + (SELECT COUNT(*) FROM visitors WHERE inst_id = ?1) + (SELECT COUNT(*) FROM coc WHERE inst_id = ?1) + (SELECT COUNT(*) FROM users WHERE inst_id = ?1 AND last_login IS NOT NULL) n").bind(id).first();
  if (used?.n) throw new HttpError(409, "This school has been used, so it cannot be removed.");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE inst_id = ?)").bind(id),
    env.DB.prepare("DELETE FROM users WHERE inst_id = ?").bind(id),
    env.DB.prepare("DELETE FROM checklist WHERE inst_id = ?").bind(id),
    env.DB.prepare("DELETE FROM directory WHERE inst_id = ?").bind(id),
    env.DB.prepare("DELETE FROM inst WHERE id = ?").bind(id) ]);
  await audit(env, { actor: u.email, role: "platform", inst: id }, "inst.remove", `${i.code} ${i.name}`.slice(0, 200));
  return { ok: true };
}

// ---------------------------------------------------------------- HTTP
function cors(req, env) {
  const o = req.headers.get("origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  const ok = !o || o === new URL(req.url).origin || allowed.includes(o) || (env.DEV_SHOW_CODE === "true" && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o));
  return { ok, headers: { "Access-Control-Allow-Origin": ok && o ? o : allowed[0] || "*", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS", "Access-Control-Allow-Headers": "content-type, authorization", "Access-Control-Max-Age": "86400", Vary: "Origin",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } };
}
// The app itself is served from this Worker (same address as the API), with strict security headers.
const CSP = "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
function asset(a, path) {
  return new Response(a.b, { headers: { "content-type": a.t, "cache-control": path === "/sw.js" || path === "/" || path.endsWith(".html") ? "no-cache" : "public, max-age=300",
    "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "permissions-policy": "geolocation=(), microphone=(), camera=(self)", "strict-transport-security": "max-age=31536000" } });
}
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, "") || "/", M = req.method;
    const c = cors(req, env);
    const ok = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...c.headers, "content-type": "application/json" } });
    if (M === "OPTIONS") return new Response(null, { status: 204, headers: c.headers });
    try {
      if (M === "GET" && typeof ASSETS !== "undefined") { const a = ASSETS[path === "/" ? "/index.html" : path]; if (a) return asset(a, path); }
      if (path === "/health") return ok({ ok: true, vault: !!env.VAULT_KEY, db: !!env.DB, cpd: !!env.CPD, whatsapp: !!(env.WA_TOKEN && env.WA_APP_SECRET), ussd: !!env.USSD_PATH_TOKEN, sms: !!env.AT_API_KEY, relay: !!env.RELAY_SECRET });
      await ensureSchema(env);
      if (path === "/wa") return await waWebhook(req, env, url);
      if (env.USSD_PATH_TOKEN && path === `/ussd/${env.USSD_PATH_TOKEN}` && M === "POST") return await ussd(req, env);
      if (!c.ok) throw new HttpError(403, "Origin not allowed");
      if (path === "/meta") return ok(meta());
      const ip = await pep(env, `ip:${clientIp(req, env)}`);
      let m;
      if ((m = path.match(/^\/speakup\/([A-Z0-9]{4,12})$/i)) && M === "GET") return ok(await speakupInfo(env, m[1]));
      if ((m = path.match(/^\/speakup\/([A-Z0-9]{4,12})$/i)) && M === "POST") return ok(await speakupCreate(env, m[1], await readJson(req), "speakup", ip));
      if (path === "/speakup-thread" && M === "POST") return ok(await speakupThread(env, await readJson(req)));
      if (path === "/speakup-reply" && M === "POST") { await rateLimit(env, `sur:${ip}`, 20, 3600); return ok(await speakupReply(env, await readJson(req))); }
      if (path === "/auth/start" && M === "POST") { await rateLimit(env, `as:${ip}`, 20, 3600); return ok(await authStart(req, env)); }
      if (path === "/auth/verify" && M === "POST") { await rateLimit(env, `av:${ip}`, 30, 3600); return ok(await authVerify(req, env)); }

      const u = await currentUser(req, env);
      if (path === "/auth/switch" && M === "POST") {   // same person, another institution (e.g. a proprietor of several schools)
        const b = await readJson(req); const to = await env.DB.prepare("SELECT * FROM users WHERE id = ? AND email = ? AND active = 1").bind(str(b.userId, 40), u.email).first();
        if (!to) throw new HttpError(404, "Account not found");
        await env.DB.prepare("UPDATE sessions SET user_id = ? WHERE hash = ?").bind(to.id, await sha256((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""))).run();
        await audit(env, ctxOf(to), "auth.switch"); return ok({ ok: true });
      }
      if (path === "/auth/logout" && M === "POST") { await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND hash = ?").bind(u.id, await sha256((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""))).run(); return ok({ ok: true }); }
      if (path === "/me") { const inst = u.inst_id ? await instOf(env, u.inst_id) : null; const r = u.inst_id ? await myRoster(env, u) : null;
        const accounts = (await env.DB.prepare("SELECT u.id, u.role, i.name inst FROM users u LEFT JOIN inst i ON i.id = u.inst_id WHERE u.email = ? AND u.active = 1").bind(u.email).all()).results || [];
        return ok({ accounts: accounts.length > 1 ? accounts : undefined, user: { id: u.id, email: u.email, name: u.name, role: u.role, isAdmin: u.isAdmin, roleLabel: ROLES[u.role] || "Platform admin" }, inst: inst && { id: inst.id, name: inst.name, code: inst.code, state: inst.state, stateName: STATES[inst.state]?.name, tier: inst.tier }, rosterId: r?.id || null, vault: !!env.VAULT_KEY }); }
      if (path === "/platform/institutions") return ok(await platformInst(req, env, u));
      if ((m = path.match(/^\/platform\/institutions\/([a-z0-9]{4,16})$/i)) && M === "DELETE") return ok(await platformInstRemove(env, u, m[1]));
      if (!u.inst_id) throw new HttpError(403, "Platform admins cannot open school records.");
      if (path === "/cases" && M === "POST") { const b = await readJson(req); const inst = await instOf(env, u.inst_id); return ok(await createCase(env, inst, b, { channel: b.offline ? "offline" : "web", reporter: u.id, user: u })); }
      if (path === "/cases" && M === "GET") return ok(await listCases(env, u, url));
      if ((m = path.match(/^\/cases\/([a-f0-9]{24})$/))) { if (M === "GET") return ok(await getCase(env, u, m[1], url.searchParams.get("basis"))); if (M === "PUT") return ok(await updateCase(req, env, u, m[1])); }
      if ((m = path.match(/^\/cases\/([a-f0-9]{24})\/notes$/)) && M === "POST") return ok(await postNote(req, env, u, m[1]));
      if ((m = path.match(/^\/cases\/([a-f0-9]{24})\/referrals$/)) && M === "POST") return ok(await addReferral(req, env, u, m[1]));
      if ((m = path.match(/^\/cases\/([a-f0-9]{24})\/packet$/)) && M === "POST") return ok(await packetLog(req, env, u, m[1]));
      if ((m = path.match(/^\/referrals\/([a-f0-9]{20})$/)) && M === "PUT") return ok(await updateReferral(req, env, u, m[1]));
      if ((m = path.match(/^\/files\/([a-f0-9]{20})$/)) && M === "GET") return ok(await getFile(env, u, m[1]));
      if (path === "/stats") return ok(await stats(env, u));
      if (path === "/dossier") return ok(await dossier(env, u));
      if (path === "/staff" && M === "GET") return ok(await roster(env, u));
      if (path === "/staff" && M === "POST") return ok(await rosterAdd(req, env, u));
      if ((m = path.match(/^\/staff\/([a-f0-9]{16})$/)) && M === "DELETE") return ok(await rosterRemove(env, u, m[1]));
      if ((m = path.match(/^\/staff\/([a-f0-9]{16})\/compliance-status$/)) && M === "GET") { need(u, [...CASE_ROLES, "committee", "auditor"]); const r = await roster(env, u); return ok(r.staff.find(s => s.id === m[1]) || {}); }
      if (path === "/coc" && M === "POST") return ok(await cocSign(req, env, u));
      if (path === "/learning" && M === "POST") return ok(await learnDone(req, env, u));
      if (path === "/visitors" && M === "GET") return ok(await visitorsList(env, u, url));
      if (path === "/visitors" && M === "POST") return ok(await visitorIn(req, env, u));
      if ((m = path.match(/^\/visitors\/([a-f0-9]{16})\/out$/)) && M === "POST") return ok(await visitorOut(env, u, m[1]));
      if (path === "/checklist" && M === "GET") return ok(await checklistGet(env, u));
      if (path === "/checklist" && M === "PUT") return ok(await checklistSet(req, env, u));
      if (path === "/directory" && M === "GET") return ok(await directoryGet(env, u));
      if (path === "/directory" && M === "POST") return ok(await directorySave(req, env, u));
      if (path === "/breaches" && M === "GET") return ok(await breachesGet(env, u));
      if (path === "/breaches" && M === "POST") return ok(await breachSave(req, env, u));
      if (path === "/audit" && M === "GET") return ok(await auditGet(env, u, url));
      if (path === "/audit/verify" && M === "GET") { need(u, ["head", "proprietor", "auditor"]); return ok(await verifyChain(env)); }
      if (path === "/settings") return ok(await instSettings(req, env, u));
      if (path === "/users" && M === "POST") return ok(await userSave(req, env, u));
      throw new HttpError(404, "Not found");
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e.stack || e);
      return ok({ error: status === 500 ? "Something went wrong on the server." : e.message }, status);
    }
  },
  async scheduled(event, env, ctx) {
    await ensureSchema(env);
    ctx.waitUntil((async () => { await slaSweep(env); await detectPatterns(env); await env.DB.prepare("DELETE FROM sessions WHERE expires < ?").bind(Date.now()).run();
      await env.DB.prepare("DELETE FROM visitors WHERE in_at < ?").bind(new Date(Date.now() - 365 * 86400_000).toISOString()).run(); await env.DB.prepare("DELETE FROM wa WHERE updated_at < ?").bind(new Date(Date.now() - 86400_000).toISOString()).run(); })());
  }
};
