/** @file predictionCommandColor.ts - Action colors for contextual prediction labels. */
import { getSwipeCommandTextColor } from './swipeCommandColors';

// --- Prediction action categories ---
export const getPredictionCommandColor = (key: string, command: string): string => {
 const verb = command.trim().toLowerCase().split(/\s+/)[0];
 if (key === 'sug-mount') return 'var(--ansi-bright-green, #44ff70)';
 if (['drink', 'eat', 'heal', 'bandage'].includes(verb) || ['sug-remedy', 'sug-create-food', 'sug-create-water'].includes(key))
  return 'var(--ansi-bright-green, #44ff70)';
 if (['sug-fill-water', 'sug-take', 'sug-loot', 'sug-cook', 'sug-crush'].includes(key)
  || ['fill', 'pour', 'get', 'take', 'loot', 'forage', 'cook', 'crush', 'drain', 'butcher'].includes(verb)) return '#c18b5b';
 if (verb === 'camp') return '#ffffff';
 return getSwipeCommandTextColor(command) || '#ffffff';
};
