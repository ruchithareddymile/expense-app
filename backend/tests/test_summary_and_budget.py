import os
import sqlite3
import importlib
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient


def make_client(tmp_path):
    """Create a TestClient backed by a fresh temporary SQLite DB."""
    test_db = tmp_path / "test_expenses.db"
    os.environ["EXPENSE_DB_PATH"] = str(test_db)

    # Add backend/ to Python path so we can import main.py normally
    backend_dir = Path(__file__).resolve().parents[1]
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))

    import main
    importlib.reload(main)

    main.init_db()
    return TestClient(main.app)


def create_txn(client: TestClient, amount: float, category: str, txn_type: str, note=None):
    r = client.post(
        "/transactions",
        json={"amount": amount, "category": category, "type": txn_type, "note": note},
    )
    assert r.status_code == 201
    data = r.json()
    return data["transaction"] if "transaction" in data else data


def set_budget(client: TestClient, monthly_limit: float):
    r = client.post("/budget", json={"monthly_limit": monthly_limit})
    assert r.status_code == 201
    return r.json()


def set_txn_created_at(txn_id: int, dt: datetime):
    db_path = os.environ["EXPENSE_DB_PATH"]
    created_at = dt.astimezone(timezone.utc).isoformat(timespec="seconds")

    conn = sqlite3.connect(db_path)
    try:
        conn.execute(
            "UPDATE transactions SET created_at = ? WHERE id = ?;",
            (created_at, txn_id),
        )
        conn.commit()
    finally:
        conn.close()


def current_month_start() -> datetime:
    now = datetime.now(timezone.utc)
    return now.replace(day=1, hour=12, minute=0, second=0, microsecond=0)


def ids_from_items(items):
    return [item["id"] for item in items]


def test_summary_empty_db_returns_zeros(tmp_path):
    client = make_client(tmp_path)

    r = client.get("/summary")
    assert r.status_code == 200
    data = r.json()

    assert data["income_total"] == 0
    assert data["expense_total"] == 0
    assert data["balance"] == 0


def test_summary_updates_after_income_and_expense(tmp_path):
    client = make_client(tmp_path)

    create_txn(client, 250, "Other", "income")
    create_txn(client, 300, "Food", "expense")

    r = client.get("/summary")
    assert r.status_code == 200
    data = r.json()

    assert data["income_total"] == 250
    assert data["expense_total"] == 300
    assert data["balance"] == -50


def test_budget_saves_and_loads(tmp_path):
    client = make_client(tmp_path)

    set_budget(client, 100)

    r = client.get("/budget")
    assert r.status_code == 200
    data = r.json()

    assert data["monthly_limit"] == 100

def test_over_budget_becomes_true(tmp_path):
    client = make_client(tmp_path)

    set_budget(client, 100)
    create_txn(client, 40, "Food", "expense")
    create_txn(client, 70, "Food", "expense")

    r = client.get("/budget/status")
    assert r.status_code == 200
    data = r.json()

    assert data["monthly_limit"] == 100
    assert data["spent_this_month"] == 110
    assert data["remaining"] == -10
    assert data["over_budget"] is True


def test_income_does_not_affect_monthly_spent(tmp_path):
    client = make_client(tmp_path)

    set_budget(client, 100)
    create_txn(client, 40, "Food", "expense")
    create_txn(client, 500, "Salary", "income")

    r = client.get("/budget/status")
    assert r.status_code == 200
    data = r.json()

    assert data["spent_this_month"] == 40


def test_transactions_filter_this_month_returns_only_current_month_records(tmp_path):
    client = make_client(tmp_path)

    current_txn = create_txn(client, 25, "Food", "expense")
    previous_month_txn = create_txn(client, 40, "Transport", "expense")

    month_start = current_month_start()
    set_txn_created_at(current_txn["id"], month_start + timedelta(days=1))
    set_txn_created_at(previous_month_txn["id"], month_start - timedelta(days=1))

    r = client.get("/transactions?time_filter=this_month")
    assert r.status_code == 200
    data = r.json()

    assert data["count"] == 1
    assert data["items"][0]["id"] == current_txn["id"]
    assert data["items"][0]["category"] == "Food"


def test_transactions_are_returned_newest_first(tmp_path):
    client = make_client(tmp_path)

    older_txn = create_txn(client, 10, "Food", "expense")
    newer_txn = create_txn(client, 20, "Transport", "expense")

    month_start = current_month_start()
    set_txn_created_at(older_txn["id"], month_start + timedelta(days=1))
    set_txn_created_at(newer_txn["id"], month_start + timedelta(days=2))

    r = client.get("/transactions")
    assert r.status_code == 200
    data = r.json()

    assert data["count"] == 2
    assert ids_from_items(data["items"])[0] == newer_txn["id"]
    assert ids_from_items(data["items"])[1] == older_txn["id"]


def test_transaction_note_is_saved(tmp_path):
    client = make_client(tmp_path)

    create_txn(client, 15, "Food", "expense", note="Lunch with friends")

    r = client.get("/transactions")
    assert r.status_code == 200
    data = r.json()

    assert data["count"] == 1
    assert data["items"][0]["note"] == "Lunch with friends"


def test_transaction_note_can_be_empty(tmp_path):
    client = make_client(tmp_path)

    create_txn(client, 12, "Food", "expense")

    r = client.get("/transactions")
    assert r.status_code == 200
    data = r.json()

    assert data["count"] == 1
    assert data["items"][0]["note"] is None


def test_summary_filter_this_month_excludes_previous_month_records(tmp_path):
    client = make_client(tmp_path)

    current_income = create_txn(client, 500, "Salary", "income")
    current_expense = create_txn(client, 100, "Food", "expense")
    previous_expense = create_txn(client, 75, "Transport", "expense")

    month_start = current_month_start()
    set_txn_created_at(current_income["id"], month_start + timedelta(days=1))
    set_txn_created_at(current_expense["id"], month_start + timedelta(days=2))
    set_txn_created_at(previous_expense["id"], month_start - timedelta(days=1))

    r = client.get("/summary?time_filter=this_month")
    assert r.status_code == 200
    data = r.json()

    assert data["income_total"] == 500
    assert data["expense_total"] == 100
    assert data["balance"] == 400


def test_budget_status_under_budget(tmp_path):
    client = make_client(tmp_path)

    set_budget(client, 100)
    create_txn(client, 40, "Food", "expense")

    r = client.get("/budget/status")
    assert r.status_code == 200
    data = r.json()

    assert data["monthly_limit"] == 100
    assert data["spent_this_month"] == 40
    assert data["remaining"] == 60
    assert data["over_budget"] is False


def test_budget_status_equal_to_limit_is_not_over_budget(tmp_path):
    client = make_client(tmp_path)

    set_budget(client, 100)
    create_txn(client, 100, "Food", "expense")

    r = client.get("/budget/status")
    assert r.status_code == 200
    data = r.json()

    assert data["monthly_limit"] == 100
    assert data["spent_this_month"] == 100
    assert data["remaining"] == 0
    assert data["over_budget"] is False



def test_transactions_filter_this_year_excludes_previous_year_records(tmp_path):
    client = make_client(tmp_path)

    current_year_txn = create_txn(client, 60, "Food", "expense")
    previous_year_txn = create_txn(client, 90, "Transport", "expense")

    now = datetime.now(timezone.utc)
    current_year_date = now.replace(month=1, day=15, hour=12, minute=0, second=0, microsecond=0)
    previous_year_date = current_year_date.replace(year=current_year_date.year - 1)

    set_txn_created_at(current_year_txn["id"], current_year_date)
    set_txn_created_at(previous_year_txn["id"], previous_year_date)

    r = client.get("/transactions?time_filter=this_year")
    assert r.status_code == 200
    data = r.json()

    assert data["count"] == 1
    assert ids_from_items(data["items"]) == [current_year_txn["id"]]