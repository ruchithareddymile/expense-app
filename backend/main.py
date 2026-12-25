from __future__ import annotations

import mimetypes
import os
import re
import secrets
import threading
import time
from collections import deque
from io import BytesIO
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote
from typing import Any, Optional

from fastapi import Depends, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.responses import Response
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps
from pillow_heif import register_heif_opener
from pydantic import BaseModel, Field
from sqlalchemy import (
    CheckConstraint,
    Column,
    Float,
    Integer,
    LargeBinary,
    MetaData,
    Table,
    Text,
    inspect,
    text,
)
from sqlalchemy.exc import SQLAlchemyError

from ask import answer_question, ask_groq
from auth import create_token, hash_password, read_token, verify_password
from category_model import suggest_category, warm_up
from database import make_engine
from stats import PERIODS, build_stats

# lets Pillow open iPhone HEIC photos
register_heif_opener()

app = FastAPI()

# One engine for the whole app. It uses Postgres (Neon) when DATABASE_URL is set,
# and a local SQLite file otherwise. See database.py.
engine = make_engine()


# Receipts are saved inside the database, so they survive Render restarts.
# Photos are shrunk to a small JPEG before saving, so a big phone photo is fine.
# Anything else (like a PDF) is saved as it is, so it has a smaller limit.
MAX_PHOTO_BYTES = 10 * 1024 * 1024
MAX_RECEIPT_BYTES = 2 * 1024 * 1024
MAX_IMAGE_SIDE = 1600
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif"}


def looks_like_photo(content_type: str, file_name: str) -> bool:
    """True for normal image files. SVG is not a photo and is stored as it is."""
    if content_type == "image/svg+xml":
        return False
    return content_type.startswith("image/") or Path(file_name).suffix.lower() in IMAGE_EXTENSIONS


def shrink_photo(data: bytes, max_side: int = MAX_IMAGE_SIDE) -> bytes:
    """Turn a photo (HEIC, PNG, JPEG...) into a smaller JPEG that every browser can show.

    Raises ValueError if the bytes can't be read as an image.
    """
    try:
        with Image.open(BytesIO(data)) as img:
            img = ImageOps.exif_transpose(img)  # keep the phone's rotation
            img.thumbnail((max_side, max_side))
            if img.mode in ("RGBA", "LA", "P"):
                rgba = img.convert("RGBA")
                flat = Image.new("RGB", rgba.size, "white")
                flat.paste(rgba, mask=rgba.split()[3])
                img = flat
            else:
                img = img.convert("RGB")
            out = BytesIO()
            img.save(out, format="JPEG", quality=82, optimize=True)
            return out.getvalue()
    except Exception as e:
        raise ValueError(f"Could not read image: {e}")


def can_show_inline(content_type: str) -> bool:
    """PDFs and normal images open in the browser. Everything else downloads.

    SVG is left out on purpose because an SVG file can contain scripts.
    """
    if content_type == "image/svg+xml":
        return False
    return content_type == "application/pdf" or content_type.startswith("image/")


class TransactionBase(BaseModel):
    amount: float = Field(..., gt=0)
    category: str = Field(..., min_length=1, max_length=50)
    type: str = Field(..., pattern="^(income|expense)$")
    note: Optional[str] = Field(default=None, max_length=200)


class TransactionCreate(TransactionBase):
    # Optional day for the transaction, as YYYY-MM-DD. Left out means "now".
    date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class Transaction(TransactionBase):
    id: int
    created_at: str
    receipt_file_name: Optional[str] = None
    receipt_uploaded_at: Optional[str] = None


# Sign up and log in
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class Credentials(BaseModel):
    email: str = Field(..., max_length=254)
    # bcrypt only reads the first 72 bytes, so longer passwords are not allowed
    password: str = Field(..., min_length=8, max_length=72)


# Budget models
class BudgetSet(BaseModel):
    monthly_limit: float = Field(..., gt=0)


class AskQuestion(BaseModel):
    question: str = Field(..., min_length=1, max_length=200)


class CategoryBudgetSet(BaseModel):
    category: str = Field(..., min_length=1, max_length=50)
    monthly_limit: float = Field(..., gt=0)


# Allow the Vite dev server to call this API from the browser
allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# The three tables, described once so SQLAlchemy can create them on SQLite
# and on Postgres.
metadata = MetaData()

users_table = Table(
    "users",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("email", Text, nullable=False, unique=True),
    Column("password_hash", Text, nullable=False),
    Column("created_at", Text, nullable=False),
    # 1 for the throwaway accounts made by the "Try the demo" button
    Column("is_demo", Integer, nullable=False, server_default="0"),
)

transactions_table = Table(
    "transactions",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("amount", Float, nullable=False),
    Column("category", Text, nullable=False),
    Column(
        "type",
        Text,
        CheckConstraint("type IN ('income', 'expense')"),
        nullable=False,
    ),
    Column("note", Text),
    Column("created_at", Text, nullable=False),
    Column("receipt_file_name", Text),
    Column("receipt_uploaded_at", Text),
    Column("receipt_content_type", Text),
    Column("receipt_data", LargeBinary),
    # who owns this transaction (empty only for old rows saved before logins existed)
    Column("user_id", Integer),
)

# The two tables below are the old budget tables from before logins. They hold
# one budget for the whole app, so they are only read once, to hand the old
# budgets to the first account (see claim_old_data).

budget_table = Table(
    "budget",
    metadata,
    Column("id", Integer, CheckConstraint("id = 1"), primary_key=True),
    Column(
        "monthly_limit",
        Float,
        CheckConstraint("monthly_limit > 0"),
        nullable=False,
    ),
    Column("updated_at", Text, nullable=False),
)

category_budgets_table = Table(
    "category_budgets",
    metadata,
    Column("category", Text, primary_key=True),
    Column(
        "monthly_limit",
        Float,
        CheckConstraint("monthly_limit > 0"),
        nullable=False,
    ),
    Column("updated_at", Text, nullable=False),
)


# Budgets for each user. These replace the two old tables above.
user_budgets_table = Table(
    "user_budgets",
    metadata,
    Column("user_id", Integer, primary_key=True),
    Column(
        "monthly_limit",
        Float,
        CheckConstraint("monthly_limit > 0"),
        nullable=False,
    ),
    Column("updated_at", Text, nullable=False),
)

user_category_budgets_table = Table(
    "user_category_budgets",
    metadata,
    Column("user_id", Integer, primary_key=True),
    Column("category", Text, primary_key=True),
    Column(
        "monthly_limit",
        Float,
        CheckConstraint("monthly_limit > 0"),
        nullable=False,
    ),
    Column("updated_at", Text, nullable=False),
)


def init_db() -> None:
    """Create the tables if they do not exist yet."""
    metadata.create_all(engine)
    add_missing_receipt_columns()
    add_missing_user_column()


def add_missing_user_column() -> None:
    """Old databases have no user_id on transactions or is_demo on users, so add them by hand."""
    existing = {col["name"] for col in inspect(engine).get_columns("transactions")}
    existing_user_columns = {col["name"] for col in inspect(engine).get_columns("users")}
    with engine.begin() as conn:
        if "user_id" not in existing:
            conn.execute(text("ALTER TABLE transactions ADD COLUMN user_id INTEGER"))
        if "is_demo" not in existing_user_columns:
            conn.execute(text("ALTER TABLE users ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0"))
        conn.execute(
            text("CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions (user_id)")
        )


def claim_old_data(conn, user_id: int) -> None:
    """Give everything saved before logins existed to this user.

    Only the very first account calls this. The old transactions have no owner,
    and the old budgets were shared, so they become this user's.
    """
    conn.execute(
        text("UPDATE transactions SET user_id = :user_id WHERE user_id IS NULL;"),
        {"user_id": user_id},
    )
    conn.execute(
        text("""
        INSERT INTO user_budgets (user_id, monthly_limit, updated_at)
        SELECT CAST(:user_id AS INTEGER), monthly_limit, updated_at FROM budget;
        """),
        {"user_id": user_id},
    )
    conn.execute(
        text("""
        INSERT INTO user_category_budgets (user_id, category, monthly_limit, updated_at)
        SELECT CAST(:user_id AS INTEGER), category, monthly_limit, updated_at FROM category_budgets;
        """),
        {"user_id": user_id},
    )


def add_missing_receipt_columns() -> None:
    """create_all skips tables that already exist, so add the receipt columns by hand."""
    existing = {col["name"] for col in inspect(engine).get_columns("transactions")}
    binary_type = "BYTEA" if engine.dialect.name == "postgresql" else "BLOB"
    wanted = {"receipt_content_type": "TEXT", "receipt_data": binary_type}
    with engine.begin() as conn:
        for name, sql_type in wanted.items():
            if name not in existing:
                conn.execute(text(f"ALTER TABLE transactions ADD COLUMN {name} {sql_type}"))


ALLOWED_TIME_FILTERS = {
    "all_time",
    "this_month",
    "last_3_months",
    "last_6_months",
    "this_year",
}

PREDEFINED_CATEGORIES = (
    "Food",
    "Groceries",
    "Rent",
    "Internet",
    "Utilities",
    "Transport",
    "Shopping",
    "Health",
    "Entertainment",
    "Other",
)


def shift_months(dt: datetime, months_back: int) -> datetime:
    year = dt.year
    month = dt.month - months_back

    while month <= 0:
        month += 12
        year -= 1

    return dt.replace(
        year=year,
        month=month,
        day=1,
        hour=0,
        minute=0,
        second=0,
        microsecond=0,
    )


def get_time_filter_start(time_filter: str) -> Optional[str]:
    if time_filter not in ALLOWED_TIME_FILTERS:
        raise HTTPException(status_code=400, detail="Invalid time filter")

    now_dt = datetime.now(timezone.utc)

    if time_filter == "all_time":
        return None
    if time_filter == "this_month":
        return now_dt.replace(
            day=1, hour=0, minute=0, second=0, microsecond=0
        ).isoformat(timespec="seconds")
    if time_filter == "last_3_months":
        return shift_months(now_dt, 2).isoformat(timespec="seconds")
    if time_filter == "last_6_months":
        return shift_months(now_dt, 5).isoformat(timespec="seconds")
    if time_filter == "this_year":
        return now_dt.replace(
            month=1, day=1, hour=0, minute=0, second=0, microsecond=0
        ).isoformat(timespec="seconds")

    return None


def get_summary_totals_by_filter(user_id: int, time_filter: str = "all_time") -> dict[str, float]:
    start_iso = get_time_filter_start(time_filter)

    with engine.begin() as conn:
        if start_iso is None:
            income_row = conn.execute(
                text("""
                SELECT COALESCE(SUM(amount), 0) AS total
                FROM transactions
                WHERE type = 'income' AND user_id = :user_id;
                """),
                {"user_id": user_id},
            ).mappings().fetchone()
            expense_row = conn.execute(
                text("""
                SELECT COALESCE(SUM(amount), 0) AS total
                FROM transactions
                WHERE type = 'expense' AND user_id = :user_id;
                """),
                {"user_id": user_id},
            ).mappings().fetchone()
        else:
            income_row = conn.execute(
                text("""
                SELECT COALESCE(SUM(amount), 0) AS total
                FROM transactions
                WHERE type = 'income' AND user_id = :user_id
                  AND created_at >= :created_at_start;
                """),
                {"created_at_start": start_iso, "user_id": user_id},
            ).mappings().fetchone()
            expense_row = conn.execute(
                text("""
                SELECT COALESCE(SUM(amount), 0) AS total
                FROM transactions
                WHERE type = 'expense' AND user_id = :user_id
                  AND created_at >= :created_at_start;
                """),
                {"created_at_start": start_iso, "user_id": user_id},
            ).mappings().fetchone()

    income_total = float(income_row["total"] if income_row else 0)
    expense_total = float(expense_row["total"] if expense_row else 0)
    balance = income_total - expense_total

    return {
        "income_total": income_total,
        "expense_total": expense_total,
        "balance": balance,
    }


def get_summary_totals(user_id: int) -> dict[str, float]:
    """Compute total income, total expenses, and available balance."""
    return get_summary_totals_by_filter(user_id, "all_time")


# --- Monthly boundary and budget status helpers ---

def get_month_bounds_utc(now: Optional[datetime] = None) -> tuple[str, str]:
    """Return (month_start_iso, next_month_start_iso) in UTC."""
    now_dt = now or datetime.now(timezone.utc)
    month_start = now_dt.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    if month_start.month == 12:
        next_month_start = month_start.replace(year=month_start.year + 1, month=1)
    else:
        next_month_start = month_start.replace(month=month_start.month + 1)

    return (
        month_start.isoformat(timespec="seconds"),
        next_month_start.isoformat(timespec="seconds"),
    )


def get_monthly_spent(user_id: int, month_start_iso: str, next_month_start_iso: str) -> float:
    """Sum expense amounts within [month_start, next_month_start) using created_at (UTC ISO)."""
    with engine.begin() as conn:
        row = conn.execute(
            text("""
            SELECT COALESCE(SUM(amount), 0) AS total
            FROM transactions
            WHERE type = 'expense'
              AND user_id = :user_id
              AND created_at >= :created_at_start
              AND created_at < :created_at_end;
            """),
            {
                "user_id": user_id,
                "created_at_start": month_start_iso,
                "created_at_end": next_month_start_iso,
            },
        ).mappings().fetchone()

    return float(row["total"] if row else 0)


def get_category_budget_statuses(user_id: int) -> list[dict[str, Any]]:
    """Return predefined categories with saved budget and current month spending."""
    month_start_iso, next_month_start_iso = get_month_bounds_utc()

    with engine.begin() as conn:
        budget_rows = conn.execute(
            text("""
            SELECT category, monthly_limit
            FROM user_category_budgets
            WHERE user_id = :user_id
            ORDER BY category ASC;
            """),
            {"user_id": user_id},
        ).mappings().fetchall()

        spent_rows = conn.execute(
            text("""
            SELECT category, COALESCE(SUM(amount), 0) AS spent_this_month
            FROM transactions
            WHERE type = 'expense'
              AND user_id = :user_id
              AND created_at >= :created_at_start
              AND created_at < :created_at_end
            GROUP BY category
            ORDER BY category ASC;
            """),
            {
                "user_id": user_id,
                "created_at_start": month_start_iso,
                "created_at_end": next_month_start_iso,
            },
        ).mappings().fetchall()

    saved_budgets = {row["category"]: float(row["monthly_limit"]) for row in budget_rows}
    current_spend = {row["category"]: float(row["spent_this_month"]) for row in spent_rows}

    items: list[dict[str, Any]] = []
    for category in PREDEFINED_CATEGORIES:
        monthly_limit = saved_budgets.get(category)
        spent_this_month = current_spend.get(category, 0.0)
        remaining = None if monthly_limit is None else monthly_limit - spent_this_month
        over_budget = None if monthly_limit is None else spent_this_month > monthly_limit

        items.append(
            {
                "category": category,
                "monthly_limit": monthly_limit,
                "spent_this_month": spent_this_month,
                "remaining": remaining,
                "over_budget": over_budget,
            }
        )

    return items


 # --- Helper: Get over-budget info for one category for the current month ---
def get_category_budget_alert(user_id: int, category: str) -> Optional[dict[str, Any]]:
    """Return over-budget info for one category for the current month."""
    if category not in PREDEFINED_CATEGORIES:
        return None

    month_start_iso, next_month_start_iso = get_month_bounds_utc()

    with engine.begin() as conn:
        budget_row = conn.execute(
            text("""
            SELECT monthly_limit
            FROM user_category_budgets
            WHERE user_id = :user_id AND category = :category;
            """),
            {"user_id": user_id, "category": category},
        ).mappings().fetchone()

        if budget_row is None:
            return None

        spent_row = conn.execute(
            text("""
            SELECT COALESCE(SUM(amount), 0) AS spent_this_month
            FROM transactions
            WHERE type = 'expense'
              AND user_id = :user_id
              AND category = :category
              AND created_at >= :created_at_start
              AND created_at < :created_at_end;
            """),
            {
                "user_id": user_id,
                "category": category,
                "created_at_start": month_start_iso,
                "created_at_end": next_month_start_iso,
            },
        ).mappings().fetchone()

    monthly_limit = float(budget_row["monthly_limit"])
    spent_this_month = float(spent_row["spent_this_month"] if spent_row else 0)
    over_budget = spent_this_month > monthly_limit
    over_by = spent_this_month - monthly_limit if over_budget else 0.0

    return {
        "category": category,
        "monthly_limit": monthly_limit,
        "spent_this_month": spent_this_month,
        "over_budget": over_budget,
        "over_by": over_by,
    }


# --- Sign up, log in, and find out who is logged in ---
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> dict[str, Any]:
    """Read the login token from the request and return that user, or answer 401."""
    user_id = read_token(credentials.credentials) if credentials else None
    if user_id is None:
        raise HTTPException(status_code=401, detail="Please log in")

    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT id, email, is_demo FROM users WHERE id = :id;"),
            {"id": user_id},
        ).mappings().fetchone()

    if row is None:
        raise HTTPException(status_code=401, detail="Please log in")
    return {"id": row["id"], "email": row["email"], "is_demo": bool(row["is_demo"])}


def clean_credentials(creds: Credentials) -> tuple[str, str]:
    email = creds.email.strip().lower()
    if not EMAIL_PATTERN.match(email):
        raise HTTPException(status_code=422, detail="Please enter a valid email")
    return email, creds.password


def first_user_id(conn) -> int:
    return conn.execute(text("SELECT MIN(id) FROM users;")).scalar_one()


@app.post("/auth/register", status_code=201)
def register(creds: Credentials) -> dict[str, Any]:
    email, password = clean_credentials(creds)

    with engine.begin() as conn:
        taken = conn.execute(
            text("SELECT id FROM users WHERE email = :email;"),
            {"email": email},
        ).fetchone()
        if taken is not None:
            raise HTTPException(status_code=409, detail="That email already has an account")

        result = conn.execute(
            text("""
            INSERT INTO users (email, password_hash, created_at)
            VALUES (:email, :password_hash, :created_at)
            RETURNING id;
            """),
            {
                "email": email,
                "password_hash": hash_password(password),
                "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            },
        )
        user_id = result.scalar_one()

        # the very first account gets everything that was saved before logins existed
        if user_id == first_user_id(conn):
            claim_old_data(conn, user_id)

    return {"token": create_token(user_id), "email": email}


@app.post("/auth/login")
def login(creds: Credentials) -> dict[str, Any]:
    email, password = clean_credentials(creds)

    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT id, password_hash FROM users WHERE email = :email;"),
            {"email": email},
        ).mappings().fetchone()

    # same message for a wrong email and a wrong password, so nobody can find out
    # which emails have accounts
    if row is None or not verify_password(password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    return {"token": create_token(row["id"]), "email": email}


@app.get("/auth/me")
def me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return {"email": user["email"], "demo": user["is_demo"]}


# --- Demo mode: a throwaway account with sample data, so anyone can try the app ---
DEMO_LIFETIME_HOURS = 24
DEMO_MAX_PER_HOUR = 60  # across all visitors, so nobody can fill the free database
DEMO_MAX_TRANSACTIONS = 100  # for one demo account
demo_started_at: deque[float] = deque()

# (days ago, type, amount, category, note). Spread over about two months, so the
# time filters, the charts and the budgets all have something to show.
DEMO_TRANSACTIONS = [
    (1, "expense", 6.75, "Food", "Starbucks"),
    (2, "expense", 62.40, "Groceries", "Trader Joe's"),
    (3, "expense", 15.49, "Entertainment", "Netflix"),
    (4, "expense", 38.20, "Transport", "Shell"),
    (5, "expense", 24.90, "Food", "Chipotle"),
    (6, "expense", 54.10, "Groceries", "Walmart"),
    (8, "income", 1800.00, "Pay", "Paycheck"),
    (9, "expense", 79.99, "Utilities", "Electric bill"),
    (10, "expense", 45.00, "Health", "CVS"),
    (12, "expense", 32.60, "Shopping", "Target"),
    (14, "expense", 1100.00, "Rent", "December rent"),
    (16, "expense", 58.30, "Groceries", "Patel Brothers"),
    (19, "expense", 19.80, "Food", "McDonald's"),
    (23, "income", 1800.00, "Pay", "Paycheck"),
    (27, "expense", 60.00, "Internet", "Comcast"),
    (31, "expense", 41.75, "Transport", "Uber"),
    (35, "expense", 1100.00, "Rent", "November rent"),
    (38, "expense", 71.20, "Groceries", "Whole Foods"),
    (44, "income", 1800.00, "Pay", "Paycheck"),
    (47, "expense", 27.40, "Food", "Panera"),
    (52, "expense", 88.00, "Shopping", "Amazon"),
    (58, "expense", 52.35, "Groceries", "Aldi"),
]
DEMO_MONTHLY_BUDGET = 2200.0
DEMO_CATEGORY_BUDGETS = {"Food": 90.0, "Groceries": 220.0, "Entertainment": 60.0}


def delete_old_demo_accounts(conn) -> None:
    """Remove demo accounts older than a day, together with their data."""
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=DEMO_LIFETIME_HOURS)).isoformat(
        timespec="seconds"
    )
    old_ids = "SELECT id FROM users WHERE is_demo = 1 AND created_at < :cutoff"
    for table in ("transactions", "user_budgets", "user_category_budgets"):
        conn.execute(text(f"DELETE FROM {table} WHERE user_id IN ({old_ids});"), {"cutoff": cutoff})
    conn.execute(text("DELETE FROM users WHERE is_demo = 1 AND created_at < :cutoff;"), {"cutoff": cutoff})


def demo_allowed_now() -> bool:
    """True if fewer than DEMO_MAX_PER_HOUR demos were started in the last hour."""
    now = time.monotonic()
    while demo_started_at and now - demo_started_at[0] > 3600:
        demo_started_at.popleft()
    if len(demo_started_at) >= DEMO_MAX_PER_HOUR:
        return False
    demo_started_at.append(now)
    return True


@app.post("/auth/demo", status_code=201)
def start_demo() -> dict[str, Any]:
    """Make a new demo account filled with sample data and log it in."""
    if not demo_allowed_now():
        raise HTTPException(
            status_code=429,
            detail="Lots of people are trying the demo right now. Please try again in a little while.",
        )

    now_dt = datetime.now(timezone.utc)
    email = f"demo-{secrets.token_hex(6)}@demo.invalid"

    with engine.begin() as conn:
        delete_old_demo_accounts(conn)

        user_id = conn.execute(
            text("""
            INSERT INTO users (email, password_hash, created_at, is_demo)
            VALUES (:email, :password_hash, :created_at, 1)
            RETURNING id;
            """),
            {
                "email": email,
                # nobody knows this password, so the account can only be used through the demo button
                "password_hash": hash_password(secrets.token_urlsafe(24)),
                "created_at": now_dt.isoformat(timespec="seconds"),
            },
        ).scalar_one()

        for days_ago, txn_type, amount, category, note in DEMO_TRANSACTIONS:
            day = (now_dt - timedelta(days=days_ago)).replace(
                hour=12, minute=0, second=0, microsecond=0
            )
            conn.execute(
                text("""
                INSERT INTO transactions (amount, category, type, note, created_at, user_id)
                VALUES (:amount, :category, :type, :note, :created_at, :user_id);
                """),
                {
                    "amount": amount,
                    "category": category,
                    "type": txn_type,
                    "note": note,
                    "created_at": day.isoformat(timespec="seconds"),
                    "user_id": user_id,
                },
            )

        updated_at = now_dt.isoformat(timespec="seconds")
        conn.execute(
            text("""
            INSERT INTO user_budgets (user_id, monthly_limit, updated_at)
            VALUES (:user_id, :monthly_limit, :updated_at);
            """),
            {"user_id": user_id, "monthly_limit": DEMO_MONTHLY_BUDGET, "updated_at": updated_at},
        )
        for category, limit in DEMO_CATEGORY_BUDGETS.items():
            conn.execute(
                text("""
                INSERT INTO user_category_budgets (user_id, category, monthly_limit, updated_at)
                VALUES (:user_id, :category, :monthly_limit, :updated_at);
                """),
                {
                    "user_id": user_id,
                    "category": category,
                    "monthly_limit": limit,
                    "updated_at": updated_at,
                },
            )

    return {
        "token": create_token(user_id, days=1),
        "email": "Demo visitor",
        "demo": True,
    }


@app.on_event("startup")
def on_startup() -> None:
    init_db()
    # load the category model in the background so the server starts without waiting for it
    threading.Thread(target=warm_up, daemon=True).start()



@app.get("/")
def root() -> dict[str, str]:
    return {"message": "Backend is running"}


@app.get("/summary")
def get_summary(
    time_filter: str = "all_time",
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, float]:
    """Return total income, total expenses, and available balance for the selected time filter."""
    return get_summary_totals_by_filter(user["id"], time_filter)


# --- Budget endpoints ---

@app.get("/budget")
def get_budget(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Optional[float]]:
    """Return the saved monthly budget, or None if not set."""
    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT monthly_limit FROM user_budgets WHERE user_id = :user_id;"),
            {"user_id": user["id"]},
        ).mappings().fetchone()

    if row is None:
        return {"monthly_limit": None}

    return {"monthly_limit": float(row["monthly_limit"])}


@app.post("/budget", status_code=201)
def set_budget(
    payload: BudgetSet,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, float]:
    """Save (insert or update) the monthly budget."""
    updated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    try:
        with engine.begin() as conn:
            conn.execute(
                text("""
                INSERT INTO user_budgets (user_id, monthly_limit, updated_at)
                VALUES (:user_id, :monthly_limit, :updated_at)
                ON CONFLICT(user_id) DO UPDATE SET
                    monthly_limit = excluded.monthly_limit,
                    updated_at = excluded.updated_at;
                """),
                {
                    "user_id": user["id"],
                    "monthly_limit": float(payload.monthly_limit),
                    "updated_at": updated_at,
                },
            )

        return {"monthly_limit": float(payload.monthly_limit)}

    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


# --- Monthly budget status endpoint ---

@app.get("/budget/status")
def get_budget_status(
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Optional[float] | Optional[bool]]:
    """Return current-month spending and budget status for the saved monthly budget."""
    month_start_iso, next_month_start_iso = get_month_bounds_utc()
    spent_this_month = get_monthly_spent(user["id"], month_start_iso, next_month_start_iso)

    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT monthly_limit FROM user_budgets WHERE user_id = :user_id;"),
            {"user_id": user["id"]},
        ).mappings().fetchone()

    if row is None:
        return {
            "monthly_limit": None,
            "spent_this_month": spent_this_month,
            "remaining": None,
            "over_budget": None,
        }

    monthly_limit = float(row["monthly_limit"])
    remaining = monthly_limit - spent_this_month
    over_budget = spent_this_month > monthly_limit

    return {
        "monthly_limit": monthly_limit,
        "spent_this_month": spent_this_month,
        "remaining": remaining,
        "over_budget": over_budget,
    }


@app.get("/category-budgets")
def get_category_budgets(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    """Return predefined category budgets with current month status."""
    items = get_category_budget_statuses(user["id"])
    return {"count": len(items), "items": items}



@app.post("/category-budgets", status_code=201)
def set_category_budget(
    payload: CategoryBudgetSet,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Create or update a monthly budget for one predefined category."""
    category = payload.category.strip()
    if category not in PREDEFINED_CATEGORIES:
        raise HTTPException(status_code=400, detail="Invalid category")

    updated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    try:
        with engine.begin() as conn:
            conn.execute(
                text("""
                INSERT INTO user_category_budgets (user_id, category, monthly_limit, updated_at)
                VALUES (:user_id, :category, :monthly_limit, :updated_at)
                ON CONFLICT(user_id, category) DO UPDATE SET
                    monthly_limit = excluded.monthly_limit,
                    updated_at = excluded.updated_at;
                """),
                {
                    "user_id": user["id"],
                    "category": category,
                    "monthly_limit": float(payload.monthly_limit),
                    "updated_at": updated_at,
                },
            )

        return {
            "category": category,
            "monthly_limit": float(payload.monthly_limit),
        }

    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


# --- Delete category budget endpoint ---
@app.delete("/category-budgets/{category_name}")
def delete_category_budget(
    category_name: str,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    """Delete a saved category budget."""
    category = category_name.strip()

    if category not in PREDEFINED_CATEGORIES:
        raise HTTPException(status_code=400, detail="Invalid category")

    try:
        with engine.begin() as conn:
            row = conn.execute(
                text("""
                SELECT category FROM user_category_budgets
                WHERE user_id = :user_id AND category = :category;
                """),
                {"user_id": user["id"], "category": category},
            ).mappings().fetchone()

            if row is None:
                raise HTTPException(status_code=404, detail="Category budget not found")

            conn.execute(
                text("""
                DELETE FROM user_category_budgets
                WHERE user_id = :user_id AND category = :category;
                """),
                {"user_id": user["id"], "category": category},
            )

        return {"message": "Category budget deleted"}

    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


@app.get("/transactions")
def list_transactions(
    time_filter: str = "all_time",
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Return saved transactions for the selected time filter (latest first)."""
    start_iso = get_time_filter_start(time_filter)

    with engine.begin() as conn:
        if start_iso is None:
            rows = conn.execute(
                text("""
                SELECT id, amount, category, type, note, created_at,
                       receipt_file_name, receipt_uploaded_at
                FROM transactions
                WHERE user_id = :user_id
                ORDER BY created_at DESC, id DESC;
                """),
                {"user_id": user["id"]},
            ).mappings().fetchall()
        else:
            rows = conn.execute(
                text("""
                SELECT id, amount, category, type, note, created_at,
                       receipt_file_name, receipt_uploaded_at
                FROM transactions
                WHERE user_id = :user_id AND created_at >= :created_at_start
                ORDER BY created_at DESC, id DESC;
                """),
                {"user_id": user["id"], "created_at_start": start_iso},
            ).mappings().fetchall()

    items = [dict(r) for r in rows]
    return {"count": len(items), "items": items}



@app.delete("/transactions/{transaction_id}")
def delete_transaction(
    transaction_id: int,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    """Delete one transaction. Its receipt is stored in the same row, so it goes too."""
    try:
        with engine.begin() as conn:
            result = conn.execute(
                text("DELETE FROM transactions WHERE id = :id AND user_id = :user_id;"),
                {"id": transaction_id, "user_id": user["id"]},
            )
    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")

    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Transaction not found")

    return {"message": "Transaction deleted"}


@app.post("/transactions", status_code=201)
def create_transaction(
    payload: TransactionCreate,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Create a transaction row and return the saved record."""
    now_dt = datetime.now(timezone.utc)
    created_at = now_dt.isoformat(timespec="seconds")

    if user["is_demo"]:
        with engine.begin() as conn:
            saved_count = conn.execute(
                text("SELECT COUNT(*) FROM transactions WHERE user_id = :user_id;"),
                {"user_id": user["id"]},
            ).scalar_one()
        if saved_count >= DEMO_MAX_TRANSACTIONS:
            raise HTTPException(
                status_code=403,
                detail="The demo is limited to 100 transactions. Create an account to add more.",
            )

    if payload.date:
        try:
            chosen_day = datetime.strptime(payload.date, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid date")

        # Allow one day ahead so a US evening (already tomorrow in UTC) still works
        if chosen_day > now_dt.date() + timedelta(days=1):
            raise HTTPException(status_code=400, detail="Date cannot be in the future")

        # Today keeps the real time. Earlier days are stored at noon UTC so they
        # stay on the chosen day.
        if chosen_day < now_dt.date():
            created_at = datetime(
                chosen_day.year, chosen_day.month, chosen_day.day, 12, 0, 0,
                tzinfo=timezone.utc,
            ).isoformat(timespec="seconds")

    try:
        with engine.begin() as conn:
            result = conn.execute(
                text("""
                INSERT INTO transactions (amount, category, type, note, created_at, user_id)
                VALUES (:amount, :category, :type, :note, :created_at, :user_id)
                RETURNING id;
                """),
                {
                    "user_id": user["id"],
                    "amount": float(payload.amount),
                    "category": payload.category.strip(),
                    "type": payload.type,
                    "note": payload.note.strip() if payload.note else None,
                    "created_at": created_at,
                },
            )
            new_id = int(result.scalar_one())

            row = conn.execute(
                text("""
                SELECT id, amount, category, type, note, created_at,
                       receipt_file_name, receipt_uploaded_at
                FROM transactions
                WHERE id = :id;
                """),
                {"id": new_id},
            ).mappings().fetchone()

        if row is None:
            raise HTTPException(status_code=500, detail="Failed to read saved transaction")

        saved_transaction = Transaction(**dict(row))
        budget_alert = None

        if payload.type == "expense":
            budget_alert = get_category_budget_alert(user["id"], payload.category.strip())

        return {
            "transaction": saved_transaction.model_dump(),
            "budget_alert": budget_alert,
        }

    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


# --- Suggest a category from a store name or note ---
# "Ask your money" uses Groq (free tier) to understand the question when
# GROQ_API_KEY is set. Without it, or when Groq fails, simple rules are used.
# The free tier has a small daily limit, so we stop calling Groq after
# GROQ_DAILY_LIMIT questions a day and use the rules for the rest of the day.
groq_usage = {"day": None, "count": 0}


def groq_allowed_now() -> bool:
    limit = int(os.getenv("GROQ_DAILY_LIMIT", "60"))
    today = datetime.now(timezone.utc).date()
    if groq_usage["day"] != today:
        groq_usage["day"] = today
        groq_usage["count"] = 0
    if groq_usage["count"] >= limit:
        return False
    groq_usage["count"] += 1
    return True


@app.get("/stats")
def get_stats(
    period: str = "this_month",
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Numbers for the Insights page: totals, spending by category and the last six months."""
    if period not in PERIODS:
        raise HTTPException(status_code=400, detail="Unknown period")

    with engine.begin() as conn:
        rows = conn.execute(
            text("""
            SELECT amount, category, type, created_at
            FROM transactions
            WHERE user_id = :user_id;
            """),
            {"user_id": user["id"]},
        ).mappings().fetchall()

    today = datetime.now(timezone.utc).date()
    return build_stats([dict(r) for r in rows], today, period)


@app.post("/ask")
def ask_your_money(
    body: AskQuestion,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Answer a plain-English question about the logged in user's own transactions."""
    with engine.begin() as conn:
        rows = conn.execute(
            text("""
            SELECT id, amount, category, type, note, created_at
            FROM transactions
            WHERE user_id = :user_id
            ORDER BY created_at DESC, id DESC
            LIMIT 5000;
            """),
            {"user_id": user["id"]},
        ).mappings().fetchall()
    rows = [dict(r) for r in rows]

    def understand_with_groq(question: str, categories: list[str], today):
        api_key = os.getenv("GROQ_API_KEY")
        if not api_key or not groq_allowed_now():
            return None
        model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
        return ask_groq(question, categories, today, api_key, model)

    today = datetime.now(timezone.utc).date()
    return answer_question(body.question.strip(), rows, today, groq=understand_with_groq)


@app.get("/categories/suggest")
def suggest_transaction_category(
    note: str = Query(..., min_length=2, max_length=100),
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Suggest a category for a store name, using the built-in list and the user's own history."""
    try:
        with engine.begin() as conn:
            rows = conn.execute(
                text("""
                SELECT note, category
                FROM transactions
                WHERE user_id = :user_id AND note IS NOT NULL AND TRIM(note) <> ''
                ORDER BY id DESC
                LIMIT 2000;
                """),
                {"user_id": user["id"]},
            ).fetchall()
    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")

    history = [(row[0], row[1]) for row in rows]
    suggestion = suggest_category(note, history)

    if suggestion is None:
        return {"category": None, "confidence": 0}
    return suggestion


# --- Convert a photo to JPEG (used by the receipt scanner) ---
@app.post("/receipts/convert")
def convert_receipt_image(
    file: UploadFile = File(...),
    max_side: int = 2000,
    user: dict[str, Any] = Depends(get_current_user),
) -> Response:
    """Turn a photo (like an iPhone HEIC) into a JPEG the browser can read. Nothing is saved."""
    max_side = min(max(max_side, 800), 3000)

    data = file.file.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(status_code=413, detail="That file is too big. The limit is 10 MB.")

    try:
        jpeg = shrink_photo(data, max_side)
    except ValueError:
        raise HTTPException(status_code=400, detail="That file could not be read as a photo.")

    return Response(content=jpeg, media_type="image/jpeg")


# --- Upload receipt endpoint ---
@app.post("/transactions/{transaction_id}/receipt", status_code=201)
def upload_receipt(
    transaction_id: int,
    file: UploadFile = File(...),
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Save a receipt file inside the database for an existing transaction."""
    if user["is_demo"]:
        raise HTTPException(
            status_code=403,
            detail="Receipts are not saved in the demo. Create an account to keep your receipts.",
        )

    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT id FROM transactions WHERE id = :id AND user_id = :user_id;"),
            {"id": transaction_id, "user_id": user["id"]},
        ).mappings().fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Transaction not found")

    data = file.file.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(status_code=413, detail="That file is too big. The limit is 10 MB.")

    file_name = Path(file.filename).name if file.filename else "receipt"
    content_type = file.content_type
    if not content_type or content_type == "application/octet-stream":
        # some browsers send no useful type, so fall back to the file extension
        content_type = mimetypes.guess_type(file_name)[0] or "application/octet-stream"

    if looks_like_photo(content_type, file_name):
        try:
            data = shrink_photo(data)
            file_name = f"{Path(file_name).stem}.jpg"
            content_type = "image/jpeg"
        except ValueError:
            # can't read it as an image, so keep it as it is if it is small enough
            pass

    if len(data) > MAX_RECEIPT_BYTES and content_type != "image/jpeg":
        raise HTTPException(
            status_code=413,
            detail="That file is too big. Files that are not photos can be up to 2 MB.",
        )

    uploaded_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    try:
        with engine.begin() as conn:
            conn.execute(
                text("""
                UPDATE transactions
                SET receipt_file_name = :receipt_file_name,
                    receipt_uploaded_at = :receipt_uploaded_at,
                    receipt_content_type = :receipt_content_type,
                    receipt_data = :receipt_data
                WHERE id = :id AND user_id = :user_id;
                """),
                {
                    "receipt_file_name": file_name,
                    "receipt_uploaded_at": uploaded_at,
                    "receipt_content_type": content_type,
                    "receipt_data": data,
                    "id": transaction_id,
                    "user_id": user["id"],
                },
            )

            updated = conn.execute(
                text("""
                SELECT id, amount, category, type, note, created_at,
                       receipt_file_name, receipt_uploaded_at
                FROM transactions
                WHERE id = :id;
                """),
                {"id": transaction_id},
            ).mappings().fetchone()

    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")

    if updated is None:
        raise HTTPException(status_code=500, detail="Failed to read updated transaction")

    return {"transaction": Transaction(**dict(updated)).model_dump()}


def read_receipt(transaction_id: int, user_id: int) -> tuple[bytes, str, str]:
    """Return (file bytes, file name, content type) or raise a 404."""
    with engine.begin() as conn:
        row = conn.execute(
            text("""
            SELECT receipt_file_name, receipt_content_type, receipt_data
            FROM transactions
            WHERE id = :id AND user_id = :user_id;
            """),
            {"id": transaction_id, "user_id": user_id},
        ).mappings().fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Transaction not found")

    if not row["receipt_file_name"] or row["receipt_data"] is None:
        raise HTTPException(status_code=404, detail="Receipt not found for this transaction")

    return (
        bytes(row["receipt_data"]),
        row["receipt_file_name"],
        row["receipt_content_type"] or "application/octet-stream",
    )


# --- Download receipt endpoint ---
@app.get("/transactions/{transaction_id}/receipt")
def get_receipt(
    transaction_id: int,
    user: dict[str, Any] = Depends(get_current_user),
) -> Response:
    """Return the uploaded receipt as a download."""
    data, file_name, content_type = read_receipt(transaction_id, user["id"])
    return Response(
        content=data,
        media_type=content_type,
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(file_name)}",
            "X-Content-Type-Options": "nosniff",
        },
    )


# --- Preview receipt endpoint ---
@app.get("/transactions/{transaction_id}/receipt/preview")
def preview_receipt(
    transaction_id: int,
    user: dict[str, Any] = Depends(get_current_user),
) -> Response:
    """Show the receipt in the browser (images and PDFs). Other types download instead."""
    data, file_name, content_type = read_receipt(transaction_id, user["id"])
    disposition = "inline" if can_show_inline(content_type) else "attachment"
    return Response(
        content=data,
        media_type=content_type,
        headers={
            "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(file_name)}",
            "X-Content-Type-Options": "nosniff",
        },
    )
