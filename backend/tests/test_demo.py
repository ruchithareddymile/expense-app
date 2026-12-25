import importlib
import io
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image


def setup_test_app(tmp_path: Path):
    os.environ["EXPENSE_DB_PATH"] = str(tmp_path / "test_demo.db")
    os.environ["SECRET_KEY"] = "test-secret-key-for-the-tests-only"

    backend_dir = Path(__file__).resolve().parents[1]
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))

    for name in ("main", "auth", "category_model"):
        if name in sys.modules:
            del sys.modules[name]

    import main
    importlib.reload(main)
    main.init_db()
    return main


def start_demo(main) -> TestClient:
    client = TestClient(main.app)
    response = client.post("/auth/demo")
    assert response.status_code == 201
    client.headers.update({"Authorization": f"Bearer {response.json()['token']}"})
    return client


def tiny_png() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (10, 10), "white").save(out, format="PNG")
    return out.getvalue()


def test_demo_starts_with_sample_data_and_budgets(tmp_path: Path):
    main = setup_test_app(tmp_path)
    client = TestClient(main.app)

    response = client.post("/auth/demo")
    assert response.status_code == 201
    body = response.json()
    assert body["demo"] is True and body["email"] == "Demo visitor"
    client.headers.update({"Authorization": f"Bearer {body['token']}"})

    me = client.get("/auth/me").json()
    assert me["demo"] is True and me["email"].endswith("@demo.invalid")

    transactions = client.get("/transactions").json()
    assert transactions["count"] == len(main.DEMO_TRANSACTIONS)

    summary = client.get("/summary").json()
    assert summary["income_total"] > 0 and summary["expense_total"] > 0

    # some of it is from this month, so the "this month" filter is not empty
    this_month = client.get("/transactions?time_filter=this_month").json()
    assert this_month["count"] > 0

    assert client.get("/budget").json() == {"monthly_limit": main.DEMO_MONTHLY_BUDGET}
    food = [i for i in client.get("/category-budgets").json()["items"] if i["category"] == "Food"][0]
    assert food["monthly_limit"] == main.DEMO_CATEGORY_BUDGETS["Food"]


def test_each_demo_is_separate_and_cannot_see_real_accounts(tmp_path: Path):
    main = setup_test_app(tmp_path)

    real = TestClient(main.app)
    token = real.post(
        "/auth/register", json={"email": "ruchitha@example.com", "password": "password123"}
    ).json()["token"]
    real.headers.update({"Authorization": f"Bearer {token}"})
    real.post("/transactions", json={"amount": 5, "category": "Food", "type": "expense", "note": "mine"})

    first = start_demo(main)
    second = start_demo(main)

    # changes in one demo do not show up in another one
    first.post("/transactions", json={"amount": 1, "category": "Food", "type": "expense", "note": "x"})
    assert first.get("/transactions").json()["count"] == len(main.DEMO_TRANSACTIONS) + 1
    assert second.get("/transactions").json()["count"] == len(main.DEMO_TRANSACTIONS)

    # and the real account never sees demo data
    assert real.get("/transactions").json()["count"] == 1


def test_demo_cannot_save_receipts_but_can_convert_photos_for_scanning(tmp_path: Path):
    main = setup_test_app(tmp_path)
    client = start_demo(main)

    txn_id = client.get("/transactions").json()["items"][0]["id"]
    upload = client.post(
        f"/transactions/{txn_id}/receipt",
        files={"file": ("receipt.png", tiny_png(), "image/png")},
    )
    assert upload.status_code == 403

    # scanning still works, because it saves nothing
    convert = client.post(
        "/receipts/convert", files={"file": ("receipt.png", tiny_png(), "image/png")}
    )
    assert convert.status_code == 200


def test_demo_is_limited_to_100_transactions(tmp_path: Path):
    main = setup_test_app(tmp_path)
    main.DEMO_MAX_TRANSACTIONS = len(main.DEMO_TRANSACTIONS) + 2
    client = start_demo(main)

    payload = {"amount": 1, "category": "Food", "type": "expense", "note": "x"}
    assert client.post("/transactions", json=payload).status_code == 201
    assert client.post("/transactions", json=payload).status_code == 201
    assert client.post("/transactions", json=payload).status_code == 403


def test_old_demo_accounts_and_their_data_are_cleaned_up(tmp_path: Path):
    main = setup_test_app(tmp_path)

    # a real account must survive the cleanup
    real = TestClient(main.app)
    real.post("/auth/register", json={"email": "ruchitha@example.com", "password": "password123"})

    old_demo = start_demo(main)
    assert old_demo.get("/transactions").json()["count"] > 0
    old_email = old_demo.get("/auth/me").json()["email"]

    # pretend the demo started two days ago
    two_days_ago = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat(timespec="seconds")
    with main.engine.begin() as conn:
        conn.execute(main.text("UPDATE users SET created_at = :c WHERE is_demo = 1;"), {"c": two_days_ago})

    start_demo(main)  # starting a new demo removes the old one

    with main.engine.begin() as conn:
        users = conn.execute(main.text("SELECT email, is_demo FROM users ORDER BY id;")).fetchall()
        owners = conn.execute(main.text("SELECT DISTINCT user_id FROM transactions;")).fetchall()

    assert len(users) == 2  # the real account and the new demo
    assert sum(u[1] for u in users) == 1
    assert len(owners) == 1  # only the new demo has transactions left
    # (SQLite can hand the freed id to the new demo, so check by email, not by the old ticket)
    assert old_email not in [u[0] for u in users]


def test_too_many_demos_are_refused(tmp_path: Path):
    main = setup_test_app(tmp_path)
    main.DEMO_MAX_PER_HOUR = 2
    main.demo_started_at.clear()

    client = TestClient(main.app)
    assert client.post("/auth/demo").status_code == 201
    assert client.post("/auth/demo").status_code == 201
    third = client.post("/auth/demo")
    assert third.status_code == 429
    assert "try again" in third.json()["detail"].lower()


def test_demo_cannot_log_in_with_a_password(tmp_path: Path):
    main = setup_test_app(tmp_path)
    client = start_demo(main)
    email = client.get("/auth/me").json()["email"]

    for guess in ("password123", "demo", "12345678"):
        response = TestClient(main.app).post("/auth/login", json={"email": email, "password": guess})
        assert response.status_code in (401, 422)


def test_existing_database_without_is_demo_is_upgraded(tmp_path: Path):
    """Neon already has a users table, so init_db must add the new column to it."""
    import sqlite3

    os.environ["EXPENSE_DB_PATH"] = str(tmp_path / "old_users.db")
    conn = sqlite3.connect(os.environ["EXPENSE_DB_PATH"])
    conn.execute(
        "CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, "
        "password_hash TEXT NOT NULL, created_at TEXT NOT NULL)"
    )
    conn.execute("INSERT INTO users (email, password_hash, created_at) VALUES ('a@b.co', 'x', 'y')")
    conn.commit()
    conn.close()

    backend_dir = Path(__file__).resolve().parents[1]
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))
    for name in ("main", "auth", "category_model"):
        sys.modules.pop(name, None)
    import main
    importlib.reload(main)
    main.init_db()
    main.init_db()

    with main.engine.begin() as conn:
        assert conn.execute(main.text("SELECT is_demo FROM users;")).scalar_one() == 0
