/**
 * Every nation's intelligence services and national cyber agencies that are
 * on the public record: the names governments themselves publish. Names
 * only; nothing here is secret. A country that is missing has no service
 * the desk could name with confidence, not no service.
 */
type Row = [country: string, name: string, short?: string];

const parse = (text: string): Row[] =>
  text
    .trim()
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const [country, rest] = line.split(": ");
      return rest!.split("; ").map((item) => {
        const m = item.match(/^(.*?)(?: \(([^)]+)\))?$/)!;
        return [country!, m[1]!, m[2]] as Row;
      });
    });

export const INTELLIGENCE = parse(`
US: Central Intelligence Agency (CIA); National Security Agency (NSA); Defense Intelligence Agency (DIA); Federal Bureau of Investigation (FBI); National Geospatial-Intelligence Agency (NGA); National Reconnaissance Office (NRO); Office of the Director of National Intelligence (ODNI)
GB: Secret Intelligence Service (MI6); Security Service (MI5); Government Communications Headquarters (GCHQ); Defence Intelligence (DI)
CA: Canadian Security Intelligence Service (CSIS); Communications Security Establishment (CSE)
AU: Australian Secret Intelligence Service (ASIS); Australian Security Intelligence Organisation (ASIO); Australian Signals Directorate (ASD); Office of National Intelligence (ONI)
NZ: New Zealand Security Intelligence Service (NZSIS); Government Communications Security Bureau (GCSB)
IE: Defence Forces Directorate of Military Intelligence (J2); Garda Crime and Security Branch
FR: Direction générale de la Sécurité extérieure (DGSE); Direction générale de la Sécurité intérieure (DGSI); Direction du Renseignement militaire (DRM)
DE: Bundesnachrichtendienst (BND); Bundesamt für Verfassungsschutz (BfV); Militärischer Abschirmdienst (MAD)
IT: Agenzia Informazioni e Sicurezza Esterna (AISE); Agenzia Informazioni e Sicurezza Interna (AISI)
ES: Centro Nacional de Inteligencia (CNI)
PT: Serviço de Informações de Segurança (SIS); Serviço de Informações Estratégicas de Defesa (SIED)
NL: Algemene Inlichtingen- en Veiligheidsdienst (AIVD); Militaire Inlichtingen- en Veiligheidsdienst (MIVD)
BE: State Security Service (VSSE); General Intelligence and Security Service (ADIV-SGRS)
LU: Service de renseignement de l'État (SRE)
CH: Federal Intelligence Service (NDB)
AT: Directorate of State Security and Intelligence (DSN); Heeresnachrichtenamt (HNaA)
SE: Swedish Security Service (Säpo); Military Intelligence and Security Service (MUST); National Defence Radio Establishment (FRA)
NO: Norwegian Intelligence Service (NIS); Police Security Service (PST)
DK: Danish Security and Intelligence Service (PET); Danish Defence Intelligence Service (FE)
FI: Finnish Security and Intelligence Service (Supo); Finnish Defence Intelligence Agency
IS: National Security Unit of the National Commissioner of Police
PL: Foreign Intelligence Agency (AW); Internal Security Agency (ABW); Military Intelligence Service (SWW)
CZ: Security Information Service (BIS); Office for Foreign Relations and Information (ÚZSI); Military Intelligence (VZ)
SK: Slovak Information Service (SIS)
HU: Information Office (IH); Constitution Protection Office (AH)
RO: Romanian Intelligence Service (SRI); Foreign Intelligence Service (SIE)
BG: State Agency for National Security (DANS); State Intelligence Agency (DAR)
GR: National Intelligence Service (EYP)
CY: Cyprus Intelligence Service (KYP)
MT: Malta Security Service (MSS)
HR: Security and Intelligence Agency (SOA)
SI: Slovene Intelligence and Security Agency (SOVA)
RS: Security Intelligence Agency (BIA)
BA: Intelligence-Security Agency (OSA)
ME: National Security Agency (ANB)
MK: Intelligence Agency (AR); National Security Agency (ANB)
AL: State Intelligence Service (SHISH)
XK: Kosovo Intelligence Agency (AKI)
EE: Estonian Foreign Intelligence Service (VLA); Estonian Internal Security Service (KAPO)
LV: Constitution Protection Bureau (SAB); State Security Service (VDD)
LT: State Security Department (VSD); Second Investigation Department (AOTD)
UA: Security Service of Ukraine (SBU); Foreign Intelligence Service (SZRU); Main Directorate of Intelligence (HUR)
MD: Security and Intelligence Service (SIS)
BY: State Security Committee (KGB)
RU: Federal Security Service (FSB); Foreign Intelligence Service (SVR); Main Directorate of the General Staff (GRU)
GE: State Security Service of Georgia (SSSG); Georgian Intelligence Service (GIS)
AM: National Security Service (NSS); Foreign Intelligence Service (FIS)
AZ: State Security Service (DTX); Foreign Intelligence Service (XKX)
KZ: National Security Committee (KNB)
UZ: State Security Service (DXX)
KG: State Committee for National Security (GKNB)
TJ: State Committee for National Security (GKNB)
TM: Ministry for National Security (MNB)
MN: General Intelligence Agency (GIA)
TR: National Intelligence Organization (MİT)
IL: Mossad; Israel Security Agency (Shin Bet); Military Intelligence Directorate (Aman)
IR: Ministry of Intelligence (MOIS); IRGC Intelligence Organization
IQ: Iraqi National Intelligence Service (INIS)
SA: General Intelligence Presidency (GIP); Presidency of State Security
AE: State Security Department; Signals Intelligence Agency (SIA)
QA: Qatar State Security
KW: Kuwait State Security (KSS)
BH: National Security Agency (NSA)
OM: Internal Security Service (ISS)
JO: General Intelligence Directorate (GID)
LB: General Directorate of General Security; Directorate of Military Intelligence
SY: General Intelligence Service
YE: Political Security Organization (PSO)
PS: General Intelligence Service (GIS)
EG: General Intelligence Service (GIS); National Security Agency (NSA)
LY: Libyan Intelligence Service
TN: National Intelligence Centre
DZ: General Directorate of Documentation and External Security (DGDSE); General Directorate of Internal Security (DGSI)
MA: General Directorate for Studies and Documentation (DGED); General Directorate for Territorial Surveillance (DGST)
IN: Research and Analysis Wing (R&AW); Intelligence Bureau (IB); National Technical Research Organisation (NTRO); Defence Intelligence Agency (DIA)
PK: Inter-Services Intelligence (ISI); Intelligence Bureau (IB)
BD: National Security Intelligence (NSI); Directorate General of Forces Intelligence (DGFI)
LK: State Intelligence Service (SIS)
NP: National Investigation Department (NID)
BT: Royal Bhutan Police Intelligence
MV: National Counter Terrorism Centre
AF: General Directorate of Intelligence (GDI)
CN: Ministry of State Security (MSS); Intelligence Bureau of the Joint Staff Department
TW: National Security Bureau (NSB); Military Intelligence Bureau (MIB)
JP: Cabinet Intelligence and Research Office (CIRO); Public Security Intelligence Agency (PSIA); Defense Intelligence Headquarters (DIH)
KR: National Intelligence Service (NIS); Defense Intelligence Agency (KDIA)
KP: Reconnaissance General Bureau (RGB); Ministry of State Security
VN: General Department of Defence Intelligence (TC2)
TH: National Intelligence Agency (NIA)
MY: Malaysian External Intelligence Organisation (MEIO); Special Branch
SG: Security and Intelligence Division (SID); Internal Security Department (ISD)
ID: State Intelligence Agency (BIN); Strategic Intelligence Agency (BAIS)
PH: National Intelligence Coordinating Agency (NICA)
MM: Office of the Chief of Military Security Affairs (OCMSA)
KH: General Department of Research and Intelligence
BN: Internal Security Department (ISD)
TL: National Intelligence Service (SNI)
NG: National Intelligence Agency (NIA); Department of State Services (DSS); Defence Intelligence Agency (DIA)
GH: National Intelligence Bureau (NIB)
KE: National Intelligence Service (NIS)
ET: National Intelligence and Security Service (NISS)
SO: National Intelligence and Security Agency (NISA)
SD: General Intelligence Service (GIS)
SS: National Security Service (NSS)
UG: Internal Security Organisation (ISO); External Security Organisation (ESO); Defence Intelligence and Security (DIS)
TZ: Tanzania Intelligence and Security Service (TISS)
RW: National Intelligence and Security Service (NISS)
BI: National Intelligence Service (SNR)
CD: National Intelligence Agency (ANR)
AO: State Intelligence and Security Service (SINSE); External Intelligence Service (SIE)
ZM: Zambia Security Intelligence Service (ZSIS)
ZW: Central Intelligence Organisation (CIO)
MZ: State Information and Security Service (SISE)
MW: National Intelligence Service (NIS)
BW: Directorate of Intelligence and Security (DIS)
NA: Namibia Central Intelligence Service (NCIS)
ZA: State Security Agency (SSA); Defence Intelligence
LS: National Security Service (NSS)
MU: National Security Service (NSS)
SN: National Intelligence Delegation (DRN)
CI: National Intelligence Coordination (CNR)
CM: General Directorate of External Research (DGRE)
TD: National State Security Agency (ANSE)
GM: State Intelligence Services (SIS)
SL: Central Intelligence and Security Unit (CISU)
LR: National Security Agency (NSA)
BR: Brazilian Intelligence Agency (ABIN)
AR: Secretariat of State Intelligence (SIDE)
CL: National Intelligence Agency (ANI)
CO: National Intelligence Directorate (DNI)
PE: National Intelligence Directorate (DINI)
EC: Centre for Strategic Intelligence (CIES)
BO: Directorate of State Intelligence (DIDES)
UY: Secretariat of Strategic State Intelligence (SIEE)
PY: National Intelligence Secretariat (SNI)
VE: Bolivarian National Intelligence Service (SEBIN); General Directorate of Military Counterintelligence (DGCIM)
CU: Intelligence Directorate (DI)
MX: National Intelligence Centre (CNI)
GT: Secretariat of Strategic Intelligence (SIE)
SV: State Intelligence Agency (OIE)
HN: National Directorate of Investigation and Intelligence (DNII)
PA: National Security Council
DO: National Department of Investigations (DNI)
JM: Major Organised Crime and Anti-Corruption Agency (MOCA)
TT: Strategic Services Agency (SSA)
FJ: Fiji Intelligence Service
PG: National Intelligence Organization (NIO)
`);

export const CYBER = parse(`
US: Cybersecurity and Infrastructure Security Agency (CISA); United States Cyber Command (USCYBERCOM)
GB: National Cyber Security Centre (NCSC); National Cyber Force (NCF)
CA: Canadian Centre for Cyber Security (CCCS)
AU: Australian Cyber Security Centre (ACSC)
NZ: National Cyber Security Centre (NCSC)
IE: National Cyber Security Centre (NCSC)
FR: Agence nationale de la sécurité des systèmes d'information (ANSSI); Commandement de la cyberdéfense (COMCYBER)
DE: Bundesamt für Sicherheit in der Informationstechnik (BSI); Cyber and Information Domain Service (CIR)
IT: Agenzia per la Cybersicurezza Nazionale (ACN)
ES: Instituto Nacional de Ciberseguridad (INCIBE); Centro Criptológico Nacional (CCN-CERT); Mando Conjunto del Ciberespacio (MCCE)
PT: Centro Nacional de Cibersegurança (CNCS)
NL: Nationaal Cyber Security Centrum (NCSC-NL); Defence Cyber Command (DCC)
BE: Centre for Cybersecurity Belgium (CCB)
LU: Computer Incident Response Center Luxembourg (CIRCL)
CH: Federal Office for Cybersecurity (BACS)
AT: Computer Emergency Response Team Austria (CERT.at)
SE: National Cyber Security Centre (NCSC-SE)
NO: Norwegian National Security Authority (NSM)
DK: Centre for Cyber Security (CFCS)
FI: National Cyber Security Centre Finland (NCSC-FI)
IS: CERT-IS
PL: NASK CSIRT (CERT Polska); Cyberspace Defence Forces (WOC)
CZ: National Cyber and Information Security Agency (NÚKIB)
SK: National Security Authority (NBÚ, SK-CERT)
HU: National Cyber Security Institute (NKI)
RO: National Cyber Security Directorate (DNSC)
BG: CERT Bulgaria
GR: National Cybersecurity Authority
CY: Digital Security Authority (DSA)
MT: CSIRTMalta
HR: Information Systems Security Bureau (ZSIS); CARNET National CERT
SI: Government Information Security Office (URSIV); SI-CERT
RS: National CERT of Serbia (SRB-CERT)
AL: National Cyber Security Authority (AKSK)
EE: Information System Authority (RIA)
LV: CERT.LV
LT: National Cyber Security Centre (NKSC)
UA: State Service of Special Communications and Information Protection (SSSCIP); CERT-UA
MD: Agency for Cyber Security
BY: Operational and Analytical Centre (OAC)
RU: National Coordination Centre for Computer Incidents (NKTsKI)
GE: Digital Governance Agency (CERT.GOV.GE)
AM: Information Systems Agency of Armenia
AZ: State Service for Special Communication and Information Security
KZ: State Technical Service (KZ-CERT)
UZ: Cybersecurity Center (UZCERT)
TR: Cybersecurity Directorate; National Cyber Incident Response Centre (USOM)
IL: Israel National Cyber Directorate (INCD); Unit 8200
IR: Supreme Council of Cyberspace; Passive Defence Organization
SA: National Cybersecurity Authority (NCA)
AE: UAE Cybersecurity Council
QA: National Cyber Security Agency (NCSA)
KW: National Cyber Security Center (NCSC)
BH: National Cyber Security Centre (NCSC)
OM: Oman National CERT (OCERT)
JO: National Cyber Security Center (NCSC)
EG: Egyptian Computer Emergency Readiness Team (EG-CERT)
TN: National Cyber Security Agency (ANCS)
MA: General Directorate of Information Systems Security (DGSSI)
DZ: Information Systems Security Agency (ASSI)
IN: Indian Computer Emergency Response Team (CERT-In); National Critical Information Infrastructure Protection Centre (NCIIPC); Defence Cyber Agency (DCyA)
PK: National Computer Emergency Response Team (PKCERT)
BD: National Cyber Security Agency (NCSA)
LK: Sri Lanka CERT
NP: National Cyber Security Center
CN: Cyberspace Administration of China (CAC); National Computer Network Emergency Response Technical Team (CNCERT/CC)
TW: Administration for Cyber Security (ACS)
HK: Hong Kong Computer Emergency Response Team Coordination Centre (HKCERT)
JP: National Cybersecurity Office (NCO); JPCERT Coordination Center (JPCERT/CC)
KR: Korea Internet & Security Agency (KISA); National Cyber Security Center (NCSC)
MN: National Cyber Security Center
VN: National Cyber Security Center (NCSC)
TH: National Cyber Security Agency (NCSA)
MY: National Cyber Security Agency (NACSA); CyberSecurity Malaysia
SG: Cyber Security Agency of Singapore (CSA)
ID: National Cyber and Crypto Agency (BSSN)
PH: National Computer Emergency Response Team (NCERT)
KH: Cambodia Computer Emergency Response Team (CamCERT)
BN: Cyber Security Brunei (CSB)
NG: Nigeria Computer Emergency Response Team (ngCERT)
GH: Cyber Security Authority (CSA)
KE: National Kenya Computer Incident Response Team (KE-CIRT/CC)
ET: Information Network Security Administration (INSA)
UG: Uganda National CERT (CERT.UG)
TZ: Tanzania Computer Emergency Response Team (TZ-CERT)
RW: National Cyber Security Authority (NCSA)
ZA: Cybersecurity Hub
ZM: Zambia Computer Incident Response Team (ZM-CIRT)
BW: Botswana Computer Incident Response Team (BwCIRT)
MU: Computer Emergency Response Team of Mauritius (CERT-MU)
SN: School and Agency for Cybersecurity (SENUM)
CI: Côte d'Ivoire Computer Emergency Response Team (CI-CERT)
CM: National Agency for Information and Communication Technologies (ANTIC)
BR: Institutional Security Cabinet (CTIR Gov); Cyber Defence Command (ComDCiber)
AR: National CERT (CERT.ar)
CL: National Cybersecurity Agency (ANCI)
CO: Colombian Cyber Emergency Response Group (ColCERT)
PE: National Digital Security Centre (CNSD)
EC: EcuCERT
UY: CERTuy
PY: CERT-PY
MX: National Cyber Incident Response Centre (CERT-MX)
CR: CSIRT-CR
PA: CSIRT Panama
DO: National Cybersecurity Centre (CNCS)
JM: Jamaica Cyber Incident Response Team (JaCIRT)
TT: Trinidad and Tobago Cyber Security Incident Response Team (TT-CSIRT)
EU: European Union Agency for Cybersecurity (ENISA); CERT-EU
XX: NATO Cooperative Cyber Defence Centre of Excellence (CCDCOE); Forum of Incident Response and Security Teams (FIRST)
`);
