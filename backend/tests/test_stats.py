import sys
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from stats import build_stats  # noqa: E402
from tests.test_user_data import add_expense, new_client, setup_test_app  # noqa: E402

TODAY = date(2026, 12, 25)


def make_rows():
    rows = []

    def add(day, kind, amount, category):
        rows.append({"amount": amount, "type": kind, "category": category,
                     "created_at": f"{day}T12:00:00+00:00"})

    add("2026-12-24", "expense", 6.75, "Food")
    add("2026-12-23", "expense", 62.40, "Groceries")
    add("2026-12-10", "expense", 40.00, "Food")
    add("2026-12-01", "income", 3000.00, "Salary")
    add("2026-11-20", "expense", 85.10, "Groceries")
    add("2026-11-01", "income", 2400.00, "Salary")
    add("2026-07-15", "expense", 20.00, "Food")
    add("2025-12-05", "expense", 100.00, "Rent")
    return rows


def test_this_month_totals():
    stats = build_stats(make_rows(), TODAY, "this_month")
    assert stats["expenses"] == 109.15
    assert stats["income"] == 3000.00
    assert stats["saved"] == 2890.85
    assert stats["transaction_count"] == 4


def test_categories_are_ranked_with_percentages():
    stats = build_stats(make_rows(), TODAY, "this_month")
    names = [c["category"] for c in stats["categories"]]
    assert names == ["Groceries", "Food"]
    assert stats["categories"][0] == {"category": "Groceries", "total": 62.40, "percent": 57.2}
    assert round(sum(c["percent"] for c in stats["categories"])) == 100


def test_last_month_and_this_year_and_all_time():
    assert build_stats(make_rows(), TODAY, "last_month")["expenses"] == 85.10
    assert build_stats(make_rows(), TODAY, "this_year")["expenses"] == 214.25
    everything = build_stats(make_rows(), TODAY, "all_time")
    assert everything["expenses"] == 314.25
    assert everything["start"] == "2025-12-05"


def test_the_last_three_months_stop_before_older_months():
    stats = build_stats(make_rows(), TODAY, "last_3_months")
    assert stats["expenses"] == 194.25


def test_the_trend_has_six_months_oldest_first():
    months = build_stats(make_rows(), TODAY, "this_month")["months"]
    assert [m["month"] for m in months] == [
        "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"
    ]
    assert months[0]["expenses"] == 20.00
    assert months[1]["expenses"] == 0.0
    assert months[4] == {"month": "2026-11", "label": "Nov", "income": 2400.00, "expenses": 85.10}
    assert months[5]["income"] == 3000.00


def test_no_transactions_gives_zeros_not_errors():
    stats = build_stats([], TODAY, "all_time")
    assert stats["expenses"] == 0 and stats["change_percent"] is None
    assert stats["categories"] == []
    assert len(stats["months"]) == 6


# ---------- the endpoint ----------


def test_stats_needs_a_login(tmp_path):
    main = setup_test_app(tmp_path)
    assert TestClient(main.app).get("/stats").status_code == 401


def test_stats_only_counts_the_users_own_transactions(tmp_path):
    main = setup_test_app(tmp_path)
    ruchitha = new_client(main, "ruchitha@example.com")
    friend = new_client(main, "friend@example.com")
    add_expense(ruchitha, 12.50, "Food", "Chipotle")
    add_expense(friend, 99.00, "Rent", "Landlord")

    mine = ruchitha.get("/stats?period=all_time").json()
    assert mine["expenses"] == 12.50
    assert [c["category"] for c in mine["categories"]] == ["Food"]


def test_stats_rejects_an_unknown_period(tmp_path):
    main = setup_test_app(tmp_path)
    client = new_client(main, "ruchitha@example.com")
    assert client.get("/stats?period=next_century").status_code == 400


def test_stats_works_for_the_demo_account(tmp_path):
    main = setup_test_app(tmp_path)
    client = TestClient(main.app)
    demo = client.post("/auth/demo").json()
    client.headers.update({"Authorization": f"Bearer {demo['token']}"})
    stats = client.get("/stats?period=all_time").json()
    assert stats["transaction_count"] == 22
    assert stats["expenses"] > 0 and len(stats["categories"]) > 3


def test_this_month_is_compared_with_the_same_days_last_month():
    rows = make_rows()
    # 1 to 25 November: only the 85.10 groceries count, so December is up from there
    stats = build_stats(rows, TODAY, "this_month")
    assert stats["previous_expenses"] == 85.10
    assert stats["change_percent"] == round((109.15 - 85.10) / 85.10 * 100, 1)
    assert stats["compared_with"] == "the same days last month"


def test_last_month_is_compared_with_the_month_before():
    rows = make_rows()
    rows.append({"amount": 170.20, "type": "expense", "category": "Food",
                 "created_at": "2026-10-10T12:00:00+00:00"})
    stats = build_stats(rows, TODAY, "last_month")
    assert stats["expenses"] == 85.10
    assert stats["previous_expenses"] == 170.20
    assert stats["change_percent"] == -50.0


def test_this_year_is_compared_with_the_same_days_last_year():
    stats = build_stats(make_rows(), TODAY, "this_year")
    assert stats["previous_expenses"] == 100.00
    assert stats["compared_with"] == "the same days last year"


def test_no_change_percent_without_earlier_spending():
    rows = [{"amount": 30.0, "type": "expense", "category": "Food",
             "created_at": "2026-12-20T12:00:00+00:00"}]
    stats = build_stats(rows, TODAY, "last_3_months")
    assert stats["previous_expenses"] == 0
    assert stats["change_percent"] is None


def test_all_time_has_nothing_to_compare_with():
    stats = build_stats(make_rows(), TODAY, "all_time")
    assert stats["previous_expenses"] is None
    assert stats["change_percent"] is None
    assert stats["compared_with"] is None
