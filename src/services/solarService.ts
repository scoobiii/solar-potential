import { PVGISResponse, SolarCalculationResult } from "../types";

const PVGIS_API_BASE = "https://re.jrc.ec.europa.eu/api/v5_2/PVcalc";

export async function fetchSolarPotential(
  lat: number,
  lon: number,
  peakPower: number,
  systemLoss: number = 14,
  mountingPlace: "building" | "free" = "building"
): Promise<SolarCalculationResult> {
  const params = new URLSearchParams({
    lat: lat.toString(),
    lon: lon.toString(),
    peakpower: peakPower.toString(),
    loss: systemLoss.toString(),
    mountingplace: mountingPlace,
    outputformat: "json",
    aspect: "0", // South
    angle: "35", // Typical optimal angle, though PVGIS can optimize
  });

  const response = await fetch(`${PVGIS_API_BASE}?${params.toString()}`);
  if (!response.ok) {
    throw new Error("Failed to fetch data from PVGIS");
  }

  const data: PVGISResponse = await response.json();

  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const monthlyData = data.outputs.monthly.fixed.map((m) => ({
    month: monthNames[m.month - 1],
    production: m.E_m,
    irradiation: m.H_i_m,
  }));

  // Constants for estimations
  const CO2_FACTOR = 0.4; // kg CO2 per kWh (varies by region)
  const ENERGY_PRICE = 0.25; // USD/EUR per kWh (average)

  return {
    annualProduction: data.outputs.totals.fixed.E_y,
    monthlyData,
    area: 0, // Will be set by the caller
    estimatedCapacity: peakPower,
    co2Saved: data.outputs.totals.fixed.E_y * CO2_FACTOR,
    monetarySavings: data.outputs.totals.fixed.E_y * ENERGY_PRICE,
  };
}

export interface LocationSuggestion {
  display_name: string;
  lat: number;
  lon: number;
  type: string;
}

export async function searchLocations(query: string): Promise<LocationSuggestion[]> {
  if (!query || query.length < 3) return [];
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1&namedetails=1`
    );
    const data = await response.json();
    return data.map((item: any) => ({
      display_name: item.display_name,
      lat: parseFloat(item.lat),
      lon: parseFloat(item.lon),
      type: item.type,
    }));
  } catch (error) {
    console.error("Search error:", error);
    return [];
  }
}

export async function geocodeAddress(address: string): Promise<{ lat: number; lon: number } | null> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`
    );
    const data = await response.json();
    if (data && data.length > 0) {
      return {
        lat: parseFloat(data[0].lat),
        lon: parseFloat(data[0].lon),
      };
    }
    return null;
  } catch (error) {
    console.error("Geocoding error:", error);
    return null;
  }
}
