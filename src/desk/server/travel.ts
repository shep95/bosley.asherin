/**
 * Travel, straight from the operators. No API keys and no reseller in
 * between: each figure is the fare the carrier itself is publishing right
 * now, and every row links to the carrier's own booking page.
 *
 *  flights  Ryanair's public fare finder (the cheapest seat to each place it
 *           flies from an airport, over the next thirty days).
 *  coaches  FlixBus's public route data (every place reachable from a city,
 *           with the lowest, usual and highest fare), in 40-odd countries.
 *  cruises  Carnival's and Norwegian's own sailing searches (lead-in fare
 *           per person).
 *  airlines Wikidata: every airline of a country that has an IATA code and a
 *           website, for the many countries the fare sources do not reach.
 *
 * Fares are what the operator quoted when asked; they move, and the final
 * price is always the operator's.
 */
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

async function getJson<T>(url: string, headers: Record<string, string> = {}, timeout = 12_000): Promise<T> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json", ...headers }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`the operator answered ${res.status}`);
  return (await res.json()) as T;
}
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/* ------------------------------------------------------------- flights */

interface RyAirport { code: string; name: string; country?: { code?: string; name?: string }; coordinates?: { latitude: number; longitude: number } }
export interface Airport { code: string; name: string; iso2: string }

/** Every airport Ryanair flies from. */
export async function airports(): Promise<{ airports: Airport[]; source: string }> {
  const rows = await getJson<RyAirport[]>("https://www.ryanair.com/api/views/locate/5/airports/en/active");
  const list = rows
    .filter((a) => /^[A-Z]{3}$/.test(a.code) && a.country?.code)
    .map((a) => ({ code: a.code, name: a.name, iso2: a.country!.code!.toUpperCase() }))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!list.length) throw new Error("no airports");
  return { airports: list, source: "Ryanair" };
}

interface RyFare { outbound?: { departureAirport?: { name?: string }; arrivalAirport?: { iataCode?: string; name?: string; countryName?: string; city?: { countryCode?: string } }; departureDate?: string; price?: { value?: number; currencyCode?: string }; flightNumber?: string } }
export interface Fare { to: string; code: string; country: string; iso2: string | null; date: string; price: number; currency: string; flight: string | null; url: string }

export function shapeFares(from: string, rows: RyFare[]): Fare[] {
  return rows
    .map((r) => r.outbound)
    .filter((o): o is NonNullable<RyFare["outbound"]> => !!o?.arrivalAirport?.iataCode && typeof o.price?.value === "number" && !!o.departureDate)
    .map((o) => {
      const date = o.departureDate!.slice(0, 10);
      const code = o.arrivalAirport!.iataCode!;
      return {
        to: o.arrivalAirport!.name ?? code,
        code,
        country: o.arrivalAirport!.countryName ?? "",
        iso2: o.arrivalAirport!.city?.countryCode?.toUpperCase() ?? null,
        date: o.departureDate!,
        price: o.price!.value!,
        currency: o.price!.currencyCode ?? "EUR",
        flight: o.flightNumber ?? null,
        url: `https://www.ryanair.com/gb/en/trip/flights/select?adults=1&dateOut=${date}&originIata=${from}&destinationIata=${code}`,
      };
    })
    .sort((a, b) => a.price - b.price);
}

/** The cheapest seat to every place Ryanair flies from one airport, over the next thirty days. */
export async function flights(from: string) {
  const d = await getJson<{ fares?: RyFare[] }>(`https://www.ryanair.com/api/farfnd/v4/oneWayFares?departureAirportIataCode=${from}&outboundDepartureDateFrom=${day(1)}&outboundDepartureDateTo=${day(31)}&currency=EUR&limit=200`);
  const fares = shapeFares(from, d.fares ?? []);
  return { from, fares, window: [day(1), day(31)], source: "Ryanair's own fare finder", currency: "EUR" };
}

/* ------------------------------------------------------------- coaches */

interface FlixCity { id?: string; name?: string; country?: string; is_flixbus_city?: boolean }
export async function coachCities(q: string) {
  const rows = await getJson<FlixCity[]>(`https://global.api.flixbus.com/search/autocomplete/cities?q=${encodeURIComponent(q)}&lang=en&flixbus_cities_only=true`);
  return { cities: rows.filter((c) => c.id && c.name).slice(0, 8).map((c) => ({ id: c.id!, name: c.name!, iso2: (c.country ?? "").toUpperCase() })), source: "FlixBus" };
}

interface FlixReach { name?: string; country?: string; uuid?: string; min_duration?: number; price?: Record<string, { min?: number; avg?: number; max?: number }>; transportation_category?: string[] }
export interface Coach { to: string; id: string; iso2: string; minutes: number | null; min: number; usual: number | null; max: number | null; currency: string; by: string[]; url: string }

export function shapeCoaches(from: string, rows: FlixReach[]): Coach[] {
  const ride = day(7).split("-").reverse().join(".");
  return rows
    .map((r) => {
      const [currency, p] = Object.entries(r.price ?? {})[0] ?? [];
      if (!r.uuid || !r.name || !currency || typeof p?.min !== "number") return null;
      return {
        to: r.name,
        id: r.uuid,
        iso2: (r.country ?? "").toUpperCase(),
        minutes: typeof r.min_duration === "number" ? Math.round(r.min_duration) : null,
        min: p.min,
        usual: p.avg ?? null,
        max: p.max ?? null,
        currency,
        by: r.transportation_category ?? [],
        url: `https://shop.global.flixbus.com/search?departureCity=${from}&arrivalCity=${r.uuid}&rideDate=${ride}`,
      };
    })
    .filter((c): c is Coach => c != null)
    .sort((a, b) => a.min - b.min);
}

/** Everywhere a coach goes from one city, with the fare range FlixBus publishes for the route. */
export async function coaches(from: string) {
  const d = await getJson<{ result?: FlixReach[] }>(`https://global.api.flixbus.com/cms/cities/${from}/reachable?language=en&limit=120`);
  return { from, routes: shapeCoaches(from, d.result ?? []), source: "FlixBus's own route data" };
}

/* ------------------------------------------------------------- cruises */

export interface Cruise { line: string; title: string; from: string; region: string | null; nights: number | null; ship: string | null; price: number; currency: string; sails: string | null; url: string }

interface CarnivalItin { itineraryTitle?: string; departurePortName?: string; regionName?: string; dur?: number; shipName?: string; itineraryURL?: string; leadSailing?: { fromPrice?: number; fromPriceCurrency?: string; departureDate?: string } }
interface NclItin { title?: string; startingLocation?: string; destinations?: { title?: string }[]; duration?: { days?: number }; ship?: { title?: string }; currencyCode?: string; combinedPrice?: number; code?: string }

export function shapeCarnival(rows: CarnivalItin[]): Cruise[] {
  return rows
    .filter((i) => i.itineraryTitle && typeof i.leadSailing?.fromPrice === "number" && i.leadSailing.fromPrice > 0)
    .map((i) => ({
      line: "Carnival",
      title: i.itineraryTitle!,
      from: i.departurePortName ?? "",
      region: i.regionName ?? null,
      nights: i.dur ?? null,
      ship: i.shipName ?? null,
      price: i.leadSailing!.fromPrice!,
      currency: i.leadSailing!.fromPriceCurrency ?? "USD",
      sails: i.leadSailing!.departureDate?.slice(0, 10) ?? null,
      url: i.itineraryURL?.startsWith("/") ? `https://www.carnival.com${i.itineraryURL}` : "https://www.carnival.com/cruise-search",
    }));
}
export function shapeNcl(rows: NclItin[]): Cruise[] {
  return rows
    .filter((i) => i.title && typeof i.combinedPrice === "number" && i.combinedPrice > 0)
    .map((i) => ({
      line: "Norwegian",
      title: i.title!,
      from: i.startingLocation ?? "",
      region: i.destinations?.[0]?.title ?? null,
      nights: i.duration?.days ?? null,
      ship: i.ship?.title ?? null,
      price: i.combinedPrice!,
      currency: i.currencyCode ?? "USD",
      sails: null,
      url: "https://www.ncl.com/vacations",
    }));
}

/** Sailings on sale now, cheapest first, from the cruise lines' own searches. */
export async function cruises() {
  const CARNIVAL = "https://www.carnival.com/cruisesearch/api/search?pageNumber=1&numadults=2&sort=fromprice&showBest=true&async=true&currency=USD&locality=1";
  type CarnivalAnswer = { results?: { itineraries?: CarnivalItin[] }; options?: { dest?: { code?: string; label?: string; enabled?: boolean }[] } };
  const [c, n] = await Promise.allSettled([
    getJson<CarnivalAnswer>(`${CARNIVAL}&pagesize=30`, {}, 20_000),
    getJson<{ itineraries?: NclItin[] }>("https://www.ncl.com/api/v2/vacations/search?pageSize=60", {}, 20_000),
  ]);
  // the cheapest sailings are all short Caribbean ones, so each other part of the world is asked for by name
  const elsewhere = c.status === "fulfilled" ? (c.value.options?.dest ?? []).filter((d) => d.code && /^[A-Z0-9]{1,4}$/.test(d.code) && d.enabled !== false && !/caribbean|bahamas|mexic|baja/i.test(d.label ?? "")).slice(0, 12) : [];
  const more = await Promise.allSettled(elsewhere.map((d) => getJson<CarnivalAnswer>(`${CARNIVAL}&pagesize=5&dest=${d.code}`, {}, 12_000)));
  const carnival = [...(c.status === "fulfilled" ? c.value.results?.itineraries ?? [] : []), ...more.flatMap((m) => (m.status === "fulfilled" ? m.value.results?.itineraries ?? [] : []))];
  const list = [...shapeCarnival(carnival), ...(n.status === "fulfilled" ? shapeNcl(n.value.itineraries ?? []) : [])];
  if (!list.length) throw new Error("no cruise line answered");
  const seen = new Set<string>();
  const sailings = list.filter((x) => (seen.has(`${x.line}${x.title}${x.ship}`) ? false : (seen.add(`${x.line}${x.title}${x.ship}`), true))).sort((a, b) => a.price - b.price);
  return { sailings, lines: [c.status === "fulfilled" && "Carnival", n.status === "fulfilled" && "Norwegian"].filter(Boolean), source: "Carnival's and Norwegian Cruise Line's own sailing searches; lead-in fare per person, two sharing, taxes and fees extra" };
}

/* ------------------------------------------------------------ airlines */

/** Every airline of a country on the public record, with its own website. */
export async function airlines(iso2: string) {
  // an IATA airline designator is what makes a record an airline here: no class walk, so the query stays quick
  const q = `SELECT DISTINCT ?aLabel ?site ?iata WHERE { ?c wdt:P297 "${iso2}". ?a wdt:P17 ?c; wdt:P229 ?iata; wdt:P856 ?site; rdfs:label ?aLabel. FILTER(LANG(?aLabel) = "en") FILTER NOT EXISTS { ?a wdt:P576 ?end } } LIMIT 80`;
  const d = await getJson<{ results?: { bindings?: { aLabel?: { value: string }; site?: { value: string }; iata?: { value: string } }[] } }>(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, { "user-agent": "BosleyGlobalDesk/2.0 (+https://bosley.asherin.com)" }, 20_000);
  const seen = new Set<string>();
  const list = (d.results?.bindings ?? [])
    .map((b) => ({ name: b.aLabel?.value ?? "", iata: b.iata?.value ?? "", url: b.site?.value ?? "" }))
    .filter((a) => a.name && !/^Q\d+$/.test(a.name) && /^https?:\/\//.test(a.url) && (seen.has(a.name) ? false : (seen.add(a.name), true)))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { airlines: list, source: "Wikidata" };
}
