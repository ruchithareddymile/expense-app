from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI()

# SQLite file stored next to this file
DB_PATH = Path(__file__).parent / "expenses.db"


class TransactionCreate(BaseModel):
    amount: float = Field(..., gt=0)
    category: str = Field(..., min_length=1, max_length=50)
    type: str = Field(..., pattern="^(income|expense)$")
    note: Optional[str] = Field(default=None, max_length=200)


class Transaction(TransactionCreate):
    id: int
    created_at: str


# Budget models
class BudgetSet(BaseModel):
    monthly_limit: float = Field(..., gt=0)


# Allow the Vite dev server to call this API from the browser
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"] ,
    allow_headers=["*"] ,
)


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                amount REAL NOT NULL,
                category TEXT NOT NULL,
                type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
                note TEXT,
                created_at TEXT NOT NULL
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS budget (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                monthly_limit REAL NOT NULL CHECK (monthly_limit > 0),
                updated_at TEXT NOT NULL
            );
            """
        )
        conn.commit()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def get_summary_totals() -> dict[str, float]:
    """Compute total income, total expenses, and available balance."""
    with get_conn() as conn:
        income_row = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE type = 'income';"
        ).fetchone()
        expense_row = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE type = 'expense';"
        ).fetchone()

    income_total = float(income_row["total"] if income_row else 0)
    expense_total = float(expense_row["total"] if expense_row else 0)
    balance = income_total - expense_total

    return {
        "income_total": income_total,
        "expense_total": expense_total,
        "balance": balance,
    }


@app.on_event("startup")
def on_startup() -> None:
    init_db()



@app.get("/")
def root() -> dict[str, str]:
    return {"message": "Backend is running"}


@app.get("/summary")
def get_summary() -> dict[str, float]:
    """Return total income, total expenses, and available balance."""
    return get_summary_totals()


# --- Budget endpoints ---

@app.get("/budget")
def get_budget() -> dict[str, Optional[float]]:
    """Return the saved global monthly budget, or None if not set."""
    with get_conn() as conn:
        row = conn.execute(
            "SELECT monthly_limit FROM budget WHERE id = 1;"
        ).fetchone()

    if row is None:
        return {"monthly_limit": None}

    return {"monthly_limit": float(row["monthly_limit"])}


@app.post("/budget", status_code=201)
def set_budget(payload: BudgetSet) -> dict[str, float]:
    """Save (insert or update) the global monthly budget."""
    updated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    try:
        with get_conn() as conn:
            conn.execute(
                """
                INSERT INTO budget (id, monthly_limit, updated_at)
                VALUES (1, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    monthly_limit = excluded.monthly_limit,
                    updated_at = excluded.updated_at;
                """,
                (float(payload.monthly_limit), updated_at),
            )
            conn.commit()

        return {"monthly_limit": float(payload.monthly_limit)}

    except sqlite3.Error as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")


@app.get("/transactions")
def list_transactions() -> dict[str, Any]:
    """Return all saved transactions (latest first)."""
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, amount, category, type, note, created_at
            FROM transactions
            ORDER BY datetime(created_at) DESC, id DESC;
            """
        ).fetchall()

    items = [dict(r) for r in rows]
    return {"count": len(items), "items": items}


@app.post("/transactions", status_code=201)
def create_transaction(payload: TransactionCreate) -> Transaction:
    """Create a transaction row and return the saved record."""
    created_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    try:
        with get_conn() as conn:
            cur = conn.execute(
                """
                INSERT INTO transactions (amount, category, type, note, created_at)
                VALUES (?, ?, ?, ?, ?);
                """,
                (
                    float(payload.amount),
                    payload.category.strip(),
                    payload.type,
                    payload.note.strip() if payload.note else None,
                    created_at,
                ),
            )
            new_id = int(cur.lastrowid)
            conn.commit()

            row = conn.execute(
                """
                SELECT id, amount, category, type, note, created_at
                FROM transactions
                WHERE id = ?;
                """,
                (new_id,),
            ).fetchone()

        if row is None:
            raise HTTPException(status_code=500, detail="Failed to read saved transaction")

        return Transaction(**dict(row))

    except sqlite3.Error as e:
        raise HTTPException(status_code=500, detail=f"Database error: {e}")
