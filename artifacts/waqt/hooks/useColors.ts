import { useContext } from 'react';
import colors from '@/constants/colors';
import { AppContext } from '@/context/AppContext';

/** Semantic tokens for the user-selected theme (Obsidian dark default). */
export function useColors() {
  const ctx = useContext(AppContext);
  const theme = ctx?.settings.theme ?? 'dark';
  const palette = theme === 'light' ? colors.light : colors.dark;
  return { ...palette, radius: colors.radius, scheme: theme };
}
