import { StatusBar } from 'expo-status-bar';
import { useScuro } from '../theme';

export function BarraStato() {
  return <StatusBar style={useScuro() ? 'light' : 'dark'} />;
}
