import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/psicoseat_db")
JWT_SECRET = os.getenv("JWT_SECRET", "cambie-esto-por-un-secreto-largo-y-aleatorio")
if len(JWT_SECRET) < 32:
    raise RuntimeError("JWT_SECRET debe tener al menos 32 caracteres. Genere uno con: python -c \"import secrets; print(secrets.token_hex(32))\"")
JWT_EXPIRES_MINUTES = int(os.getenv("JWT_EXPIRES_MINUTES", "15"))
PORT = int(os.getenv("PORT", "4000"))
CORS_ORIGIN = os.getenv("CORS_ORIGIN", "").strip() or None
TRUST_PROXY = os.getenv("TRUST_PROXY", "false").lower() == "true"
DB_TIMEZONE = os.getenv("DB_TIMEZONE", "America/Bogota")
IS_PROD = os.getenv("NODE_ENV", "") == "production" or os.getenv("ENV", "") == "production"
COOKIE_NAME = "psicoseat_sesion"
