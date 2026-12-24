import importlib
import io
import os
import sys
from pathlib import Path

import pytest
from PIL import Image

from fastapi.testclient import TestClient


def log_in(client: TestClient, email: str = "tester@example.com") -> None:
    """Sign up a user and make every request from this client use their login."""
    response = client.post("/auth/register", json={"email": email, "password": "password123"})
    assert response.status_code == 201
    client.headers.update({"Authorization": f"Bearer {response.json()['token']}"})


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
    log_in(client)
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
    assert data["receipt_file_name"] == "receipt.pdf"
    assert data["receipt_uploaded_at"] is not None
    # the file bytes live in the database and are never sent in the transaction JSON
    assert "receipt_data" not in data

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


def test_upload_receipt_over_size_limit_returns_413(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)

    transaction_id = create_sample_transaction(client)

    too_big = b"x" * (main.MAX_RECEIPT_BYTES + 1)
    response = client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("big.pdf", io.BytesIO(too_big), "application/pdf")},
    )

    assert response.status_code == 413


def test_preview_receipt_returns_file_inline(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)

    transaction_id = create_sample_transaction(client)

    file_content = b"preview body"
    client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("receipt.pdf", io.BytesIO(file_content), "application/pdf")},
    )

    response = client.get(f"/transactions/{transaction_id}/receipt/preview")

    assert response.status_code == 200
    assert response.content == file_content
    assert response.headers["content-disposition"].startswith("inline")


def test_preview_shows_any_image_inline_but_not_svg(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)

    transaction_id = create_sample_transaction(client)

    client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("photo.heic", io.BytesIO(b"heic bytes"), "image/heic")},
    )
    response = client.get(f"/transactions/{transaction_id}/receipt/preview")
    assert response.headers["content-disposition"].startswith("inline")

    client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("pic.svg", io.BytesIO(b"<svg/>"), "image/svg+xml")},
    )
    response = client.get(f"/transactions/{transaction_id}/receipt/preview")
    assert response.headers["content-disposition"].startswith("attachment")


def make_test_image(image_format: str, size=(3000, 2000)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, "white").save(buffer, format=image_format)
    return buffer.getvalue()


def test_big_png_photo_is_shrunk_to_a_jpeg(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)
    transaction_id = create_sample_transaction(client)

    png = make_test_image("PNG")
    response = client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("receipt.png", io.BytesIO(png), "image/png")},
    )
    assert response.status_code == 201
    assert response.json()["transaction"]["receipt_file_name"] == "receipt.jpg"

    saved = client.get(f"/transactions/{transaction_id}/receipt/preview")
    assert saved.headers["content-type"] == "image/jpeg"
    assert saved.headers["content-disposition"].startswith("inline")
    image = Image.open(io.BytesIO(saved.content))
    assert image.format == "JPEG"
    assert max(image.size) == main.MAX_IMAGE_SIDE


def test_heic_photo_is_converted_to_a_jpeg(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)
    transaction_id = create_sample_transaction(client)

    try:
        heic = make_test_image("HEIF", size=(800, 600))
    except Exception:
        pytest.skip("this machine cannot write HEIC files")

    response = client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("IMG_1646.HEIC", io.BytesIO(heic), "image/heic")},
    )
    assert response.status_code == 201
    assert response.json()["transaction"]["receipt_file_name"] == "IMG_1646.jpg"

    saved = client.get(f"/transactions/{transaction_id}/receipt/preview")
    assert saved.headers["content-type"] == "image/jpeg"
    assert Image.open(io.BytesIO(saved.content)).format == "JPEG"


def test_photo_over_10_mb_returns_413(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)
    transaction_id = create_sample_transaction(client)

    too_big = b"x" * (main.MAX_PHOTO_BYTES + 1)
    response = client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("big.png", io.BytesIO(too_big), "image/png")},
    )
    assert response.status_code == 413


def test_delete_transaction_removes_it_and_its_receipt(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)
    transaction_id = create_sample_transaction(client)
    client.post(
        f"/transactions/{transaction_id}/receipt",
        files={"file": ("receipt.pdf", io.BytesIO(b"pdf body"), "application/pdf")},
    )

    response = client.delete(f"/transactions/{transaction_id}")

    assert response.status_code == 200
    assert response.json()["message"] == "Transaction deleted"
    assert client.get("/transactions").json()["count"] == 0
    assert client.get(f"/transactions/{transaction_id}/receipt").status_code == 404


def test_delete_missing_transaction_returns_404(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)

    response = client.delete("/transactions/999")

    assert response.status_code == 404
    assert response.json()["detail"] == "Transaction not found"


def test_convert_returns_a_jpeg_and_saves_nothing(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)
    create_sample_transaction(client)

    png = make_test_image("PNG", size=(3000, 2000))
    response = client.post(
        "/receipts/convert?max_side=800",
        files={"file": ("receipt.png", io.BytesIO(png), "image/png")},
    )

    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    image = Image.open(io.BytesIO(response.content))
    assert image.format == "JPEG"
    assert max(image.size) == 800
    # converting a photo does not attach anything to a transaction
    assert client.get("/transactions").json()["items"][0]["receipt_file_name"] is None


def test_convert_unreadable_file_returns_400(tmp_path: Path):
    client, main, _ = setup_test_app(tmp_path)

    response = client.post(
        "/receipts/convert",
        files={"file": ("notes.png", io.BytesIO(b"not a photo"), "image/png")},
    )

    assert response.status_code == 400
