"""Ask your money: answer plain-English questions about the user's own transactions.

The steps:
1. Understand the question and turn it into a small "plan" (what to look for).
   Groq does this when it is set up, and simple rules do it when it is not.
2. Pick the matching transactions from the user's own data.
3. Work out every number in Python.
4. Write the answer from those numbers.

The AI only ever reads the question text, the user's category names and today's
date. It never sees an amount and it never does any maths, so the totals shown
are always the real ones.
"""

import json
import re
from datetime import date, timedelta
from typing import Any, Callable, Optional

import httpx

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"

INTENTS = ["total", "count", "average", "biggest", "list", "top_category", "net"]
PERIOD_KINDS = [
    "all_time", "today", "yesterday", "this_week", "last_week", "this_month",
    "last_month", "this_year", "last_year", "last_days", "last_weeks",
    "last_months", "month", "year",
]

MONTH_NAMES = [
    "january", "february", "march", "april", "may", "june", "july",
    "august", "september", "october", "november", "december",
]
MONTH_SHORT = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "jun": 6, "jul": 7,
    "aug": 8, "sep": 9, "sept": 9, "oct": 10, "nov": 11, "dec": 12,
}

MAX_LISTED = 20

HELP_TEXT = (
    "I can only answer questions about your own transactions, for example "
    "\"How much did I spend on food last month?\" or "
    "\"What was my biggest expense this year?\""
)


# ---------- dates ----------


def add_months(day: date, months: int) -> date:
    """Move a date by whole months, keeping the day inside the new month."""
    index = day.year * 12 + (day.month - 1) + months
    year, month = divmod(index, 12)
    month += 1
    next_month_index = index + 1
    next_year, next_month = divmod(next_month_index, 12)
    last_day = (date(next_year, next_month + 1, 1) - timedelta(days=1)).day
    return date(year, month, min(day.day, last_day))


def month_range(year: int, month: int) -> tuple[date, date]:
    start = date(year, month, 1)
    end = date(year + (month == 12), (month % 12) + 1, 1) - timedelta(days=1)
    return start, end


def resolve_period(period: dict[str, Any], today: date) -> tuple[Optional[date], Optional[date], str]:
    """Turn a period like {"kind": "last_month"} into a start day, an end day and a label."""
    kind = period.get("kind", "all_time")
    n = int(period.get("n") or 1)

    if kind == "today":
        return today, today, "today"
    if kind == "yesterday":
        day = today - timedelta(days=1)
        return day, day, "yesterday"
    if kind == "this_week":
        start = today - timedelta(days=today.weekday())
        return start, today, "this week"
    if kind == "last_week":
        start = today - timedelta(days=today.weekday() + 7)
        return start, start + timedelta(days=6), "last week"
    if kind == "this_month":
        start, _ = month_range(today.year, today.month)
        return start, today, "this month"
    if kind == "last_month":
        first = add_months(today.replace(day=1), -1)
        start, end = month_range(first.year, first.month)
        return start, end, "last month"
    if kind == "this_year":
        return date(today.year, 1, 1), today, "this year"
    if kind == "last_year":
        return date(today.year - 1, 1, 1), date(today.year - 1, 12, 31), "last year"
    if kind == "last_days":
        n = max(1, min(n, 3650))
        return today - timedelta(days=n - 1), today, f"the last {n} days"
    if kind == "last_weeks":
        n = max(1, min(n, 520))
        return today - timedelta(days=n * 7 - 1), today, f"the last {n} weeks"
    if kind == "last_months":
        n = max(1, min(n, 120))
        start = add_months(today, -n) + timedelta(days=1)
        return start, today, f"the last {n} months"
    if kind == "month":
        month = int(period.get("month") or today.month)
        year = period.get("year")
        if year is None:
            # a month that has not happened yet this year must mean last year
            year = today.year if month <= today.month else today.year - 1
        year = int(year)
        start, end = month_range(year, month)
        return start, end, f"{MONTH_NAMES[month - 1].capitalize()} {year}"
    if kind == "year":
        year = int(period.get("year") or today.year)
        return date(year, 1, 1), date(year, 12, 31), str(year)

    return None, None, "all time"


# ---------- step 1a: understand the question with simple rules ----------


def word_forms(name: str) -> list[str]:
    """A category name and the simple singular form of it, so 'grocery' finds 'Groceries'."""
    name = name.lower().strip()
    forms = [name]
    if name.endswith("ies") and len(name) > 4:
        forms.append(name[:-3] + "y")
    elif name.endswith("s") and len(name) > 3:
        forms.append(name[:-1])
    return forms


def find_categories(question: str, categories: list[str]) -> list[str]:
    found = []
    for name in categories:
        for form in word_forms(name):
            if re.search(r"\b" + re.escape(form) + r"\b", question):
                found.append(name)
                break
    return found


def find_merchant(question: str, notes: list[str]) -> Optional[str]:
    """A note (usually the store name) that appears in the question. The longest one wins."""
    best = None
    for note in notes:
        words = note.lower().strip()
        if len(words) < 3:
            continue
        if re.search(r"\b" + re.escape(words) + r"\b", question):
            if best is None or len(words) > len(best):
                best = words
    return best


def find_period(question: str, today: date) -> dict[str, Any]:
    q = question

    if re.search(r"\byesterday\b", q):
        return {"kind": "yesterday"}
    if re.search(r"\btoday\b", q):
        return {"kind": "today"}
    if re.search(r"\blast week\b|\bprevious week\b|\bpast week\b", q):
        return {"kind": "last_week"}
    if re.search(r"\bthis week\b", q):
        return {"kind": "this_week"}
    if re.search(r"\blast month\b|\bprevious month\b|\bpast month\b", q):
        return {"kind": "last_month"}
    if re.search(r"\bthis month\b", q):
        return {"kind": "this_month"}
    if re.search(r"\blast year\b|\bprevious year\b", q):
        return {"kind": "last_year"}
    if re.search(r"\bthis year\b|\bso far this year\b", q):
        return {"kind": "this_year"}

    match = re.search(r"\b(?:last|past)\s+(\d{1,4})\s+(day|week|month)s?\b", q)
    if match:
        return {"kind": f"last_{match.group(2)}s", "n": int(match.group(1))}

    # a month name, with or without a year
    for index, name in enumerate(MONTH_NAMES, start=1):
        pattern = r"\b" + name + r"\b(?:\s+(\d{4}))?"
        match = re.search(pattern, q)
        if match:
            # "may" is also an ordinary word, so only trust it after "in", "during" and so on
            if name == "may" and not re.search(r"\b(?:in|during|for|of|since)\s+may\b", q):
                continue
            year = int(match.group(1)) if match.group(1) else None
            return {"kind": "month", "month": index, "year": year}
    for short, index in MONTH_SHORT.items():
        match = re.search(r"\b(?:in|during|for|of)\s+" + short + r"\b\.?(?:\s+(\d{4}))?", q)
        if match:
            year = int(match.group(1)) if match.group(1) else None
            return {"kind": "month", "month": index, "year": year}

    match = re.search(r"\b(?:in|during|for|of)\s+(20\d{2})\b", q)
    if match:
        return {"kind": "year", "year": int(match.group(1))}

    return {"kind": "all_time"}


# Words that follow "on", "for", "at" or "in" but are not a thing you can spend on.
NOT_A_TOPIC = {
    "total", "all", "everything", "anything", "stuff", "things", "general", "it", "that",
    "this", "the", "my", "me", "a", "an", "average", "avg", "week", "weeks", "month",
    "months", "year", "years", "day", "days", "today", "yesterday", "last", "past",
    "so", "far", "since", "ever", "overall", "and", "of", "one", "single", "transaction",
    "transactions", "expense", "expenses", "income", "spending", "money",
    "january", "february", "march", "april", "may", "june", "july", "august",
    "september", "october", "november", "december",
    "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
}

TOPIC_PATTERN = re.compile(
    r"\b(?:on|for|at|from|to)\s+((?:[a-z0-9'&.-]+\s?){1,4})"
)


def find_unknown_topic(question: str) -> Optional[str]:
    """If the question asks about something we have no category or note for ('travel'),
    return it, so we can say we found nothing instead of answering with a bigger total."""
    for match in TOPIC_PATTERN.finditer(question):
        words = [w.strip(".'") for w in match.group(1).split()]
        topic_words = []
        for word in words:
            if word in NOT_A_TOPIC or word.isdigit():
                break
            topic_words.append(word)
        if topic_words:
            return " ".join(topic_words)
    return None


def read_question_with_rules(
    question: str, categories: list[str], notes: list[str], today: date
) -> dict[str, Any]:
    """Turn the question into a plan using plain keyword rules. No AI involved."""
    q = " " + question.lower().strip() + " "
    q = re.sub(r"[?!]", " ", q)

    # things we can not answer, so we say so instead of guessing
    if re.search(r"\b(will i|going to|predict|forecast|next month|next year|should i|invest|compare|versus|vs)\b", q):
        return {"intent": "unsupported"}

    plan: dict[str, Any] = {
        "intent": "total",
        "type": None,
        "categories": find_categories(q, categories),
        "merchant": None,
        "period": find_period(q, today),
    }
    signals = 0

    if plan["categories"]:
        signals += 1
    if plan["period"]["kind"] != "all_time":
        signals += 1

    # intent, most specific first
    if re.search(r"\bhow many\b|\bnumber of\b|\bcount\b", q):
        plan["intent"] = "count"
        signals += 1
    elif re.search(r"\baverage\b|\bavg\b|\bon average\b", q):
        plan["intent"] = "average"
        signals += 1
    elif re.search(
        r"\bwhich categor|\bwhat categor|\btop categor|\bmost on\b|\bthe most on\b"
        r"|\bwhere (?:do|did) i (?:spend|spent) (?:the )?most\b",
        q,
    ):
        plan["intent"] = "top_category"
        signals += 1
    elif re.search(r"\bbiggest\b|\blargest\b|\bmost expensive\b|\bhighest\b|\bpriciest\b", q):
        plan["intent"] = "biggest"
        signals += 1
    elif re.search(r"\bleft\b|\bbalance\b|\bsaved\b|\bsavings\b|\bnet\b|\bremain", q):
        plan["intent"] = "net"
        signals += 1
    elif re.search(r"\blist\b|\bshow\b|\bwhat did i\b|\btransactions\b|\bpurchases\b|\bwhat were\b", q):
        plan["intent"] = "list"
        signals += 1

    # money in or money out
    if re.search(r"\bearn|\bincome\b|\bsalary\b|\bpaycheck|\bgot paid\b|\breceived\b|\bmade\b", q):
        plan["type"] = "income"
        signals += 1
    elif re.search(r"\bspen[dt]\b|\bspending\b|\bexpense|\bcost\b|\bpaid\b|\bpay\b|\bbought\b|\bbuy\b", q):
        plan["type"] = "expense"
        signals += 1
    elif plan["intent"] in ("total", "average", "biggest", "top_category"):
        plan["type"] = "expense"

    if not plan["categories"]:
        merchant = find_merchant(q, notes)
        if merchant:
            plan["merchant"] = merchant
            signals += 1
        else:
            topic = find_unknown_topic(q)
            if topic:
                plan["merchant"] = topic
                signals += 1

    if signals == 0:
        return {"intent": "unclear"}
    return plan


# ---------- step 1b: understand the question with Groq ----------


def build_groq_prompt(categories: list[str], today: date) -> str:
    return (
        "You turn a question about personal spending into a JSON plan. "
        "Reply with one JSON object and nothing else.\n"
        f"Today is {today.isoformat()}.\n"
        f"The user's categories are: {json.dumps(categories)}.\n\n"
        "JSON fields:\n"
        f'- "intent": one of {INTENTS}, or "unsupported" if the question is not about '
        "past transactions (predictions, advice, other topics).\n"
        '- "type": "expense", "income" or null (both).\n'
        '- "categories": a list of categories copied exactly from the user\'s categories, or [].\n'
        '- "merchant": a store or thing the user named that is not one of the categories, or null.\n'
        f'- "period": an object with "kind" one of {PERIOD_KINDS}. '
        'Add "n" (a number) for last_days, last_weeks, last_months. '
        'Add "month" (1 to 12) and optionally "year" for kind "month". '
        'Add "year" for kind "year". Use "all_time" when no time is mentioned. '
        "Never work out dates yourself.\n"
        'Use "total" for how much, "count" for how many, "average", "biggest" for the largest '
        'single transaction, "list" to show transactions, "top_category" for which category '
        'has the most, and "net" for income minus expenses or money left.'
    )


def ask_groq(
    question: str,
    categories: list[str],
    today: date,
    api_key: str,
    model: str,
    timeout: float = 8.0,
) -> Optional[dict[str, Any]]:
    """Ask Groq to turn the question into a plan. Returns None if anything goes wrong."""
    body: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": build_groq_prompt(categories, today)},
            {"role": "user", "content": question},
        ],
        "temperature": 0,
        "max_completion_tokens": 600,
    }
    if model.startswith("openai/gpt-oss"):
        body["reasoning_effort"] = "low"

    try:
        response = httpx.post(
            GROQ_URL,
            headers={"Authorization": f"Bearer {api_key}"},
            json=body,
            timeout=timeout,
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
        match = re.search(r"\{.*\}", content, re.DOTALL)
        if not match:
            return None
        return json.loads(match.group(0))
    except Exception:
        return None


def check_plan(plan: Any, categories: list[str], question: str = "") -> Optional[dict[str, Any]]:
    """Make sure a plan from the AI is safe to use. Returns a clean plan, or None to fall back to rules."""
    if not isinstance(plan, dict):
        return None

    intent = plan.get("intent")
    if intent == "unsupported":
        return {"intent": "unsupported"}
    if intent not in INTENTS:
        return None

    plan_type = plan.get("type")
    if plan_type not in ("expense", "income", None):
        return None

    wanted = plan.get("categories") or []
    if isinstance(wanted, str):
        wanted = [wanted]
    if not isinstance(wanted, list):
        return None
    by_lower = {c.lower(): c for c in categories}
    clean_categories = []
    for name in wanted:
        # a category that does not exist means the AI is guessing
        if not isinstance(name, str) or name.lower() not in by_lower:
            return None
        clean_categories.append(by_lower[name.lower()])

    # The AI sometimes lists every category when none was named. That means "no category".
    if len(categories) > 1 and len(set(clean_categories)) == len(categories):
        clean_categories = []

    # Keep the categories the question really names. If it names none, the AI is reading a
    # word like "lunch" as Food: keep that, but remember it so the answer can say so.
    named = find_categories(question.lower(), categories) if question else []
    named_in_plan = [c for c in clean_categories if c in named]
    guessed_categories: list[str] = []
    if named_in_plan:
        clean_categories = named_in_plan
    elif clean_categories:
        guessed_categories = list(clean_categories)

    merchant = plan.get("merchant")
    if merchant is not None and not isinstance(merchant, str):
        return None
    merchant = (merchant or "").strip().lower()[:50] or None

    period = plan.get("period") or {"kind": "all_time"}
    if not isinstance(period, dict) or period.get("kind") not in PERIOD_KINDS:
        return None
    try:
        resolve_period(period, date.today())
    except (ValueError, TypeError):
        return None

    return {
        "intent": intent,
        "type": plan_type,
        "categories": clean_categories,
        "guessed_categories": guessed_categories,
        "merchant": merchant,
        "period": period,
    }


# ---------- steps 2 and 3: pick the transactions and do the maths ----------


def pick_transactions(
    rows: list[dict[str, Any]], plan: dict[str, Any], start: Optional[date], end: Optional[date]
) -> list[dict[str, Any]]:
    wanted_categories = {c.lower() for c in plan.get("categories") or []}
    merchant = plan.get("merchant")
    start_text = start.isoformat() if start else None
    end_text = end.isoformat() if end else None

    picked = []
    for row in rows:
        day = str(row["created_at"])[:10]
        if start_text and day < start_text:
            continue
        if end_text and day > end_text:
            continue
        if plan.get("type") and row["type"] != plan["type"]:
            continue
        if wanted_categories and row["category"].lower() not in wanted_categories:
            continue
        if merchant and merchant not in (row.get("note") or "").lower():
            continue
        picked.append(row)

    picked.sort(key=lambda r: (str(r["created_at"]), r["id"]), reverse=True)
    return picked


def work_out_facts(picked: list[dict[str, Any]]) -> dict[str, Any]:
    """Every number in the answer comes from here."""
    income = round(sum(r["amount"] for r in picked if r["type"] == "income"), 2)
    expenses = round(sum(r["amount"] for r in picked if r["type"] == "expense"), 2)
    total = round(sum(r["amount"] for r in picked), 2)
    count = len(picked)

    by_category: dict[str, float] = {}
    for row in picked:
        by_category[row["category"]] = by_category.get(row["category"], 0) + row["amount"]
    breakdown = [
        {"category": name, "total": round(amount, 2)}
        for name, amount in sorted(by_category.items(), key=lambda item: -item[1])
    ]

    biggest = max(picked, key=lambda r: r["amount"]) if picked else None

    return {
        "count": count,
        "total": total,
        "income": income,
        "expenses": expenses,
        "net": round(income - expenses, 2),
        "average": round(total / count, 2) if count else 0.0,
        "biggest": biggest,
        "breakdown": breakdown,
    }


# ---------- step 4: write the answer ----------


def money(amount: float) -> str:
    return f"${amount:,.2f}"


def topic_text(plan: dict[str, Any], preposition: str) -> str:
    """For example: 'on Food and Groceries'. Empty when the question is about everything."""
    if plan.get("categories"):
        return f"{preposition} " + " and ".join(plan["categories"])
    if plan.get("merchant"):
        return f"for \"{plan['merchant']}\""
    return ""


def when_text(label: str) -> str:
    """For example: 'this month' or 'in November 2026'. Empty for all time."""
    if label == "all time":
        return ""
    if label[0].isdigit() or label.split()[0].lower() in MONTH_NAMES or label.startswith("the last"):
        return "in " + label
    return label


def join_words(*parts: str) -> str:
    return " ".join(p for p in parts if p)


def write_answer(plan: dict[str, Any], facts: dict[str, Any], label: str) -> str:
    intent = plan["intent"]
    kind = plan.get("type")
    verb = "earned" if kind == "income" else "spent"
    thing = "income" if kind == "income" else ("expense" if kind else "transaction")
    count = facts["count"]
    when = when_text(label)

    if count == 0:
        looked_for = join_words(
            f"{thing}s" if kind else "transactions", topic_text(plan, "on"), when
        )
        return f"I could not find any {looked_for} in your data, so there is nothing to add up."

    plural = "transaction" if count == 1 else "transactions"

    if intent == "count":
        what = thing if count == 1 else thing + "s"
        return join_words(f"You have {count} {what}", topic_text(plan, "in"), when) + "."
    if intent == "average":
        return join_words(
            f"Your average {thing}", topic_text(plan, "on"), when,
            f"is {money(facts['average'])}, across {count} {plural}."
        )
    if intent == "biggest":
        row = facts["biggest"]
        store = f" at {row['note']}" if row.get("note") else ""
        return join_words(
            f"Your biggest {thing}", topic_text(plan, "on"), when,
            f"was {money(row['amount'])}{store} ({row['category']}) on {str(row['created_at'])[:10]}."
        )
    if intent == "top_category":
        top = facts["breakdown"][0]
        share = round(top["total"] / facts["total"] * 100) if facts["total"] else 0
        return join_words(
            f"{'You earned' if kind == 'income' else 'You spent'} the most on {top['category']}", when,
            f"({money(top['total'])}, {share}% of the {money(facts['total'])} total)."
        )
    if intent == "net":
        ending = (
            f"so you have {money(facts['net'])} left over."
            if facts["net"] >= 0
            else f"so you overspent by {money(abs(facts['net']))}."
        )
        start_of_sentence = join_words(
            f"Income was {money(facts['income'])} and expenses were {money(facts['expenses'])}",
            when or "overall",
        )
        return f"{start_of_sentence}, {ending}"
    if intent == "list":
        shown = min(count, MAX_LISTED)
        extra = f" Showing the latest {shown}." if count > shown else ""
        return join_words(f"I found {count} {plural}", topic_text(plan, "on"), when) + "." + extra

    # total
    if kind is None:
        return join_words(
            f"The {count} {plural}", topic_text(plan, "on"), when, f"add up to {money(facts['total'])}."
        )
    return join_words(
        f"You {verb} {money(facts['total'])}", topic_text(plan, "on"), when,
        f"across {count} {plural}."
    )


def guess_note(plan: dict[str, Any]) -> str:
    """When the AI read a word like 'lunch' as a category, say so, so the user can check."""
    guessed = plan.get("guessed_categories") or []
    if not guessed:
        return ""
    return f" (I took your question to mean {' and '.join(guessed)}.)"


# ---------- putting it together ----------


def answer_question(
    question: str,
    rows: list[dict[str, Any]],
    today: date,
    groq: Optional[Callable[[str, list[str], date], Optional[dict[str, Any]]]] = None,
) -> dict[str, Any]:
    """Answer one question from the user's own rows.

    groq is a function that returns a plan from the AI (or None). Leave it out to use rules only.
    """
    categories = sorted({r["category"] for r in rows})
    notes = sorted({r["note"] for r in rows if r.get("note")})

    plan = None
    source = "rules"
    if groq is not None:
        plan = check_plan(groq(question, categories, today), categories, question)
        if plan is not None:
            source = "ai"
    if plan is None:
        plan = read_question_with_rules(question, categories, notes, today)

    if plan["intent"] in ("unclear", "unsupported"):
        return {
            "answer": HELP_TEXT,
            "understood": False,
            "source": source,
            "total": None,
            "count": 0,
            "period": None,
            "transactions": [],
            "breakdown": [],
        }

    start, end, label = resolve_period(plan["period"], today)
    picked = pick_transactions(rows, plan, start, end)
    facts = work_out_facts(picked)

    # a split by category helps for totals and "where did it go" questions, not for a single biggest or average
    show_breakdown = plan["intent"] in ("top_category", "net") or (
        plan["intent"] in ("total", "count", "list") and len(plan.get("categories") or []) != 1
    )
    shown = [
        {
            "id": r["id"],
            "amount": r["amount"],
            "category": r["category"],
            "type": r["type"],
            "note": r.get("note"),
            "created_at": r["created_at"],
        }
        for r in picked[:MAX_LISTED]
    ]

    if plan["intent"] == "net":
        total = facts["net"]
    elif plan["intent"] == "count":
        total = None
    elif plan["intent"] == "average":
        total = facts["average"]
    elif plan["intent"] == "biggest":
        total = facts["biggest"]["amount"] if facts["biggest"] else 0.0
    else:
        total = facts["total"]

    return {
        "answer": write_answer(plan, facts, label) + guess_note(plan),
        "understood": True,
        "source": source,
        "total": total,
        "count": facts["count"],
        "period": label,
        "transactions": shown,
        "breakdown": facts["breakdown"][:5] if show_breakdown else [],
    }
