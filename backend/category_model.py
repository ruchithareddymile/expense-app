"""Suggests a category from a store name or note, like "Patel Brothers" -> Groceries.

A small scikit-learn model learns from two things:
1. a built-in list of well-known stores and words for the default categories, and
2. the user's own saved transactions, so it picks up their habits and custom categories.
"""
from __future__ import annotations

import threading
from typing import Optional

# Below this the model is guessing, so it stays quiet instead of suggesting something wrong.
MIN_CONFIDENCE = 0.5

# A saved transaction counts this many times, so the user's habits win over the built-in list.
HISTORY_WEIGHT = 3

SEED_WORDS: dict[str, list[str]] = {
    "Food": [
        "restaurant", "cafe", "coffee", "diner", "pizza", "burger", "sushi", "taco", "bbq", "grill",
        "kitchen", "bakery", "bistro", "pub", "wings", "ice cream", "dessert", "lunch", "dinner",
        "breakfast", "takeout", "mcdonalds", "starbucks", "dunkin", "chipotle", "subway", "wendys",
        "burger king", "kfc", "taco bell", "panera", "chick fil a", "domino's", "papa johns",
        "pizza hut", "five guys", "shake shack", "popeyes", "panda express", "olive garden",
        "applebees", "chilis", "ihop", "dennys", "doordash", "uber eats", "grubhub", "bubble tea",
        "boba", "biryani", "dosa", "indian restaurant", "thai", "ramen", "noodle house", "steakhouse",
    ],
    "Groceries": [
        "grocery", "groceries", "supermarket", "market", "produce", "farmers market", "whole foods",
        "trader joes", "aldi", "kroger", "safeway", "stop and shop", "shaws", "market basket",
        "hannaford", "costco", "bjs wholesale", "sams club", "walmart", "walmart supercenter",
        "patel brothers", "patel bros", "indian grocery", "indian store", "asian market", "h mart",
        "meijer", "publix", "wegmans", "food lion", "giant", "harris teeter", "lidl", "instacart",
        "fresh market", "spices", "vegetables", "milk", "eggs", "bread", "organic",
    ],
    "Rent": [
        "rent", "landlord", "apartment", "apartments", "lease", "property management", "housing",
        "monthly rent", "security deposit", "realty", "residences", "villas",
    ],
    "Internet": [
        "internet", "wifi", "broadband", "fiber", "comcast", "xfinity", "spectrum", "verizon fios",
        "att internet", "cox", "optimum", "frontier", "starlink", "mint mobile", "visible wireless",
        "cell phone", "phone bill", "mobile plan", "t mobile", "verizon wireless", "google fi",
    ],
    "Utilities": [
        "electric", "electricity", "water bill", "sewer", "gas bill", "heating", "utility",
        "utilities", "eversource", "national grid", "unitil", "con edison", "duke energy",
        "pg&e", "trash", "garbage", "waste management", "power company", "oil delivery",
    ],
    "Transport": [
        "gas station", "gasoline", "fuel", "shell", "exxon", "mobil", "chevron", "sunoco", "bp",
        "speedway", "irving oil", "citgo", "uber", "lyft", "taxi", "mbta", "metro", "subway fare",
        "bus pass", "train", "amtrak", "greyhound", "parking", "toll", "ez pass", "car wash",
        "jiffy lube", "auto repair", "oil change", "tire", "dmv", "registration", "airline",
        "delta", "united airlines", "jetblue", "southwest", "flight",
    ],
    "Shopping": [
        "amazon", "target", "best buy", "home depot", "lowes", "ikea", "macys", "nordstrom",
        "tj maxx", "marshalls", "ross", "old navy", "h&m", "zara", "nike", "adidas", "apple store",
        "etsy", "ebay", "walgreens beauty", "sephora", "ulta", "bath and body works", "dollar tree",
        "five below", "michaels", "staples", "clothing", "shoes", "mall", "outlet", "boutique",
        "electronics", "furniture", "online order", "shein", "temu", "kohls", "gap", "uniqlo",
    ],
    "Health": [
        "pharmacy", "cvs", "walgreens", "rite aid", "doctor", "dentist", "dental", "clinic",
        "hospital", "urgent care", "optometrist", "vision", "eye care", "lab", "quest diagnostics",
        "labcorp", "prescription", "medical", "health", "physical therapy", "chiropractor",
        "gym", "planet fitness", "yoga", "fitness", "pilates", "therapy", "copay", "vitamins",
    ],
    "Entertainment": [
        "netflix", "spotify", "hulu", "disney plus", "hbo max", "prime video", "youtube premium",
        "apple music", "movie", "cinema", "amc", "regal", "theater", "concert", "ticketmaster",
        "stubhub", "steam", "playstation", "xbox", "nintendo", "bowling", "arcade", "museum",
        "zoo", "amusement park", "escape room", "karaoke", "comedy club", "game", "streaming",
        "twitch", "audible", "kindle",
    ],
    "Other": [
        "donation", "charity", "gift", "atm", "bank fee", "service fee", "usps", "post office",
        "fedex", "ups store", "miscellaneous", "misc", "other",
    ],
}

# one trained model is kept, and it is rebuilt only when the saved transactions change
_cache: dict = {"key": None, "model": None}
_lock = threading.Lock()


def _build_training_data(history: list[tuple[str, str]]) -> tuple[list[str], list[str]]:
    texts: list[str] = []
    labels: list[str] = []

    for category, words in SEED_WORDS.items():
        texts.append(category.lower())
        labels.append(category)
        for word in words:
            texts.append(word)
            labels.append(category)

    for note, category in history:
        note = (note or "").strip()
        category = (category or "").strip()
        if not note or not category:
            continue
        for _ in range(HISTORY_WEIGHT):
            texts.append(note)
            labels.append(category)
        # the category name itself also points to the category, so custom ones work too
        texts.append(category.lower())
        labels.append(category)

    return texts, labels


def _train(history: list[tuple[str, str]]):
    # imported here so the server starts fast and only loads scikit-learn when it is needed
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.naive_bayes import MultinomialNB
    from sklearn.pipeline import make_pipeline

    texts, labels = _build_training_data(history)
    model = make_pipeline(
        # short pieces of letters (like "wal", "alm", "mar") also match names it has not seen
        TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), lowercase=True),
        MultinomialNB(alpha=0.1),
    )
    model.fit(texts, labels)
    return model


def suggest_category(text: str, history: list[tuple[str, str]]) -> Optional[dict]:
    """Return {"category": ..., "confidence": ...}, or None when the model is not sure.

    history is a list of (note, category) pairs from the user's saved transactions.
    """
    text = (text or "").strip()
    if len(text) < 2:
        return None

    key = (len(history), hash(tuple(history)))
    with _lock:
        if _cache["key"] != key:
            _cache["model"] = _train(history)
            _cache["key"] = key
        model = _cache["model"]

    probabilities = model.predict_proba([text])[0]
    best = int(probabilities.argmax())
    confidence = float(probabilities[best])
    if confidence < MIN_CONFIDENCE:
        return None

    return {"category": str(model.classes_[best]), "confidence": round(confidence, 2)}


def warm_up() -> None:
    """Load scikit-learn ahead of time, so the first real suggestion is not slow."""
    with _lock:
        if _cache["key"] is None:
            _cache["model"] = _train([])
            _cache["key"] = (0, hash(()))
