import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

function required(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`[config] Falta la variable de entorno ${name}. Revise backend/.env`);
    process.exit(1);
  }
  return v;
}

const jwtSecret = required('JWT_SECRET');
if (isProd && jwtSecret.length < 32) {
  console.error('[config] JWT_SECRET debe tener al menos 32 caracteres en producción.');
  process.exit(1);
}

export const config = {
  isProd,
  port: Number(process.env.PORT || 4000),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret,
  jwtExpiresHours: Number(process.env.JWT_EXPIRES_HOURS || 8),
  dbTimezone: process.env.DB_TIMEZONE || 'America/Bogota',
  corsOrigin: process.env.CORS_ORIGIN || '',
  trustProxy: process.env.TRUST_PROXY === 'true',
  cookieName: 'psicoseat_token',
};
