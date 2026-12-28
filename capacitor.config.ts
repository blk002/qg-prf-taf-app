import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.qgdaprf.taf',
  appName: 'QG da PRF • TAF',
  webDir: 'dist',
  android: {
    backgroundColor: '#0A0A0C',
    // Android 15+ desenha sob as barras do sistema; o Capacitor aplica as margens.
    adjustMarginsForEdgeToEdge: 'auto',
  },
};

export default config;
