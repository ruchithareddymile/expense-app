# Where'd It Go?

A simple income and expense tracker. You add what you earn and spend, and it shows where your money is going. You can also attach a receipt to a transaction, or scan a receipt photo and let the app fill in the details.

**Live app:** https://expense-app-phi-red.vercel.app

The backend runs on a free server that goes to sleep when nobody uses it. The first request after a break can take about a minute to wake it up.

![Home screen](docs/screenshots/home.png)

## What it does

- Add income or expense transactions with a category, date and note
- See total income, total expenses and the available balance
- Filter everything by time range (all time, this month, last 3 months, last 6 months, this year)
- Set a monthly budget and budgets for each category, with an over budget alert
- See spending by category in charts
- Delete a transaction
- Attach a receipt (photo or PDF) and view it later
- Scan a receipt photo to fill in the amount, date and store name
- Get a category suggestion from the store name

![Add transaction with a scanned receipt](docs/screenshots/scan-receipt.png)

## How the receipt scanner works

1. Pick a receipt photo in the Add form and press the scan button.
2. The text is read in the browser with Tesseract.js, so the photo is not sent anywhere just to be scanned.
3. A small parser looks through the text for the total, the date and the store name.
4. The form is filled in and you check it before saving.

iPhone photos (HEIC) that the browser cannot open are converted to JPEG by the backend first. Uploaded photos are also shrunk to JPEG so they stay small.

It works best on a clear, flat photo of the receipt. If it cannot find something, it leaves that field empty.

## How the category suggestion works

This is a small machine learning model, not an outside service.

- The model is scikit-learn TF-IDF with Naive Bayes
- It starts with a built-in list of common stores (Walmart, Netflix, Shell and so on)
- It also learns from your own saved transactions, so it follows your habits
- It only suggests a category when it is at least 50% sure

![Category suggestion](docs/screenshots/suggestion.png)

## Architecture

```mermaid
flowchart LR
    A[Browser: React app on Vercel] -->|REST calls| B[FastAPI on Render]
    B -->|SQLAlchemy| C[(PostgreSQL on Neon)]
    A -->|reads the text in the photo| D[Tesseract.js in the browser]
    B --> E[scikit-learn category model]
```

Receipt files are stored in the database. The free server has no permanent disk, so files saved there would disappear.

## Tech stack

Frontend:
- React 19 with Vite
- Recharts for the charts
- Tesseract.js for reading receipts
- Vitest for tests
- Hosted on Vercel

Backend:
- FastAPI (Python)
- SQLAlchemy
- scikit-learn
- Pillow and pillow-heif for receipt photos
- pytest for tests
- Hosted on Render

Database:
- PostgreSQL on Neon
- SQLite when running locally without a database URL

Everything runs on free plans.

## API

- `GET /summary`: totals and balance
- `GET /transactions`: list of transactions
- `POST /transactions`: add a transaction
- `DELETE /transactions/{id}`: delete a transaction
- `GET /budget`, `POST /budget`, `GET /budget/status`: monthly budget
- `GET /category-budgets`, `POST /category-budgets`, `DELETE /category-budgets/{name}`: category budgets
- `POST /transactions/{id}/receipt`: attach a receipt
- `GET /transactions/{id}/receipt`: download a receipt
- `GET /transactions/{id}/receipt/preview`: view a receipt in the browser
- `POST /receipts/convert`: turn a photo into a JPEG (used by the scanner)
- `GET /categories/suggest?note=...`: suggest a category

## Run it on your computer

### Backend

```
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python -m uvicorn main:app --reload
```

It runs at http://127.0.0.1:8000. Without a `DATABASE_URL` it saves to a local SQLite file. To use PostgreSQL, put `DATABASE_URL=...` in a `backend/.env` file (this file is not committed).

### Frontend

```
cd frontend
npm install
npm run dev
```

It runs at http://localhost:5173.

## Tests

Backend (from the `backend` folder):

```
python -m pytest -q
```

Frontend (from the `frontend` folder):

```
npm test
```

Both run automatically on GitHub for every push to main and every pull request.

## Project history

This started as a Master's project built over three review cycles:

- Cycle 1: adding transactions, summary totals and history
- Cycle 2: categories, a monthly budget and backend tests
- Cycle 3: time filters, category budgets, the over budget alert and the spending charts

After that I moved the database to PostgreSQL, added receipts, the receipt scanner, delete and the category suggestions.

## What I want to add next

- Login so each person has their own data
- A demo mode
- CSV import
- Short plain-language spending insights
