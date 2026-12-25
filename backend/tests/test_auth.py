import importlib
import os
import sys
from pathlib import Path

from fastapi.testclient import TestClient


def setup_test_app(tmp_path: Path):
    os.environ["EXPENSE_DB_PATH"] = str(tmp_path / "test_auth.db")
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

    return TestClient(main.app), main


def register(client: TestClient, email="ruchitha@example.com", password="password123"):
    return client.post("/auth/register", json={"email": email, "password": password})


def test_register_gives_a_token_that_works(tmp_path: Path):
    client, _ = setup_test_app(tmp_path)

    response = register(client)
    assert response.status_code == 201
    token = response.json()["token"]

    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json() == {"email": "ruchitha@example.com", "demo": False}


def test_password_is_not_saved_as_plain_text(tmp_path: Path):
    client, main = setup_test_app(tmp_path)
    register(client, password="password123")

    with main.engine.begin() as conn:
        saved = conn.execute(main.text("SELECT password_hash FROM users;")).scalar_one()

    assert saved != "password123"
    assert saved.startswith("$2")  # bcrypt hashes start like this


def test_same_email_cannot_register_twice(tmp_path: Path):
    client, _ = setup_test_app(tmp_path)
    assert register(client).status_code == 201

    # capital letters and spaces around the email count as the same email
    again = register(client, email="  Ruchitha@Example.com ")
    assert again.status_code == 409


def test_login_with_right_and_wrong_password(tmp_path: Path):
    client, _ = setup_test_app(tmp_path)
    register(client)

    good = client.post(
        "/auth/login", json={"email": "RUCHITHA@example.com", "password": "password123"}
    )
    assert good.status_code == 200
    assert good.json()["token"]

    wrong_password = client.post(
        "/auth/login", json={"email": "ruchitha@example.com", "password": "wrong-password"}
    )
    unknown_email = client.post(
        "/auth/login", json={"email": "nobody@example.com", "password": "password123"}
    )
    assert wrong_password.status_code == 401
    assert unknown_email.status_code == 401
    # the message is the same, so it does not reveal which emails exist
    assert wrong_password.json() == unknown_email.json()


def test_bad_emails_and_short_passwords_are_refused(tmp_path: Path):
    client, _ = setup_test_app(tmp_path)

    assert register(client, email="not-an-email").status_code == 422
    assert register(client, password="short").status_code == 422
    assert register(client, password="x" * 73).status_code == 422


def test_me_needs_a_valid_token(tmp_path: Path):
    client, main = setup_test_app(tmp_path)

    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer junk"}).status_code == 401

    # a token made with a different secret is refused
    import jwt

    forged = jwt.encode({"sub": "1"}, "some-other-secret", algorithm="HS256")
    response = client.get("/auth/me", headers={"Authorization": f"Bearer {forged}"})
    assert response.status_code == 401


def test_token_for_a_deleted_user_is_refused(tmp_path: Path):
    client, main = setup_test_app(tmp_path)
    token = register(client).json()["token"]

    with main.engine.begin() as conn:
        conn.execute(main.text("DELETE FROM users;"))

    response = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
