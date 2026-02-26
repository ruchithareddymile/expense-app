# Technology Research Notes

## Basic Requirements:

The expense tracking web application is expected to meet the following requirements:
- The application should run in a web browser
- Users should be able to add income and expense records
- Each record should store amount, category, note, and date
- The system should calculate total income, total expenses, and available balance
- Data should persist after page refresh
- The user interface should be simple and easy to understand
- The system should allow future features such as filters, charts, alerts, and receipt uploads

## Frontend Technology Research:

Several frontend technologies were reviewed, including React, Vue, and plain HTML/CSS with JavaScript.

- Using only HTML and JavaScript is simple at first, but it becomes difficult to manage when the application grows and needs more features. Frameworks like React and Vue make it easier to build screens using reusable parts and update the page when data changes.

- After reviewing these options, React stood out as a good choice because it is widely used, well documented, and suitable for building applications with forms, lists, and dashboard-style layouts.

- React was chosen for the frontend because it helps build a clean and interactive user interface that works well on both small and large screens.

## Backend Technology Research:

Backend technologies reviewed include FastAPI, Flask, Django, and Node.js with Express.

- Full-stack frameworks such as Django provide many built-in features but introduce additional complexity that is not required for an initial prototype. API-based frameworks focus only on handling requests and returning data, which aligns well with a frontend-backend separation.

- FastAPI was evaluated as a suitable backend option because it provides a clear structure for building APIs, supports request validation, and is easy to run locally. Flask was also considered, but FastAPI offers better built-in support for structured APIs.

## Data Storage Technology Research:

- The application needs to store structured information such as amount, category, notes, and date. I looked at different database options, including SQLite, PostgreSQL, and MongoDB.

- Relational databases are better suited for this type of structured data. SQLite is especially useful during development because it does not require extra setup and stores all data in a single file.

- PostgreSQL and MongoDB were also reviewed, but they add more setup and complexity than needed for this stage of the project.

- SQLite was chosen because it is easy to use, reliable, and works well for local development and demos.


# Cycle 2 Research Notes: Monthly Budget Calculation

For Review Cycle 2, I am adding a **monthly budget** feature to my expense tracker web app.  
To do that correctly, I first needed to understand how to calculate:

- **How much I spent in the current month** (expenses only)
- **Whether I am over my monthly budget** and how much is left

This document is my learning notes and the final approach I will implement.

## What “spent this month” means in my app
In my app, a transaction has:
- an `amount` (always positive)
- a `type` (income or expense)
- a `created_at` timestamp

For monthly budgeting, I only care about **expense** transactions.

So:

- **Spent this month** = sum of all transactions where `type = expense` and the date is inside the current month  
- **Income should not be included** in “spent this month”


## How dates are stored in SQLite
SQLite does not have a special date type. Dates are usually stored as text.

In my backend, I store `created_at` as a UTC ISO timestamp like:

`2026-02-25T22:15:10+00:00`

Because the timestamp is text, I need a consistent format so filtering works correctly.

## How I will decide the “current month” range
To filter transactions for the current month, I need two boundary dates:

- **Month start**: first day of this month at 00:00:00 (UTC)
- **Next month start**: first day of next month at 00:00:00 (UTC)

Then a transaction counts for this month if:

- it is **on or after** month start
- it is **before** next month start

I prefer this method because it avoids confusion with the last day of the month and time values.

## How I will calculate spent this month
Instead of loading all transactions into Python and filtering them, I will let SQLite do it.

The idea is:
- filter by `type = expense`
- filter by `created_at` inside the month boundaries
- use SUM to get the total

This is simpler and faster, and it keeps the logic in one place.

## How I will calculate monthly budget status
The user sets a monthly limit (example: 300).

Once I compute `spent_this_month`, I calculate:

- **remaining** = monthly_limit − spent_this_month
- **over_budget** = spent_this_month > monthly_limit

If I have extra time later, I can also show a percent used value, but for Cycle 2, remaining and over budget is enough.

## Small example to confirm my logic
Monthly limit: **100**

Transactions:
- Feb 2: expense 40
- Feb 10: expense 70
- Feb 15: income 500
- Jan 28: expense 30 (previous month)

For February:
- spent this month = 40 + 70 = 110
- remaining = 100 − 110 = -10
- over budget = true

Income does not affect spent-this-month.  
The January expense should not affect February budgeting.

## What I learned (tradeoffs and limits)

### 1) Timezone behavior
SQLite’s “now” functions are based on UTC by default.  
My backend also stores timestamps in UTC, so the system stays consistent.

But I learned one limitation:  
If I later show dates in the user’s local time, a transaction near midnight might feel like it went into the “wrong month” from the user’s perspective.  

For Cycle 2, I will keep the month boundary logic in UTC to keep it simple and consistent.

### 2) Money rounding
Amounts are stored as REAL and handled as float in Python.  
That can lead to tiny rounding issues.

For Cycle 2:
- I will format values to 2 decimals in the UI  
Later improvement:
- store money in cents as integers

## How I will test it

I will add backend tests that prove:
- With no transactions, totals return zero
- Income and expense totals update correctly after adding transactions
- Saving a monthly budget works
- When expenses cross the limit, over_budget becomes true and remaining becomes negative
- Income does not increase monthly spending

## Sources:
- Date and Time functions, SQLite.
  https://www.sqlite.org/lang_datefunc.html
- How to GROUP BY Month and year in SQLite.
  https://www.geeksforgeeks.org/sqlite/how-to-group-by-month-and-year-in-sqlite/