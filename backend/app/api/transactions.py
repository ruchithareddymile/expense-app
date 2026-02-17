import sqlite3
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db.database import get_conn
from app.schemas.transactions import Transaction, TransactionCreate

router = APIRouter(prefix="/transactions", tags=["transactions"])


@router.get("")
def list_transactions() -> dict[str, Any]:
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


@router.post("", status_code=201)
def create_transaction(payload: TransactionCreate) -> Transaction:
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
            if cur.lastrowid is None:
                raise HTTPException(status_code=500, detail="Failed to create transaction")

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