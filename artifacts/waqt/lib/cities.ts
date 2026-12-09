export interface CityPreset {
  id: string;
  label: string;
  lat: number;
  lng: number;
  method: number;
}

export const CITY_PRESETS: CityPreset[] = [
  { id: 'jakarta', label: 'Jakarta', lat: -6.2088, lng: 106.8456, method: 20 },
  { id: 'kl', label: 'Kuala Lumpur', lat: 3.139, lng: 101.6869, method: 17 },
  { id: 'singapore', label: 'Singapore', lat: 1.3521, lng: 103.8198, method: 11 },
  { id: 'makkah', label: 'Makkah', lat: 21.4225, lng: 39.8262, method: 4 },
  { id: 'istanbul', label: 'Istanbul', lat: 41.0082, lng: 28.9784, method: 13 },
  { id: 'cairo', label: 'Cairo', lat: 30.0444, lng: 31.2357, method: 5 },
  { id: 'london', label: 'London', lat: 51.5072, lng: -0.1276, method: 3 },
  { id: 'newyork', label: 'New York', lat: 40.7128, lng: -74.006, method: 2 },
];

/** Auto-pick the standard regional Aladhan calculation method from coordinates. */
export function inferMethodForCoords(lat: number, lng: number): number {
  // Singapore
  if (lat >= 1.15 && lat <= 1.48 && lng >= 103.6 && lng <= 104.1) return 11; // MUIS
  // Malaysia (Peninsular & East Malaysia)
  if (lat >= 0.85 && lat <= 7.4 && lng >= 99.5 && lng <= 119.3) return 17; // JAKIM
  // Indonesia
  if (lat >= -11.2 && lat <= 6.2 && lng >= 95.0 && lng <= 141.0) return 20; // KEMENAG
  // Saudi Arabia / Arabian Peninsula
  if (lat >= 16.0 && lat <= 32.5 && lng >= 34.5 && lng <= 56.0) return 4; // Umm al-Qura
  // Egypt
  if (lat >= 22.0 && lat <= 31.7 && lng >= 25.0 && lng <= 35.0) return 5; // Egyptian GAS
  // Türkiye
  if (lat >= 35.8 && lat <= 42.2 && lng >= 26.0 && lng <= 45.0) return 13; // Diyanet
  // France
  if (lat >= 41.3 && lat <= 51.2 && lng >= -5.2 && lng <= 9.6) return 12; // UOIF
  // North America
  if (lat >= 24.0 && lat <= 72.0 && lng >= -168.0 && lng <= -52.0) return 2; // ISNA
  // Default international standard
  return 3; // Muslim World League
}
