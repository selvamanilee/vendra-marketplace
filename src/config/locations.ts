/** Launch-market cities. [name, state, latitude, longitude] */
const ROWS: [string, string, number, number][] = [
  ["Mumbai", "Maharashtra", 19.076, 72.8777], ["Pune", "Maharashtra", 18.5204, 73.8567], ["Nagpur", "Maharashtra", 21.1458, 79.0882],
  ["Thane", "Maharashtra", 19.2183, 72.9781], ["Navi Mumbai", "Maharashtra", 19.033, 73.0297], ["Nashik", "Maharashtra", 19.9975, 73.7898], ["Aurangabad", "Maharashtra", 19.8762, 75.3433],
  ["Delhi", "Delhi", 28.6139, 77.209], ["Gurugram", "Haryana", 28.4595, 77.0266], ["Faridabad", "Haryana", 28.4089, 77.3178],
  ["Noida", "Uttar Pradesh", 28.5355, 77.391], ["Ghaziabad", "Uttar Pradesh", 28.6692, 77.4538], ["Lucknow", "Uttar Pradesh", 26.8467, 80.9462],
  ["Kanpur", "Uttar Pradesh", 26.4499, 80.3319], ["Agra", "Uttar Pradesh", 27.1767, 78.0081], ["Varanasi", "Uttar Pradesh", 25.3176, 82.9739], ["Prayagraj", "Uttar Pradesh", 25.4358, 81.8463],
  ["Bengaluru", "Karnataka", 12.9716, 77.5946], ["Mysuru", "Karnataka", 12.2958, 76.6394], ["Mangaluru", "Karnataka", 12.9141, 74.856], ["Hubballi", "Karnataka", 15.3647, 75.124],
  ["Chennai", "Tamil Nadu", 13.0827, 80.2707], ["Coimbatore", "Tamil Nadu", 11.0168, 76.9558], ["Madurai", "Tamil Nadu", 9.9252, 78.1198],
  ["Tiruchirappalli", "Tamil Nadu", 10.7905, 78.7047], ["Salem", "Tamil Nadu", 11.6643, 78.146], ["Tiruppur", "Tamil Nadu", 11.1085, 77.3411], ["Vellore", "Tamil Nadu", 12.9165, 79.1325],
  ["Hyderabad", "Telangana", 17.385, 78.4867], ["Warangal", "Telangana", 17.9689, 79.5941],
  ["Visakhapatnam", "Andhra Pradesh", 17.6868, 83.2185], ["Vijayawada", "Andhra Pradesh", 16.5062, 80.648], ["Guntur", "Andhra Pradesh", 16.3067, 80.4365], ["Tirupati", "Andhra Pradesh", 13.6288, 79.4192],
  ["Kochi", "Kerala", 9.9312, 76.2673], ["Thiruvananthapuram", "Kerala", 8.5241, 76.9366], ["Kozhikode", "Kerala", 11.2588, 75.7804], ["Thrissur", "Kerala", 10.5276, 76.2144],
  ["Kolkata", "West Bengal", 22.5726, 88.3639], ["Howrah", "West Bengal", 22.5958, 88.2636], ["Siliguri", "West Bengal", 26.7271, 88.3953],
  ["Ahmedabad", "Gujarat", 23.0225, 72.5714], ["Surat", "Gujarat", 21.1702, 72.8311], ["Vadodara", "Gujarat", 22.3072, 73.1812], ["Rajkot", "Gujarat", 22.3039, 70.8022],
  ["Jaipur", "Rajasthan", 26.9124, 75.7873], ["Jodhpur", "Rajasthan", 26.2389, 73.0243], ["Udaipur", "Rajasthan", 24.5854, 73.7125], ["Kota", "Rajasthan", 25.2138, 75.8648],
  ["Indore", "Madhya Pradesh", 22.7196, 75.8577], ["Bhopal", "Madhya Pradesh", 23.2599, 77.4126], ["Gwalior", "Madhya Pradesh", 26.2183, 78.1828], ["Jabalpur", "Madhya Pradesh", 23.1815, 79.9864],
  ["Chandigarh", "Chandigarh", 30.7333, 76.7794], ["Ludhiana", "Punjab", 30.901, 75.8573], ["Amritsar", "Punjab", 31.634, 74.8723], ["Jalandhar", "Punjab", 31.326, 75.5762],
  ["Patna", "Bihar", 25.5941, 85.1376], ["Ranchi", "Jharkhand", 23.3441, 85.3096], ["Jamshedpur", "Jharkhand", 22.8046, 86.2029], ["Dhanbad", "Jharkhand", 23.7957, 86.4304],
  ["Bhubaneswar", "Odisha", 20.2961, 85.8245], ["Cuttack", "Odisha", 20.4625, 85.8828], ["Raipur", "Chhattisgarh", 21.2514, 81.6296],
  ["Guwahati", "Assam", 26.1445, 91.7362], ["Shillong", "Meghalaya", 25.5788, 91.8933], ["Imphal", "Manipur", 24.817, 93.9368], ["Agartala", "Tripura", 23.8315, 91.2868],
  ["Dehradun", "Uttarakhand", 30.3165, 78.0322], ["Haridwar", "Uttarakhand", 29.9457, 78.1642], ["Shimla", "Himachal Pradesh", 31.1048, 77.1734],
  ["Srinagar", "Jammu and Kashmir", 34.0837, 74.7973], ["Jammu", "Jammu and Kashmir", 32.7266, 74.857], ["Panaji", "Goa", 15.4909, 73.8278], ["Puducherry", "Puducherry", 11.9416, 79.8083],
];

export type City = { name: string; state: string; lat: number; lng: number };
export const cities: City[] = ROWS.map(([name, state, lat, lng]) => ({ name, state, lat, lng })).sort((a, b) => a.name.localeCompare(b.name));
const byName = new Map(cities.map((c) => [c.name.toLowerCase(), c]));
export const findCity = (name: string) => byName.get(name.trim().toLowerCase());

/** Great-circle distance in kilometres. */
export function distanceKm(a: City, b: City): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function citiesWithin(name: string, radiusKm: number): string[] {
  const origin = findCity(name);
  if (!origin) return [name];
  return cities.filter((c) => distanceKm(origin, c) <= radiusKm).map((c) => c.name);
}

export const states = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand",
  "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
  "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];
