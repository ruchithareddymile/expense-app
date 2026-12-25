import os
import sys
from datetime import date, datetime, timezone
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from ask import add_months, answer_question, check_plan  # noqa: E402
from tests.test_user_data import add_expense, new_client, setup_test_app  # noqa: E402

TODAY = date(2026, 12, 25)


def make_rows():
    rows = []

    def add(day, kind, amount, category, note):
        rows.append({
            "id": len(rows) + 1,
            "amount": amount,
            "type": kind,
            "category": category,
            "note": note,
            "created_at": f"{day}T12:00:00+00:00",
        })

    add("2026-12-24", "expense", 6.75, "Food", "Starbucks")
    add("2026-12-23", "expense", 62.40, "Groceries", "Trader Joe's")
    add("2026-12-22", "expense", 15.49, "Entertainment", "Netflix")
    add("2026-12-10", "expense", 40.00, "Food", "Chipotle")
    add("2026-11-20", "expense", 85.10, "Groceries", "Trader Joe's")
    add("2026-11-02", "expense", 30.00, "Food", "Starbucks")
    add("2026-12-01", "income", 3000.00, "Salary", "Paycheck")
    add("2026-11-01", "income", 2400.00, "Salary", "Paycheck")
    add("2025-12-05", "expense", 100.00, "Groceries", "Costco")
    return rows


def ask(question, groq=None, today=TODAY):
    return answer_question(question, make_rows(), today, groq=groq)


# ---------- the questions ----------


def test_total_for_a_category_this_month():
    result = ask("How much did I spend on food this month?")
    assert result["total"] == 46.75
    assert result["count"] == 2
    assert result["source"] == "rules"
    assert "$46.75" in result["answer"]


def test_last_month_and_a_named_month():
    assert ask("how much on groceries last month")["total"] == 85.10
    assert ask("how much did I spend on food in november")["total"] == 30.00
    assert ask("how much did I spend in 2025")["total"] == 100.00


def test_a_month_that_has_not_happened_yet_means_last_year():
    result = ask("how much did I spend on groceries in december", today=date(2026, 3, 10))
    assert result["total"] == 100.00


def test_last_n_days_and_yesterday():
    assert ask("food and groceries last 30 days")["total"] == 109.15
    assert ask("how much did I spend yesterday")["total"] == 6.75


def test_count_average_and_biggest():
    assert ask("how many transactions this month")["count"] == 5
    assert ask("average food expense")["total"] == 25.58
    biggest = ask("what was my biggest expense this year")
    assert biggest["total"] == 85.10
    assert "Trader Joe's" in biggest["answer"]


def test_top_category():
    result = ask("what did I spend the most on this year")
    assert result["breakdown"][0]["category"] == "Groceries"
    assert result["breakdown"][0]["total"] == 147.50


def test_biggest_and_average_do_not_show_a_category_split():
    assert ask("what was my biggest expense this year")["breakdown"] == []
    assert ask("average expense this year")["breakdown"] == []
    assert len(ask("how much did I spend this year")["breakdown"]) > 1


def test_income_and_money_left():
    assert ask("how much did I earn in november")["total"] == 2400.00
    left = ask("how much money do I have left this month")
    assert left["total"] == 2875.36


def test_a_store_name_in_the_notes_is_found():
    result = ask("how much did I spend at starbucks")
    assert result["total"] == 36.75
    assert result["count"] == 2


def test_list_shows_the_matching_transactions():
    result = ask("list my transactions this week")
    assert result["count"] == 3
    assert [t["note"] for t in result["transactions"]] == ["Starbucks", "Trader Joe's", "Netflix"]


def test_something_not_in_the_data_says_so_instead_of_guessing():
    result = ask("how much did I spend on travel")
    assert result["count"] == 0
    assert result["total"] == 0
    assert "could not find" in result["answer"]


def test_questions_it_cannot_answer_are_declined():
    for question in ["what's the weather", "hello", "will I run out of money next month"]:
        result = ask(question)
        assert result["understood"] is False
        assert result["total"] is None


def test_add_months_does_not_overflow_short_months():
    assert add_months(date(2026, 3, 31), -1) == date(2026, 2, 28)
    assert add_months(date(2026, 1, 15), -2) == date(2025, 11, 15)


# ---------- the AI part ----------


def test_a_good_plan_from_the_ai_is_used():
    def fake_groq(question, categories, today):
        return {
            "intent": "total",
            "type": "expense",
            "categories": ["food"],
            "merchant": None,
            "period": {"kind": "last_month"},
        }

    result = ask("what did lunch and coffee cost me back in the autumn", groq=fake_groq)
    assert result["source"] == "ai"
    assert result["total"] == 30.00


def test_the_ai_only_gets_the_question_the_categories_and_today():
    seen = {}

    def fake_groq(question, categories, today):
        seen["args"] = (question, categories, today)
        return None

    ask("how much on food", groq=fake_groq)
    question, categories, today = seen["args"]
    assert question == "how much on food"
    assert categories == ["Entertainment", "Food", "Groceries", "Salary"]
    assert today == TODAY


def test_a_bad_plan_from_the_ai_falls_back_to_the_rules():
    bad_plans = [
        None,
        "not a plan",
        {"intent": "delete everything"},
        {"intent": "total", "categories": ["Vacation"], "period": {"kind": "all_time"}},
        {"intent": "total", "period": {"kind": "next_century"}},
        {"intent": "total", "type": "gift", "period": {"kind": "all_time"}},
    ]
    for bad in bad_plans:
        result = ask("how much did I spend on food this month", groq=lambda q, c, t, bad=bad: bad)
        assert result["source"] == "rules"
        assert result["total"] == 46.75


def test_an_ai_plan_that_lists_every_category_means_no_category():
    every = ["Entertainment", "Food", "Groceries", "Salary"]

    def fake_groq(question, categories, today):
        return {"intent": "biggest", "type": "expense", "categories": every,
                "period": {"kind": "this_year"}}

    result = ask("what was my biggest expense this year", groq=fake_groq)
    assert result["source"] == "ai"
    assert result["total"] == 85.10
    assert " and Food and " not in result["answer"]


def test_only_the_categories_the_question_names_are_kept():
    def fake_groq(question, categories, today):
        return {"intent": "total", "type": "expense", "categories": ["Food", "Groceries"],
                "period": {"kind": "all_time"}}

    result = ask("how much did I spend on food", groq=fake_groq)
    assert result["total"] == 76.75
    assert "Groceries" not in result["answer"]


def test_a_category_the_ai_guessed_is_pointed_out():
    def fake_groq(question, categories, today):
        return {"intent": "total", "type": "expense", "categories": ["Entertainment"],
                "period": {"kind": "all_time"}}

    result = ask("how much on movies and shows", groq=fake_groq)
    assert result["total"] == 15.49
    assert "I took your question to mean Entertainment" in result["answer"]


def test_check_plan_cleans_up_the_category_spelling():
    plan = check_plan(
        {"intent": "total", "categories": ["GROCERIES"], "period": {"kind": "all_time"}},
        ["Groceries", "Food"],
        "how much on groceries",
    )
    assert plan["categories"] == ["Groceries"]
    assert plan["guessed_categories"] == []


def test_the_ai_can_say_a_question_is_not_supported():
    result = ask("anything", groq=lambda q, c, t: {"intent": "unsupported"})
    assert result["understood"] is False


# ---------- the endpoint ----------


def test_ask_needs_a_login(tmp_path):
    main = setup_test_app(tmp_path)
    response = TestClient(main.app).post("/ask", json={"question": "how much did I spend"})
    assert response.status_code == 401


def test_ask_only_looks_at_the_users_own_transactions(tmp_path):
    main = setup_test_app(tmp_path)
    ruchitha = new_client(main, "ruchitha@example.com")
    friend = new_client(main, "friend@example.com")
    add_expense(ruchitha, 12.50, "Food", "Chipotle")
    add_expense(friend, 99.00, "Food", "Steakhouse")

    mine = ruchitha.post("/ask", json={"question": "how much did I spend on food today"}).json()
    theirs = friend.post("/ask", json={"question": "how much did I spend on food today"}).json()
    assert mine["total"] == 12.50
    assert theirs["total"] == 99.00


def test_ask_rejects_an_empty_or_very_long_question(tmp_path):
    main = setup_test_app(tmp_path)
    client = new_client(main, "ruchitha@example.com")
    assert client.post("/ask", json={"question": ""}).status_code == 422
    assert client.post("/ask", json={"question": "x" * 201}).status_code == 422


def test_ask_works_without_a_groq_key(tmp_path, monkeypatch):
    main = setup_test_app(tmp_path)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)

    def should_not_be_called(*args, **kwargs):
        raise AssertionError("Groq was called without a key")

    monkeypatch.setattr(main, "ask_groq", should_not_be_called)
    client = new_client(main, "ruchitha@example.com")
    add_expense(client, 20, "Food", "Chipotle")
    result = client.post("/ask", json={"question": "how much did I spend on food"}).json()
    assert result["total"] == 20
    assert result["source"] == "rules"


def test_ask_uses_groq_when_a_key_is_set_and_survives_it_failing(tmp_path, monkeypatch):
    main = setup_test_app(tmp_path)
    monkeypatch.setenv("GROQ_API_KEY", "fake-key-for-the-test")
    calls = []

    def fake_groq(question, categories, today, api_key, model):
        calls.append((api_key, model))
        return None  # Groq is down

    monkeypatch.setattr(main, "ask_groq", fake_groq)
    client = new_client(main, "ruchitha@example.com")
    add_expense(client, 20, "Food", "Chipotle")

    result = client.post("/ask", json={"question": "how much did I spend on food"}).json()
    assert len(calls) == 1
    assert result["total"] == 20
    assert result["source"] == "rules"


def test_ask_stops_calling_groq_after_the_daily_limit(tmp_path, monkeypatch):
    main = setup_test_app(tmp_path)
    monkeypatch.setenv("GROQ_API_KEY", "fake-key-for-the-test")
    monkeypatch.setenv("GROQ_DAILY_LIMIT", "2")
    calls = []

    def fake_groq(question, categories, today, api_key, model):
        calls.append(1)
        return None

    monkeypatch.setattr(main, "ask_groq", fake_groq)
    client = new_client(main, "ruchitha@example.com")
    add_expense(client, 20, "Food", "Chipotle")

    for _ in range(4):
        response = client.post("/ask", json={"question": "how much did I spend on food"})
        assert response.status_code == 200
        assert response.json()["total"] == 20
    assert len(calls) == 2


def test_demo_visitors_can_ask_too(tmp_path):
    main = setup_test_app(tmp_path)
    client = TestClient(main.app)
    demo = client.post("/auth/demo").json()
    client.headers.update({"Authorization": f"Bearer {demo['token']}"})
    result = client.post("/ask", json={"question": "how many transactions do I have"}).json()
    assert result["count"] == 22


# ---------- the Groq call itself (with a pretend Groq) ----------


class FakeResponse:
    def __init__(self, content=None, fail=False):
        self.content = content
        self.fail = fail

    def raise_for_status(self):
        if self.fail:
            raise RuntimeError("429 Too Many Requests")

    def json(self):
        return {"choices": [{"message": {"content": self.content}}]}


def test_ask_groq_reads_the_json_even_with_extra_words_around_it(monkeypatch):
    import ask

    sent = {}

    def fake_post(url, headers, json, timeout):
        sent["url"] = url
        sent["headers"] = headers
        sent["body"] = json
        return FakeResponse('Sure! {"intent": "total", "period": {"kind": "this_month"}} Done.')

    monkeypatch.setattr(ask.httpx, "post", fake_post)
    plan = ask.ask_groq("how much this month", ["Food"], TODAY, "fake-key", "openai/gpt-oss-20b")

    assert plan["intent"] == "total"
    assert sent["headers"]["Authorization"] == "Bearer fake-key"
    # the AI is told the categories and today's date, and nothing about amounts
    system_prompt = sent["body"]["messages"][0]["content"]
    assert "2026-12-25" in system_prompt and '"Food"' in system_prompt
    assert sent["body"]["messages"][1]["content"] == "how much this month"


def test_ask_groq_gives_none_when_groq_fails_or_answers_nonsense(monkeypatch):
    import ask

    monkeypatch.setattr(ask.httpx, "post", lambda *a, **k: FakeResponse(fail=True))
    assert ask.ask_groq("q", [], TODAY, "fake-key", "m") is None

    monkeypatch.setattr(ask.httpx, "post", lambda *a, **k: FakeResponse("I cannot help with that"))
    assert ask.ask_groq("q", [], TODAY, "fake-key", "m") is None

    def timeout(*a, **k):
        raise TimeoutError("too slow")

    monkeypatch.setattr(ask.httpx, "post", timeout)
    assert ask.ask_groq("q", [], TODAY, "fake-key", "m") is None
