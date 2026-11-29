/** Singapore and its Southeast Asian neighbours, the markets most people here make videos for, nearest first. */
const SOUTHEAST_ASIA = ["Singapore", "Malaysia", "Indonesia", "Thailand", "Philippines", "Vietnam", "Brunei", "Cambodia", "Myanmar"];

/** The rest of Asia, after the neighbours. */
const REST_OF_ASIA = ["Hong Kong", "Taiwan", "China", "South Korea", "Japan", "India", "Bangladesh", "Pakistan"];

/** Everywhere else, in alphabetical order. */
const REST_OF_WORLD = [
  "Argentina", "Australia", "Austria", "Belgium", "Brazil", "Canada", "Chile", "Colombia", "Czechia", "Denmark",
  "Egypt", "Ethiopia", "Finland", "France", "Germany", "Ghana", "Greece", "Ireland", "Israel", "Italy", "Kenya",
  "Mexico", "Morocco", "Netherlands", "New Zealand", "Nigeria", "Norway", "Peru", "Poland", "Portugal", "Qatar",
  "Romania", "Saudi Arabia", "Senegal", "South Africa", "Spain", "Sweden", "Switzerland", "Tanzania", "Turkey",
  "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States",
];

/** Where the video is aimed, for the "Country" choice: Singapore first, then nearby Asia, then the world. */
export const COUNTRIES: readonly { readonly value: string; readonly label: string }[] = [...SOUTHEAST_ASIA, ...REST_OF_ASIA, ...REST_OF_WORLD].map((name) => ({
  value: name,
  label: name,
}));
