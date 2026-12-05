/** where every name on the desk leads: one place per country, network and company */
export const toCountry = (iso2: string) => `/global/country?c=${encodeURIComponent(iso2)}`;
export const toNetwork = (asn: number | string) => `/global/entity?as=${String(asn).replace(/^AS/i, "")}`;
export const toCompany = (q: string) => `/global/entity?q=${encodeURIComponent(q)}`;
export const toInfra = (iso2: string) => `/global/infra?country=${encodeURIComponent(iso2)}`;
export const toGov = (iso2: string, host?: string) => `/global/gov?country=${encodeURIComponent(iso2)}${host ? `&host=${encodeURIComponent(host)}` : ""}`;
