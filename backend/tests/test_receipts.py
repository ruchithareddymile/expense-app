import importlib
import io
import os
import sys
from pathlib import Path

from fastapi.testclient import TestClient


def setup_test_app(tmp_path: Path):
    test_db = tmp_path / "test_receipts.db"
    uploads_dir = tmp_path / "uploads"

    os.environ["EXPENSE_DB_PATH"] = str(test_db)

    backend_dir = Path(__file__).resolve().parents[1]
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))

    if "main" in sys.modules:
        del sys.modules["main"]

    import main
    importlib.reload(main)
    main.init_db()

    client = TestClient(main.app)
    return client, main, uploads_dir


def create_sample_transaction(client: TestClient):
    response = client.post(
        "/transactions",
        json={
            "amount": 25.0,
            "category": "Food",
            "type": "expense",
            "note": "receipt test transaction",
        },
    )
    assert response.status_code == 201
    data = response.json()
    return data["transaction"]["id"]


def test_upload_receipt_for_valid_transaction(tmp_path: Path):
    client, main, uploads_dir = setup_test_app(tmp_path)

    transaction_id = create_sample_transaction(client)

    file_content = b"fake receipt content"
    response = client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("receipt.pdf", io.BytesIO(file_content), "application/pdf")},
    )

    assert response.status_code == 201

    data = response.json()["transaction"]
    assert data["id"] == transaction_id
    assert data["receipt_file_name"] is not None
    assert data["receipt_file_path"] is not None
    assert data["receipt_uploaded_at"] is not None

    saved_path = Path(data["receipt_file_path"])
    assert saved_path.exists()
    assert saved_path.is_file()

def test_get_receipt_for_valid_transaction(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)

    transaction_id = create_sample_transaction(client)

    file_content = b"sample receipt body"
    upload_response = client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("receipt.pdf", io.BytesIO(file_content), "application/pdf")},
    )
    assert upload_response.status_code == 201

    response = client.get(f"/transactions/{transaction_id}/receipt")

    assert response.status_code == 200
    assert response.content == file_content

def test_upload_receipt_for_missing_transaction_returns_404(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)

    response = client.post(
        "/transactions/999/receipt",
        files={"file": ("receipt.pdf", io.BytesIO(b"test"), "application/pdf")},
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Transaction not found"


def test_get_receipt_without_uploaded_file_returns_404(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)

    transaction_id = create_sample_transaction(client)

    response = client.get(f"/transactions/{transaction_id}/receipt")

    assert response.status_code == 404
    assert response.json()["detail"] == "Receipt not found for this transaction"