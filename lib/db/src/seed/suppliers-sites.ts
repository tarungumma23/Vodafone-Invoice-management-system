import { daysAgo, PERIODS, seasonal, between, round2, rand } from "./helpers";

export interface SupplierSeed {
  supplierId: string;
  name: string;
  markets: string[];
  currency: string;
  contacts: { name: string; role: string; email: string }[];
}

export const supplierSeeds: SupplierSeed[] = [
  {
    supplierId: "SUP-EON",
    name: "E.ON Energie Deutschland",
    markets: ["DE"],
    currency: "EUR",
    contacts: [
      { name: "Petra Held", role: "Key Account Manager", email: "petra.held@eon.example" },
      { name: "Billing Desk", role: "Billing Operations", email: "b2b-billing@eon.example" },
    ],
  },
  {
    supplierId: "SUP-ENBW",
    name: "EnBW Energie Baden-Württemberg",
    markets: ["DE"],
    currency: "EUR",
    contacts: [{ name: "Ralf Steiner", role: "Corporate Sales", email: "ralf.steiner@enbw.example" }],
  },
  {
    supplierId: "SUP-VATT",
    name: "Vattenfall Europe Sales",
    markets: ["DE"],
    currency: "EUR",
    contacts: [{ name: "Ines Krüger", role: "Account Director", email: "ines.krueger@vattenfall.example" }],
  },
  {
    supplierId: "SUP-EDF",
    name: "EDF Energy (B2B)",
    markets: ["UK"],
    currency: "GBP",
    contacts: [
      { name: "James Whitmore", role: "Corporate Account Manager", email: "james.whitmore@edf.example" },
    ],
  },
  {
    supplierId: "SUP-BGB",
    name: "British Gas Business",
    markets: ["UK"],
    currency: "GBP",
    contacts: [{ name: "Sally Hunter", role: "Service Manager", email: "sally.hunter@bgb.example" }],
  },
  {
    supplierId: "SUP-SSE",
    name: "SSE Energy Solutions",
    markets: ["UK"],
    currency: "GBP",
    contacts: [{ name: "Ewan McGregor", role: "Billing Lead", email: "ewan.mcgregor@sse.example" }],
  },
];

export interface TariffSeed {
  tariffCode: string;
  supplierId: string;
  name: string;
  market: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  unitRate: number;
  unit: string;
  status: string;
}

/** Contract commodity rates (per kWh). */
export const tariffSeeds: TariffSeed[] = [
  { tariffCode: "TAR-EON-C24", supplierId: "SUP-EON", name: "E.ON Corporate Fixed FY26", market: "DE", effectiveFrom: "2025-04-01", effectiveTo: "2026-03-31", unitRate: 0.284, unit: "EUR/kWh", status: "EXPIRED" },
  { tariffCode: "TAR-EON-C27", supplierId: "SUP-EON", name: "E.ON Corporate Fixed FY27", market: "DE", effectiveFrom: "2026-04-01", effectiveTo: null, unitRate: 0.2745, unit: "EUR/kWh", status: "ACTIVE" },
  { tariffCode: "TAR-ENBW-I26", supplierId: "SUP-ENBW", name: "EnBW Industrie Flex", market: "DE", effectiveFrom: "2025-01-01", effectiveTo: null, unitRate: 0.2691, unit: "EUR/kWh", status: "ACTIVE" },
  { tariffCode: "TAR-VATT-G26", supplierId: "SUP-VATT", name: "Vattenfall Grün Business", market: "DE", effectiveFrom: "2025-07-01", effectiveTo: null, unitRate: 0.2818, unit: "EUR/kWh", status: "ACTIVE" },
  { tariffCode: "TAR-EDF-F26", supplierId: "SUP-EDF", name: "EDF Fixed Business FY26", market: "UK", effectiveFrom: "2025-04-01", effectiveTo: null, unitRate: 0.2412, unit: "GBP/kWh", status: "ACTIVE" },
  { tariffCode: "TAR-BGB-P26", supplierId: "SUP-BGB", name: "BG Business Plus", market: "UK", effectiveFrom: "2025-10-01", effectiveTo: null, unitRate: 0.2367, unit: "GBP/kWh", status: "ACTIVE" },
  { tariffCode: "TAR-SSE-S26", supplierId: "SUP-SSE", name: "SSE Secure Supply", market: "UK", effectiveFrom: "2025-06-01", effectiveTo: null, unitRate: 0.2455, unit: "GBP/kWh", status: "ACTIVE" },
];

export function tariffFor(supplierId: string, period: string): TariffSeed {
  const candidates = tariffSeeds.filter((t) => t.supplierId === supplierId);
  const start = `${period}-15`;
  return (
    candidates.find(
      (t) => t.effectiveFrom <= start && (!t.effectiveTo || t.effectiveTo >= start),
    ) ?? candidates[candidates.length - 1]!
  );
}

/** Non-commodity components as a share of commodity, plus standing charge per month. */
export const marketComponents = {
  DE: { network: 0.31, levy: 0.18, standing: 118, vat: 0.19 },
  UK: { network: 0.27, levy: 0.09, standing: 92, vat: 0.2 },
} as const;

export interface SiteSeed {
  siteId: string;
  name: string;
  market: "DE" | "UK";
  siteType: string;
  status: string;
  city: string;
  address: string;
  commissionedAt: string;
  supplierIds: string[];
  monthlyKwh: number;
  identifierType: string;
  identifier: string;
}

const DE_TYPES: [string, number][] = [
  ["TOWER", 3600],
  ["TOWER", 3400],
  ["TOWER", 3900],
  ["ROOFTOP", 2100],
  ["ROOFTOP", 2400],
  ["SHOP", 4900],
  ["SHOP", 5300],
  ["OFFICE", 26400],
  ["OFFICE", 31800],
  ["DATA_CENTRE", 232000],
  ["EXCHANGE", 61500],
  ["EXCHANGE", 58800],
  ["TOWER", 3520],
  ["ROOFTOP", 2260],
  ["SHOP", 5100],
  ["TOWER", 3750],
];

const UK_TYPES: [string, number][] = [
  ["TOWER", 3300],
  ["TOWER", 3560],
  ["ROOFTOP", 2050],
  ["SHOP", 4700],
  ["SHOP", 5050],
  ["OFFICE", 24800],
  ["OFFICE", 29500],
  ["DATA_CENTRE", 208000],
  ["EXCHANGE", 56200],
  ["TOWER", 3410],
  ["ROOFTOP", 2180],
  ["SHOP", 4880],
];

const DE_CITIES = ["Düsseldorf", "Berlin", "München", "Hamburg", "Frankfurt", "Köln", "Stuttgart", "Leipzig"];
const UK_CITIES = ["London", "Newbury", "Manchester", "Birmingham", "Leeds", "Glasgow", "Bristol"];
const DE_SUPPLIERS = ["SUP-EON", "SUP-ENBW", "SUP-VATT"];
const UK_SUPPLIERS = ["SUP-EDF", "SUP-BGB", "SUP-SSE"];

function siteName(market: string, type: string, i: number, city: string): string {
  const label =
    type === "TOWER"
      ? "Radio Tower"
      : type === "ROOFTOP"
        ? "Rooftop Cell"
        : type === "SHOP"
          ? "Retail Store"
          : type === "OFFICE"
            ? "Campus Office"
            : type === "DATA_CENTRE"
              ? "Data Centre"
              : "Network Exchange";
  return `${city} ${label} ${String(i + 1).padStart(2, "0")}`;
}

export const siteSeeds: SiteSeed[] = [
  ...DE_TYPES.map(([type, kwh], i) => {
    const city = DE_CITIES[i % DE_CITIES.length]!;
    return {
      siteId: `DE-S${String(i + 1).padStart(3, "0")}`,
      name: siteName("DE", type, i, city),
      market: "DE" as const,
      siteType: type,
      status: i === 15 ? "PENDING" : "ACTIVE",
      city,
      address: `${city}, Energiestraße ${10 + i}`,
      commissionedAt: `${2008 + (i % 12)}-0${1 + (i % 9)}-15`,
      supplierIds: [DE_SUPPLIERS[i % 3]!],
      monthlyKwh: kwh,
      identifierType: "MALO",
      identifier: `MALO-${400000 + i * 137}`,
    };
  }),
  ...UK_TYPES.map(([type, kwh], i) => {
    const city = UK_CITIES[i % UK_CITIES.length]!;
    return {
      siteId: `UK-S${String(i + 1).padStart(3, "0")}`,
      name: siteName("UK", type, i, city),
      market: "UK" as const,
      siteType: type,
      status: i === 11 ? "DECOMMISSIONED" : "ACTIVE",
      city,
      address: `${city}, Connect Park ${i + 2}`,
      commissionedAt: `${2010 + (i % 10)}-0${1 + (i % 9)}-01`,
      supplierIds: [UK_SUPPLIERS[i % 3]!],
      monthlyKwh: kwh,
      identifierType: "MPAN",
      identifier: `MPAN-${1200000 + i * 251}`,
    };
  }),
];

export function meterRowsFor(site: SiteSeed) {
  const main = {
    meterId: `${site.siteId}-M1`,
    siteId: site.siteId,
    type: site.siteType === "DATA_CENTRE" ? "HV_INTERVAL" : "AMR",
    status: site.status === "DECOMMISSIONED" ? "INACTIVE" : "ACTIVE",
    identifier: site.identifier,
    identifierType: site.identifierType,
    lastReadingAt: daysAgo(site.status === "DECOMMISSIONED" ? 92 : 1),
    source: "VEB",
  };
  const extra =
    site.siteType === "DATA_CENTRE" || site.siteType === "OFFICE"
      ? [
          {
            meterId: `${site.siteId}-M2`,
            siteId: site.siteId,
            type: "SUBMETER",
            status: "ACTIVE",
            identifier: `${site.identifier}-S`,
            identifierType: site.identifierType,
            lastReadingAt: daysAgo(1),
            source: "VEB",
          },
        ]
      : [];
  return [main, ...extra];
}

/** Consumption facts per site+period. ~5% of periods use estimated reads. */
export function consumptionRowsFor(site: SiteSeed) {
  return PERIODS.map((period) => {
    const base = site.monthlyKwh * seasonal(period) * between(0.94, 1.06);
    const billed = round2(base * between(0.985, 1.02));
    const estimated = rand() < 0.07;
    return {
      id: `${site.siteId}:${period}`,
      siteId: site.siteId,
      period,
      billedKwh: billed,
      meteredKwh: estimated ? null : round2(base),
      estimatedKwh: estimated ? round2(base * 0.97) : null,
    };
  });
}
