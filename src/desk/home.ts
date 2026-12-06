import { countryByIso } from "./catalog";
import { OUTLETS } from "./outlets";

/**
 * Where a reader starts. No country is the default for everyone: the desk
 * opens on the reader's own country, read from the browser's language
 * setting or clock (nothing is looked up, nothing is sent). When neither
 * says, it opens on a different country each day, so no nation is "home"
 * by design.
 */
const ZONES: Record<string, string> = {
  "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Paris": "FR", "Europe/Berlin": "DE", "Europe/Madrid": "ES", "Europe/Rome": "IT", "Europe/Amsterdam": "NL",
  "Europe/Brussels": "BE", "Europe/Zurich": "CH", "Europe/Vienna": "AT", "Europe/Stockholm": "SE", "Europe/Oslo": "NO", "Europe/Copenhagen": "DK", "Europe/Helsinki": "FI",
  "Europe/Warsaw": "PL", "Europe/Prague": "CZ", "Europe/Budapest": "HU", "Europe/Bucharest": "RO", "Europe/Athens": "GR", "Europe/Lisbon": "PT", "Europe/Kyiv": "UA",
  "Europe/Kiev": "UA", "Europe/Moscow": "RU", "Europe/Istanbul": "TR", "Asia/Tokyo": "JP", "Asia/Seoul": "KR", "Asia/Shanghai": "CN", "Asia/Hong_Kong": "HK",
  "Asia/Taipei": "TW", "Asia/Singapore": "SG", "Asia/Kuala_Lumpur": "MY", "Asia/Jakarta": "ID", "Asia/Manila": "PH", "Asia/Bangkok": "TH", "Asia/Ho_Chi_Minh": "VN",
  "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Karachi": "PK", "Asia/Dhaka": "BD", "Asia/Dubai": "AE", "Asia/Riyadh": "SA", "Asia/Tehran": "IR",
  "Asia/Jerusalem": "IL", "Asia/Baghdad": "IQ", "Asia/Almaty": "KZ", "Asia/Tashkent": "UZ", "Asia/Kathmandu": "NP", "Asia/Colombo": "LK",
  "Africa/Lagos": "NG", "Africa/Cairo": "EG", "Africa/Johannesburg": "ZA", "Africa/Nairobi": "KE", "Africa/Accra": "GH", "Africa/Addis_Ababa": "ET",
  "Africa/Casablanca": "MA", "Africa/Algiers": "DZ", "Africa/Kinshasa": "CD", "Africa/Dar_es_Salaam": "TZ", "Africa/Kampala": "UG",
  "America/Sao_Paulo": "BR", "America/Argentina/Buenos_Aires": "AR", "America/Bogota": "CO", "America/Lima": "PE", "America/Santiago": "CL", "America/Caracas": "VE",
  "America/Mexico_City": "MX", "America/Toronto": "CA", "America/Vancouver": "CA", "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US",
  "America/Los_Angeles": "US", "America/Havana": "CU", "America/Jamaica": "JM", "Australia/Sydney": "AU", "Australia/Melbourne": "AU", "Pacific/Auckland": "NZ",
};

/** The reader's own country when the device says it (time zone, then language), else null. */
export function ownCountry(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && ZONES[zone]) return ZONES[zone]!;
    for (const tag of navigator.languages ?? [navigator.language]) {
      const region = new Intl.Locale(tag).maximize().region;
      if (region && countryByIso.has(region)) return region;
    }
  } catch {
    /* an old browser */
  }
  return null;
}

export function homeCountry(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && ZONES[zone]) return ZONES[zone]!;
    for (const tag of navigator.languages ?? [navigator.language]) {
      const region = new Intl.Locale(tag).maximize().region;
      if (region && countryByIso.has(region)) return region;
    }
  } catch {
    /* an old browser: fall through to the daily country */
  }
  const pool = Object.keys(OUTLETS).filter((iso) => countryByIso.has(iso)).sort();
  return pool[Math.floor(Date.now() / 86_400_000) % pool.length] ?? "KE";
}
