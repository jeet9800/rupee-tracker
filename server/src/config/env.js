import 'dotenv/config';

const required = [
  'MONGO_URI',
  'JWT_SECRET',
  'CLIENT_URL',
  'BREVO_API_KEY',
  'BREVO_SENDER_EMAIL',
];

function loadEnv() {
  const missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  const configuredUrls = process.env.CLIENT_URL.split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  // Include Capacitor Android/iOS WebView origins so the mobile APK passes CORS
  const clientUrls = Array.from(
    new Set([...configuredUrls, 'https://localhost', 'capacitor://localhost'])
  );

  return {
    port: Number(process.env.PORT) || 5000,
    mongoUri: process.env.MONGO_URI.trim(),
    jwtSecret: process.env.JWT_SECRET.trim(),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
    clientUrl: configuredUrls[0],
    clientUrls,
    brevoApiKey: process.env.BREVO_API_KEY.trim(),
    brevoSenderEmail: process.env.BREVO_SENDER_EMAIL.trim(),
    brevoSenderName: process.env.BREVO_SENDER_NAME?.trim() || 'Budget Tracker',
  };
}

export const env = loadEnv();
