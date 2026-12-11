from __future__ import annotations

import os
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional
from uuid import uuid4

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import (
    CheckConstraint,
    Column,
    Float,
    Integer,
    MetaData,
    Table,
    Text,
    text,
)
from sqlalchemy.exc import SQLAlchemyError

from database import make_engine

app = FastAPI()

# One engine for the whole app. It uses Postgres (Neon) when DATABASE_URL is set,
# and a local SQLite file otherwise. See database.py.
engine = make_engine()


# --- Receipts directory helper ---
def get_receipts_dir() -> Path:
    base = Path(__file__).parent / "uploads" / "receipts"
    base.mkdir(parents=True, exist_ok=True)
    return base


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
    receipt_file_path: Optional[str] = None
    receipt_uploaded_at: Optional[str] = None


# Budget models
class BudgetSet(BaseModel):
    monthly_limit: float = Field(..., gt=0)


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
    Column("receipt_file_path", Text),
    Column("receipt_uploaded_at", Text),
)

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


def init_db() -> None:
    """Create the tables if they do not exist yet."""
    metadata.create_all(engine)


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


def get_summary_totals_by_filter(time_filter: str = "all_time") -> dict[str, float]:
    start_iso = get_time_filter_start(time_filter)

    with engine.begin() as conn:
        if start_iso is None:
            income_row = conn.execute(
                text("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE type = 'income';"),
            ).mappings().fetchone()
            expense_row = conn.execute(
                text("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE type = 'expense';"),
            ).mappings().fetchone()
        else:
            income_row = conn.execute(
                text("""
                SELECT COALESCE(SUM(amount), 0) AS total
                FROM transactions
                WHERE type = 'income' AND created_at >= :created_at_start;
                """),
                {"created_at_start": start_iso},
            ).mappings().fetchone()
            expense_row = conn.execute(
                text("""
                SELECT COALESCE(SUM(amount), 0) AS total
                FROM transactions
                WHERE type = 'expense' AND created_at >= :created_at_start;
                """),
                {"created_at_start": start_iso},
            ).mappings().fetchone()

    income_total = float(income_row["total"] if income_row else 0)
    expense_total = float(expense_row["total"] if expense_row else 0)
    balance = income_total - expense_total

    return {
        "income_total": income_total,
        "expense_total": expense_total,
        "balance": balance,
    }


def get_summary_totals() -> dict[str, float]:
    """Compute total income, total expenses, and available balance."""
    return get_summary_totals_by_filter("all_time")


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


def get_monthly_spent(month_start_iso: str, next_month_start_iso: str) -> float:
    """Sum expense amounts within [month_start, next_month_start) using created_at (UTC ISO)."""
    with engine.begin() as conn:
        row = conn.execute(
            text("""
            SELECT COALESCE(SUM(amount), 0) AS total
            FROM transactions
            WHERE type = 'expense'
              AND created_at >= :created_at_start
              AND created_at < :created_at_end;
            """),
            {
                "created_at_start": month_start_iso,
                "created_at_end": next_month_start_iso,
            },
        ).mappings().fetchone()

    return float(row["total"] if row else 0)


def get_category_budget_statuses() -> list[dict[str, Any]]:
    """Return predefined categories with saved budget and current month spending."""
    month_start_iso, next_month_start_iso = get_month_bounds_utc()

    with engine.begin() as conn:
        budget_rows = conn.execute(
            text("""
            SELECT category, monthly_limit
            FROM category_budgets
            ORDER BY category ASC;
            """),
        ).mappings().fetchall()

        spent_rows = conn.execute(
            text("""
            SELECT category, COALESCE(SUM(amount), 0) AS spent_this_month
            FROM transactions
            WHERE type = 'expense'
              AND created_at >= :created_at_start
              AND created_at < :created_at_end
            GROUP BY category
            ORDER BY category ASC;
            """),
            {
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
def get_category_budget_alert(category: str) -> Optional[dict[str, Any]]:
    """Return over-budget info for one category for the current month."""
    if category not in PREDEFINED_CATEGORIES:
        return None

    month_start_iso, next_month_start_iso = get_month_bounds_utc()

    with engine.begin() as conn:
        budget_row = conn.execute(
            text("""
            SELECT monthly_limit
            FROM category_budgets
            WHERE category = :category;
            """),
            {"category": category},
        ).mappings().fetchone()

        if budget_row is None:
            return None

        spent_row = conn.execute(
            text("""
            SELECT COALESCE(SUM(amount), 0) AS spent_this_month
            FROM transactions
            WHERE type = 'expense'
              AND category = :category
              AND created_at >= :created_at_start
              AND created_at < :created_at_end;
            """),
            {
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


@app.on_event("startup")
def on_startup() -> None:
    init_db()



@app.get("/")
def root() -> dict[str, str]:
    return {"message": "Backend is running"}


@app.get("/summary")
def get_summary(time_filter: str = "all_time") -> dict[str, float]:
    """Return total income, total expenses, and available balance for the selected time filter."""
    return get_summary_totals_by_filter(time_filter)


# --- Budget endpoints ---

@app.get("/budget")
def get_budget() -> dict[str, Optional[float]]:
    """Return the saved global monthly budget, or None if not set."""
    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT monthly_limit FROM budget WHERE id = 1;"),
        ).mappings().fetchone()

    if row is None:
        return {"monthly_limit": None}

    return {"monthly_limit": float(row["monthly_limit"])}


@app.post("/budget", status_code=201)
def set_budget(payload: BudgetSet) -> dict[str, float]:
    """Save (insert or update) the global monthly budget."""
    updated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    try:
        with engine.begin() as conn:
            conn.execute(
                text("""
                INSERT INTO budget (id, monthly_limit, updated_at)
                VALUES (1, :monthly_limit, :updated_at)
                ON CONFLICT(id) DO UPDATE SET
                    monthly_limit = excluded.monthly_limit,
                    updated_at = excluded.updated_at;
                """),
                {
                    "monthly_limit": float(payload.monthly_limit),
                    "updated_at": updated_at,
                },
            )

        return {"monthly_limit": float(payload.monthly_limit)}

    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


# --- Monthly budget status endpoint ---

@app.get("/budget/status")
def get_budget_status() -> dict[str, Optional[float] | Optional[bool]]:
    """Return current-month spending and budget status for the saved global budget."""
    month_start_iso, next_month_start_iso = get_month_bounds_utc()
    spent_this_month = get_monthly_spent(month_start_iso, next_month_start_iso)

    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT monthly_limit FROM budget WHERE id = 1;"),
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
def get_category_budgets() -> dict[str, Any]:
    """Return predefined category budgets with current month status."""
    items = get_category_budget_statuses()
    return {"count": len(items), "items": items}



@app.post("/category-budgets", status_code=201)
def set_category_budget(payload: CategoryBudgetSet) -> dict[str, Any]:
    """Create or update a monthly budget for one predefined category."""
    category = payload.category.strip()
    if category not in PREDEFINED_CATEGORIES:
        raise HTTPException(status_code=400, detail="Invalid category")

    updated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    try:
        with engine.begin() as conn:
            conn.execute(
                text("""
                INSERT INTO category_budgets (category, monthly_limit, updated_at)
                VALUES (:category, :monthly_limit, :updated_at)
                ON CONFLICT(category) DO UPDATE SET
                    monthly_limit = excluded.monthly_limit,
                    updated_at = excluded.updated_at;
                """),
                {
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
def delete_category_budget(category_name: str) -> dict[str, str]:
    """Delete a saved category budget."""
    category = category_name.strip()

    if category not in PREDEFINED_CATEGORIES:
        raise HTTPException(status_code=400, detail="Invalid category")

    try:
        with engine.begin() as conn:
            row = conn.execute(
                text("SELECT category FROM category_budgets WHERE category = :category;"),
                {"category": category},
            ).mappings().fetchone()

            if row is None:
                raise HTTPException(status_code=404, detail="Category budget not found")

            conn.execute(
                text("DELETE FROM category_budgets WHERE category = :category;"),
                {"category": category},
            )

        return {"message": "Category budget deleted"}

    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


@app.get("/transactions")
def list_transactions(time_filter: str = "all_time") -> dict[str, Any]:
    """Return saved transactions for the selected time filter (latest first)."""
    start_iso = get_time_filter_start(time_filter)

    with engine.begin() as conn:
        if start_iso is None:
            rows = conn.execute(
                text("""
                SELECT id, amount, category, type, note, created_at,
                       receipt_file_name, receipt_file_path, receipt_uploaded_at
                FROM transactions
                ORDER BY created_at DESC, id DESC;
                """),
            ).mappings().fetchall()
        else:
            rows = conn.execute(
                text("""
                SELECT id, amount, category, type, note, created_at,
                       receipt_file_name, receipt_file_path, receipt_uploaded_at
                FROM transactions
                WHERE created_at >= :created_at_start
                ORDER BY created_at DESC, id DESC;
                """),
                {"created_at_start": start_iso},
            ).mappings().fetchall()

    items = [dict(r) for r in rows]
    return {"count": len(items), "items": items}



@app.post("/transactions", status_code=201)
def create_transaction(payload: TransactionCreate) -> dict[str, Any]:
    """Create a transaction row and return the saved record."""
    now_dt = datetime.now(timezone.utc)
    created_at = now_dt.isoformat(timespec="seconds")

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
                INSERT INTO transactions (amount, category, type, note, created_at)
                VALUES (:amount, :category, :type, :note, :created_at)
                RETURNING id;
                """),
                {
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
                       receipt_file_name, receipt_file_path, receipt_uploaded_at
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
            budget_alert = get_category_budget_alert(payload.category.strip())

        return {
            "transaction": saved_transaction.model_dump(),
            "budget_alert": budget_alert,
        }

    except SQLAlchemyError as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


# --- Upload receipt endpoint ---
@app.post("/transactions/{transaction_id}/receipt", status_code=201)
def upload_receipt(transaction_id: int, file: UploadFile = File(...)) -> dict[str, Any]:
    """Upload a receipt file for an existing transaction and link it."""
    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT id FROM transactions WHERE id = :id;"),
            {"id": transaction_id},
        ).mappings().fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Transaction not found")

    suffix = Path(file.filename).suffix if file.filename else ""
    unique_name = f"{uuid4().hex}{suffix}"

    receipts_dir = get_receipts_dir()
    file_path = receipts_dir / unique_name

    try:
        with file_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {e}")

    uploaded_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    try:
        with engine.begin() as conn:
            conn.execute(
                text("""
                UPDATE transactions
                SET receipt_file_name = :receipt_file_name,
                    receipt_file_path = :receipt_file_path,
                    receipt_uploaded_at = :receipt_uploaded_at
                WHERE id = :id;
                """),
                {
                    "receipt_file_name": unique_name,
                    "receipt_file_path": str(file_path),
                    "receipt_uploaded_at": uploaded_at,
                    "id": transaction_id,
                },
            )

            updated = conn.execute(
                text("""
                SELECT id, amount, category, type, note, created_at,
                       receipt_file_name, receipt_file_path, receipt_uploaded_at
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


# --- Download receipt endpoint ---
@app.get("/transactions/{transaction_id}/receipt")
def get_receipt(transaction_id: int) -> FileResponse:
    """Return the uploaded receipt file for a transaction."""
    with engine.begin() as conn:
        row = conn.execute(
            text("""
            SELECT receipt_file_path, receipt_file_name
            FROM transactions
            WHERE id = :id;
            """),
            {"id": transaction_id},
        ).mappings().fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Transaction not found")

    receipt_file_path = row["receipt_file_path"]
    receipt_file_name = row["receipt_file_name"]

    if not receipt_file_path or not receipt_file_name:
        raise HTTPException(status_code=404, detail="Receipt not found for this transaction")

    file_path = Path(receipt_file_path)
    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(status_code=404, detail="Receipt file is missing")

    return FileResponse(path=file_path, filename=receipt_file_name)


# --- Preview receipt endpoint ---
@app.get("/transactions/{transaction_id}/receipt/preview")
def preview_receipt(transaction_id: int) -> FileResponse:
    """Return the uploaded receipt file inline for browser preview."""
    with engine.begin() as conn:
        row = conn.execute(
            text("""
            SELECT receipt_file_path, receipt_file_name
            FROM transactions
            WHERE id = :id;
            """),
            {"id": transaction_id},
        ).mappings().fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Transaction not found")

    receipt_file_path = row["receipt_file_path"]
    receipt_file_name = row["receipt_file_name"]

    if not receipt_file_path or not receipt_file_name:
        raise HTTPException(status_code=404, detail="Receipt not found for this transaction")

    file_path = Path(receipt_file_path)
    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(status_code=404, detail="Receipt file is missing")

    return FileResponse(path=file_path)
