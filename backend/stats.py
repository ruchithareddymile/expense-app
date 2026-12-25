"""Numbers for the Insights page. Everything is worked out here in Python."""

from datetime import date, timedelta
from typing import Any

from ask import add_months, resolve_period

# the periods the page can show: the key the frontend sends, a period for resolve_period, a label
PERIODS = {
    "this_month": ({"kind": "this_month"}, "This month"),
    "last_month": ({"kind": "last_month"}, "Last month"),
    "last_3_months": ({"kind": "last_months", "n": 3}, "Last 3 months"),
    "this_year": ({"kind": "this_year"}, "This year"),
    "all_time": ({"kind": "all_time"}, "All time"),
}

TREND_MONTHS = 6

# what each period is compared with: the same stretch of time one step earlier
COMPARED_WITH = {
    "this_month": "the same days last month",
    "last_month": "the month before",
    "last_3_months": "the 3 months before",
    "this_year": "the same days last year",
}


def earlier_window(period_key: str, start: date, end: date) -> tuple[date, date] | None:
    """The dates to compare with, or None when there is nothing fair to compare with."""
    if period_key == "this_month":
        return add_months(start, -1), add_months(end, -1)
    if period_key == "this_year":
        return add_months(start, -12), add_months(end, -12)
    if period_key in COMPARED_WITH:
        before_end = start - timedelta(days=1)
        return before_end - (end - start), before_end
    return None


def day_of(row: dict[str, Any]) -> str:
    return str(row["created_at"])[:10]


def sum_amounts(rows: list[dict[str, Any]], kind: str) -> float:
    return round(sum(r["amount"] for r in rows if r["type"] == kind), 2)


def build_stats(rows: list[dict[str, Any]], today: date, period_key: str) -> dict[str, Any]:
    period, label = PERIODS[period_key]
    start, end, _ = resolve_period(period, today)

    # "all time" starts on the first transaction
    if start is None:
        start = min((date.fromisoformat(day_of(r)) for r in rows), default=today)
    if end is None or end > today:
        end = today

    start_text, end_text = start.isoformat(), end.isoformat()
    in_period = [r for r in rows if start_text <= day_of(r) <= end_text]

    income = sum_amounts(in_period, "income")
    expenses = sum_amounts(in_period, "expense")

    # spending in the matching earlier stretch, to show "up or down since then"
    earlier = earlier_window(period_key, start, end)
    previous_expenses = None
    change_percent = None
    if earlier:
        before = [r for r in rows if earlier[0].isoformat() <= day_of(r) <= earlier[1].isoformat()]
        previous_expenses = sum_amounts(before, "expense")
        if previous_expenses > 0:
            change_percent = round((expenses - previous_expenses) / previous_expenses * 100, 1)

    by_category: dict[str, float] = {}
    for row in in_period:
        if row["type"] == "expense":
            by_category[row["category"]] = by_category.get(row["category"], 0) + row["amount"]
    categories = [
        {
            "category": name,
            "total": round(total, 2),
            "percent": round(total / expenses * 100, 1) if expenses else 0.0,
        }
        for name, total in sorted(by_category.items(), key=lambda item: -item[1])
    ]

    # income and expenses for each of the last few calendar months, oldest first
    months = []
    this_month = today.replace(day=1)
    for months_back in range(TREND_MONTHS - 1, -1, -1):
        first = add_months(this_month, -months_back)
        key = f"{first.year}-{first.month:02d}"
        in_month = [r for r in rows if day_of(r)[:7] == key]
        months.append({
            "month": key,
            "label": first.strftime("%b"),
            "income": sum_amounts(in_month, "income"),
            "expenses": sum_amounts(in_month, "expense"),
        })

    return {
        "period": period_key,
        "label": label,
        "start": start_text,
        "end": end_text,
        "income": income,
        "expenses": expenses,
        "saved": round(income - expenses, 2),
        "previous_expenses": previous_expenses,
        "change_percent": change_percent,
        "compared_with": COMPARED_WITH.get(period_key),
        "transaction_count": len(in_period),
        "categories": categories,
        "months": months,
    }
