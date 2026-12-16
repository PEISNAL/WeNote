import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.wenote.app',
  appName: 'WeNote',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#F5F5F7'
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true
    }
  }
};

export default config;
