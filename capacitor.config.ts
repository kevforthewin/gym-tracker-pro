import type { CapacitorConfig } from '@capacitor/cli';

// Native Hülle für App Store / Play Store. Web-Build mit relativen Pfaden: npm run build:native
const config: CapacitorConfig = {
  appId: 'de.hoptrack.app',
  appName: 'HopTrack',
  webDir: 'dist',
  backgroundColor: '#000000',
  ios: { contentInset: 'never' },
  android: { backgroundColor: '#000000' },
};

export default config;
