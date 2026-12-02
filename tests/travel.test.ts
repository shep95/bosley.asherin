import { describe, expect, it } from "vitest";
import { shapeCarnival, shapeCoaches, shapeFares, shapeNcl } from "../src/desk/server/travel";

describe("travel, from the operators", () => {
  it("keeps only priced fares, cheapest first, each linked to the airline", () => {
    const out = shapeFares("DUB", [
      { outbound: { arrivalAirport: { iataCode: "ACE", name: "Lanzarote", countryName: "Spain", city: { countryCode: "es" } }, departureDate: "2026-12-11T15:55:00", price: { value: 22.99, currencyCode: "EUR" }, flightNumber: "FR7124" } },
      { outbound: { arrivalAirport: { iataCode: "STN", name: "London Stansted", countryName: "United Kingdom", city: { countryCode: "gb" } }, departureDate: "2026-12-09T06:30:00", price: { value: 14.99, currencyCode: "EUR" } } },
      { outbound: { arrivalAirport: { iataCode: "XXX" }, departureDate: "2026-12-09T06:30:00" } },
    ]);
    expect(out.map((f) => f.code)).toEqual(["STN", "ACE"]);
    expect(out[1]!.iso2).toBe("ES");
    expect(out[1]!.url).toContain("originIata=DUB&destinationIata=ACE");
    expect(out[1]!.url).toContain("dateOut=2026-12-11");
  });
  it("reads a coach route's fare range in whatever currency the operator quotes", () => {
    const out = shapeCoaches("a", [
      { name: "Paris", country: "FR", uuid: "p", min_duration: 735, price: { EUR: { min: 45.87, avg: 58.38, max: 95.37 } }, transportation_category: ["bus"] },
      { name: "Boston, MA", country: "US", uuid: "b", price: { USD: { min: 19.99 } } },
      { name: "Nowhere", uuid: "n" },
    ]);
    expect(out.map((c) => [c.to, c.currency, c.min])).toEqual([["Boston, MA", "USD", 19.99], ["Paris", "EUR", 45.87]]);
  });
  it("never lists a sailing without a fare", () => {
    expect(shapeCarnival([{ itineraryTitle: "A", leadSailing: { fromPrice: 0 } }, { itineraryTitle: "B", itineraryURL: "/itinerary/b", leadSailing: { fromPrice: 173, fromPriceCurrency: "USD", departureDate: "2028-09-04T00:00:00.000Z" } }])).toEqual([expect.objectContaining({ title: "B", price: 173, sails: "2028-09-04", url: "https://www.carnival.com/itinerary/b" })]);
    expect(shapeNcl([{ title: "C" }, { title: "D", combinedPrice: 259, currencyCode: "USD", duration: { days: 4 } }])).toHaveLength(1);
  });
});
