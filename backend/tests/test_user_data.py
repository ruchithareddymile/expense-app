import importlib
import io
import os
import sys
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image


def setup_test_app(tmp_path: Path):
    os.environ["EXPENSE_DB_PATH"] = str(tmp_path / "test_user_data.db")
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


def new_client(main, email: str) -> TestClient:
    """A separate browser: its own client, logged in as its own user."""
    client = TestClient(main.app)
    response = client.post("/auth/register", json={"email": email, "password": "password123"})
    assert response.status_code == 201
    client.headers.update({"Authorization": f"Bearer {response.json()['token']}"})
    return client


def add_expense(client: TestClient, amount: float, category: str = "Food", note: str = "lunch"):
    response = client.post(
        "/transactions",
        json={"amount": amount, "category": category, "type": "expense", "note": note},
    )
    assert response.status_code == 201
    return response.json()["transaction"]


def tiny_png() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (10, 10), "white").save(out, format="PNG")
    return out.getvalue()


def test_every_data_endpoint_needs_a_login(tmp_path: Path):
    main = setup_test_app(tmp_path)
    anonymous = TestClient(main.app)

    checks = [
        ("get", "/summary"),
        ("get", "/transactions"),
        ("post", "/transactions"),
        ("delete", "/transactions/1"),
        ("get", "/budget"),
        ("post", "/budget"),
        ("get", "/budget/status"),
        ("get", "/category-budgets"),
        ("post", "/category-budgets"),
        ("delete", "/category-budgets/Food"),
        ("get", "/categories/suggest?note=walmart"),
        ("post", "/receipts/convert"),
        ("post", "/transactions/1/receipt"),
        ("get", "/transactions/1/receipt"),
        ("get", "/transactions/1/receipt/preview"),
    ]
    for method, url in checks:
        response = getattr(anonymous, method)(url)
        assert response.status_code == 401, f"{method} {url} gave {response.status_code}"


def test_each_user_only_sees_their_own_transactions_and_totals(tmp_path: Path):
    main = setup_test_app(tmp_path)
    ruchitha = new_client(main, "ruchitha@example.com")
    friend = new_client(main, "friend@example.com")

    add_expense(ruchitha, 40.0)
    add_expense(friend, 5.0)

    mine = ruchitha.get("/transactions").json()
    theirs = friend.get("/transactions").json()
    assert mine["count"] == 1 and mine["items"][0]["amount"] == 40.0
    assert theirs["count"] == 1 and theirs["items"][0]["amount"] == 5.0

    assert ruchitha.get("/summary").json()["expense_total"] == 40.0
    assert friend.get("/summary").json()["expense_total"] == 5.0


def test_a_user_cannot_delete_or_open_someone_elses_transaction(tmp_path: Path):
    main = setup_test_app(tmp_path)
    ruchitha = new_client(main, "ruchitha@example.com")
    friend = new_client(main, "friend@example.com")

    txn = add_expense(ruchitha, 40.0)
    upload = ruchitha.post(
        f"/transactions/{txn['id']}/receipt",
        files={"file": ("receipt.png", tiny_png(), "image/png")},
    )
    assert upload.status_code == 201

    # the friend gets "not found", the same answer as for an id that does not exist
    assert friend.delete(f"/transactions/{txn['id']}").status_code == 404
    assert friend.get(f"/transactions/{txn['id']}/receipt").status_code == 404
    assert friend.get(f"/transactions/{txn['id']}/receipt/preview").status_code == 404
    other_upload = friend.post(
        f"/transactions/{txn['id']}/receipt",
        files={"file": ("receipt.png", tiny_png(), "image/png")},
    )
    assert other_upload.status_code == 404

    # and the owner still has everything
    assert ruchitha.get("/transactions").json()["count"] == 1
    assert ruchitha.get(f"/transactions/{txn['id']}/receipt").status_code == 200


def test_budgets_are_separate_for_each_user(tmp_path: Path):
    main = setup_test_app(tmp_path)
    ruchitha = new_client(main, "ruchitha@example.com")
    friend = new_client(main, "friend@example.com")

    assert ruchitha.post("/budget", json={"monthly_limit": 500}).status_code == 201
    assert ruchitha.post(
        "/category-budgets", json={"category": "Food", "monthly_limit": 100}
    ).status_code == 201

    assert friend.get("/budget").json() == {"monthly_limit": None}
    friend_items = friend.get("/category-budgets").json()["items"]
    assert all(item["monthly_limit"] is None for item in friend_items)

    # the friend can set their own without changing mine
    assert friend.post("/budget", json={"monthly_limit": 50}).status_code == 201
    assert ruchitha.get("/budget").json() == {"monthly_limit": 500.0}

    # deleting a category budget only touches your own
    assert friend.delete("/category-budgets/Food").status_code == 404
    assert ruchitha.delete("/category-budgets/Food").status_code == 200


def test_category_suggestions_only_learn_from_your_own_history(tmp_path: Path):
    main = setup_test_app(tmp_path)
    ruchitha = new_client(main, "ruchitha@example.com")
    friend = new_client(main, "friend@example.com")

    for _ in range(3):
        add_expense(ruchitha, 10.0, category="Groceries", note="Target")

    mine = ruchitha.get("/categories/suggest?note=Target").json()
    theirs = friend.get("/categories/suggest?note=Target").json()
    assert mine["category"] == "Groceries"
    assert theirs["category"] == "Shopping"  # the built-in list, no habits from someone else


def test_first_account_gets_the_data_saved_before_logins(tmp_path: Path):
    main = setup_test_app(tmp_path)

    # rows like the ones already in the real database: no owner, shared budgets
    with main.engine.begin() as conn:
        conn.execute(
            main.text(
                "INSERT INTO transactions (amount, category, type, note, created_at) "
                "VALUES (12.5, 'Food', 'expense', 'old lunch', '2026-12-01T12:00:00+00:00');"
            )
        )
        conn.execute(
            main.text("INSERT INTO budget (id, monthly_limit, updated_at) VALUES (1, 700, 'x');")
        )
        conn.execute(
            main.text(
                "INSERT INTO category_budgets (category, monthly_limit, updated_at) "
                "VALUES ('Food', 150, 'x');"
            )
        )

    first = new_client(main, "ruchitha@example.com")
    second = new_client(main, "friend@example.com")

    assert first.get("/transactions").json()["count"] == 1
    assert first.get("/budget").json() == {"monthly_limit": 700.0}
    food = [i for i in first.get("/category-budgets").json()["items"] if i["category"] == "Food"][0]
    assert food["monthly_limit"] == 150.0

    # the second account starts empty
    assert second.get("/transactions").json()["count"] == 0
    assert second.get("/budget").json() == {"monthly_limit": None}


def test_old_database_without_user_id_is_upgraded(tmp_path: Path):
    """The real Neon table has no user_id column yet, so init_db must add it."""
    os.environ["EXPENSE_DB_PATH"] = str(tmp_path / "old.db")
    import sqlite3

    conn = sqlite3.connect(os.environ["EXPENSE_DB_PATH"])
    conn.execute(
        "CREATE TABLE transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, amount FLOAT NOT NULL, "
        "category TEXT NOT NULL, type TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL, "
        "receipt_file_name TEXT, receipt_uploaded_at TEXT)"
    )
    conn.execute(
        "INSERT INTO transactions (amount, category, type, note, created_at) "
        "VALUES (9.0, 'Food', 'expense', 'old', '2026-12-01T12:00:00+00:00')"
    )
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
    main.init_db()  # running it twice must be safe

    ruchitha = new_client(main, "ruchitha@example.com")
    items = ruchitha.get("/transactions").json()["items"]
    assert [i["note"] for i in items] == ["old"]
