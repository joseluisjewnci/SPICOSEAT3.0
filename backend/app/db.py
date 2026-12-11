from psycopg import connect
from psycopg.rows import dict_row
from .config import DATABASE_URL, DB_TIMEZONE

def get_conn():
    conn = connect(DATABASE_URL, row_factory=dict_row, autocommit=False)
    with conn.cursor() as cur:
        cur.execute("SET TIME ZONE %s", (DB_TIMEZONE,))
    return conn

def fetch_one(conn, sql: str, params=()):
    with conn.cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchone()

def fetch_all(conn, sql: str, params=()):
    with conn.cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchall()
