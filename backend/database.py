import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine

# Read backend/.env if it exists. That file is ignored by git, so the real
# database password never gets committed.
load_dotenv(Path(__file__).parent / ".env")


def get_database_url() -> str:
    """Decide which database to use.

    1. EXPENSE_DB_PATH: a local SQLite file. The tests set this, so they never
       touch the real database even if a .env file is present.
    2. DATABASE_URL: the Postgres connection string (Neon).
    3. Otherwise: the local expenses.db file next to this file.
    """
    sqlite_path = os.getenv("EXPENSE_DB_PATH")
    if sqlite_path:
        return f"sqlite:///{sqlite_path}"

    url = os.getenv("DATABASE_URL")
    if url:
        # Some hosts give "postgres://", Neon gives "postgresql://".
        # SQLAlchemy needs to be told to use the psycopg driver.
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    return f"sqlite:///{Path(__file__).parent / 'expenses.db'}"


def make_engine() -> Engine:
    """Create a new engine. main.py calls this once when it loads."""
    # pool_pre_ping checks the connection before using it. Neon goes to sleep
    # when idle, so an old connection can be closed without us knowing.
    return create_engine(get_database_url(), pool_pre_ping=True)
