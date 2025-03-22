import 'dotenv/config';

export default {
  expo: {
    name: "SlopeMate",
    slug: "SlopeMate",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon1.png",
    scheme: "myapp",
    userInterfaceStyle: "automatic",
    newArchEnabled: true,
    ios: {
      supportsTablet: true
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/images/adaptive-icon.png",
        backgroundColor: "#ffffff"
      },
      package: "com.antheazd.SlopeMate"
    },
    web: {
      bundler: "metro",
      output: "static",
      favicon: "./assets/images/favicon.png"
    },
    plugins: [
      "expo-router",
      [
        "expo-splash-screen",
        {
          image: "./assets/images/splash-icon.png",
          imageWidth: 200,
          resizeMode: "contain",
          backgroundColor: "#ffffff"
        }
      ],
      [
        "expo-location",
        {
          locationAlwaysAndWhenInUsePermission: "Allow $(PRODUCT_NAME) to use your location."
        }
      ],
      "expo-asset"
    ],
    experiments: {
      typedRoutes: true
    },
    extra: {
      apiKey: process.env.API_KEY || "",
      authDomain: process.env.AUTH_DOMAIN || "",
      projectId: process.env.PROJECT_ID || "",
      storageBucket: process.env.STORAGE_BUCKET || "",
      messagingSenderId: process.env.MESSAGING_SENDER_ID || "",
      appId: process.env.APP_ID || "",
      measurementId: process.env.MEASUREMENT_ID || "",
      databaseUrl: process.env.DATABASE_URL || "",
      eas: {
        projectId: "1592b41d-a48d-44a4-98fc-c4a904138a60"
      }
    },
  }
};