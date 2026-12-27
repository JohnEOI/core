import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.core.studentos',
  appName: 'Core',
  webDir: 'dist',
  android: {
    backgroundColor: '#0F0F0F',
    allowMixedContent: false
  },
  plugins: {
    LocalNotifications: {
      iconColor: '#5DD62C'
    }
  }
};

export default config;
