/**
 * waqt. semantic tokens.
 * Obsidian Dark (default) and Warm Alabaster Light.
 */
const dark = {
  text: '#F5F4F0',
  tint: '#E8A85A',
  background: '#0A0A0C',
  foreground: '#F5F4F0',
  card: '#141418',
  cardForeground: '#F5F4F0',
  cardRaised: '#1B1B20',
  primary: '#E8A85A',
  primaryForeground: '#0A0A0C',
  primarySoft: '#2A2016',
  secondary: '#1C1C21',
  secondaryForeground: '#E9E6DF',
  muted: '#1C1C21',
  mutedForeground: '#8F8A80',
  faint: '#5A5751',
  accent: '#2A2016',
  accentForeground: '#F2C98F',
  calm: '#93A99A',
  destructive: '#D9765F',
  destructiveForeground: '#0A0A0C',
  border: '#232328',
  input: '#26262C',
  scrim: 'rgba(5,5,7,0.72)',
  overlay: 'rgba(10,10,12,0.86)',
  feedA: '#3B2A3F',
  feedB: '#1F3440',
  feedC: '#40301E',
};

const light: typeof dark = {
  text: '#1E1B16',
  tint: '#A35812',
  background: '#F6F4EF',
  foreground: '#1E1B16',
  card: '#FBF9F4',
  cardForeground: '#1E1B16',
  cardRaised: '#F0ECE3',
  primary: '#A35812',
  primaryForeground: '#F6F4EF',
  primarySoft: '#F1E3D1',
  secondary: '#ECE8DF',
  secondaryForeground: '#2A251E',
  muted: '#ECE8DF',
  mutedForeground: '#7A7266',
  faint: '#B5AEA2',
  accent: '#F1E3D1',
  accentForeground: '#7A400B',
  calm: '#5F7A6A',
  destructive: '#B4513A',
  destructiveForeground: '#F6F4EF',
  border: '#E2DDD2',
  input: '#E6E1D6',
  scrim: 'rgba(30,27,22,0.45)',
  overlay: 'rgba(246,244,239,0.9)',
  feedA: '#D9C6DC',
  feedB: '#C4D6DF',
  feedC: '#E3CFB4',
};

const colors = { light, dark, radius: 18 };
export type Palette = typeof dark;
export default colors;
