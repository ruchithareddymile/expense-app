import importlib
import os
import sys
from pathlib import Path

from fastapi.testclient import TestClient


def log_in(client: TestClient, email: str = "tester@example.com") -> None:
    """Sign up a user and make every request from this client use their login."""
    response = client.post("/auth/register", json={"email": email, "password": "password123"})
    assert response.status_code == 201
    client.headers.update({"Authorization": f"Bearer {response.json()['token']}"})


def setup_test_app(tmp_path: Path):
    os.environ["EXPENSE_DB_PATH"] = str(tmp_path / "test_categories.db")

    backend_dir = Path(__file__).resolve().parents[1]
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))

    for name in ("main", "category_model"):
        if name in sys.modules:
            del sys.modules[name]

    import main
    importlib.reload(main)
    main.init_db()

    client = TestClient(main.app)
    log_in(client)
    return client, main


def add_transaction(client: TestClient, category: str, note: str):
    response = client.post(
        "/transactions",
        json={"amount": 10.0, "category": category, "type": "expense", "note": note},
    )
    assert response.status_code == 201


def test_known_stores_get_the_right_category(tmp_path: Path):
    client, main = setup_test_app(tmp_path)

    expected = {
        "Patel Brothers": "Groceries",
        "McDonald's": "Food",
        "Netflix": "Entertainment",
        "CVS Pharmacy": "Health",
        "Shell": "Transport",
        "Eversource": "Utilities",
    }
    for store, category in expected.items():
        response = client.get("/categories/suggest", params={"note": store})
        assert response.status_code == 200
        assert response.json()["category"] == category, store


def test_unknown_text_gets_no_suggestion(tmp_path: Path):
    client, main = setup_test_app(tmp_path)

    response = client.get("/categories/suggest", params={"note": "zxqv"})

    assert response.status_code == 200
    assert response.json() == {"category": None, "confidence": 0}


def test_it_learns_from_saved_transactions_including_custom_categories(tmp_path: Path):
    client, main = setup_test_app(tmp_path)

    before = client.get("/categories/suggest", params={"note": "Happy Paws Vet"}).json()
    assert before["category"] != "Pets"

    add_transaction(client, "Pets", "Happy Paws Vet")
    add_transaction(client, "Pets", "Happy Paws Vet")

    after = client.get("/categories/suggest", params={"note": "Happy Paws Vet"}).json()
    assert after["category"] == "Pets"


def test_the_users_own_habit_beats_the_built_in_list(tmp_path: Path):
    client, main = setup_test_app(tmp_path)

    # by default Target is Shopping, but this user buys their groceries there
    assert client.get("/categories/suggest", params={"note": "Target"}).json()["category"] == "Shopping"

    for _ in range(3):
        add_transaction(client, "Groceries", "Target")

    assert client.get("/categories/suggest", params={"note": "Target"}).json()["category"] == "Groceries"


def test_note_is_required_and_has_a_minimum_length(tmp_path: Path):
    client, main = setup_test_app(tmp_path)

    assert client.get("/categories/suggest").status_code == 422
    assert client.get("/categories/suggest", params={"note": "a"}).status_code == 422
