import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const ok = Platform.OS === 'ios' || Platform.OS === 'android';

export const haptic = {
  tap: () => { if (ok) Haptics.selectionAsync().catch(() => {}); },
  soft: () => { if (ok) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); },
  firm: () => { if (ok) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); },
  success: () => { if (ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); },
  warn: () => { if (ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); },
};
