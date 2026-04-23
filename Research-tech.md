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
## Review Cycle 3 Research Notes

For Review Cycle 3, I am continuing the research for my expense tracking web application based on the next set of planned features. In this review cycle, I am focusing on time based transaction filtering, category based monthly budgets, over budget popup alerts, and spending visualizations. The goal of this research is to decide the best way to implement these features in my current project using React, FastAPI, and SQLite.

### What I am adding in Cycle 3

For this review cycle, I am adding the following features:
- time based transaction filtering
- category based monthly budgets
- over budget popup alerts when a new expense crosses a category budget
- spending visualizations for filtered transaction data

These features are meant to make the application more useful for analyzing spending patterns and managing expenses in a more detailed way.

## Transaction Filtering

### What transaction filtering means in my app

In my app, transaction filtering means showing transactions and related summary values based on a selected time range. For this cycle, I plan to support these filter options:
- All time
- This month
- Last 3 months
- Last 6 months
- This year

These filters should update the transaction list, visualization data, and related summary totals so the displayed data always matches the selected period.

### Options I considered

I considered two main approaches:
- filtering in the frontend after loading all transactions
- filtering in the backend using API parameters and SQLite queries

Frontend filtering is easier for very small data, but it means loading everything first and then filtering it in the browser. Backend filtering is better because the backend can apply the time range logic once and return only the required data.

I also considered using fewer filter options such as only this month and last 30 days, but that felt too limited for the stats page. Since this review cycle includes spending analysis, broader options such as 3 months, 6 months, and this year are more useful.

### Final filtering approach

I decided to implement filtering in the backend. The frontend will send the selected time filter, and the FastAPI backend will calculate the correct date boundaries and query SQLite using that range.

This approach keeps filtering logic in one place and makes it easier to keep the transaction list, summary values, and charts consistent with the selected filter.

### Small example

If the user selects This month, only transactions from the current month should be shown. If the user selects Last 3 months, the backend should return transactions from the last three months only. The same selected range should also be used for the related totals and chart data.


## Category Based Monthly Budgets

### What category based monthly budgets mean in my app

My app already supports a global monthly budget. In Review Cycle 3, I want to extend this by allowing the user to set a monthly budget for each predefined expense category.

For example, the user should be able to set separate monthly limits for categories such as food, shopping, travel, or bills. The system should then compare the current month expense total for each category against its saved monthly budget.

### Options I considered

I considered two main ways to store category budgets:
- store them in a separate SQLite table
- store them in a general settings style structure

A separate table is cleaner because category budgets are structured values that need to be updated and checked individually. It also fits better with category level calculations.

I also considered whether category budgets should follow the selected filter range, but since these are monthly budgets, it makes more sense to keep them tied to the current month.

### Final category budget approach

I decided to store category budgets separately and compare them only against current month expense totals for that category.

The system will:
- save one monthly budget amount for each predefined category
- calculate current month spending for each category using expense transactions only
- decide whether that category is within budget or over budget

If no category budget is set, the system should continue working without error.

### Small example

If the food budget is 200 for the current month and the user has food expenses of 80, 50, and 90 in the same month, then:

- total food spending = 220
- the food category is over budget by 20

## Over Budget Alert

### What over budget alert means in my app

In this cycle, the over budget alert means showing a popup when a newly added expense causes the selected category to go over its monthly budget.

This is a direct in app alert. It is not an email notification or background job.

### Options I considered

I considered two approaches:
- calculate the over budget condition in the frontend after reloading data
- calculate it in the backend immediately after saving the new expense

The frontend approach would work, but it would repeat logic outside the backend. The backend approach is better because the calculation stays in one place and the frontend only needs to display the result.

I also considered whether to check against global budget only or category budget. Since this cycle adds category based budgets, the popup should be tied to category limits.

### Final over budget alert approach

I decided that after saving a new expense, the backend should calculate the updated spending total for that category in the current month and determine whether it is now over budget.

The API response can return this status, and the frontend can use it to show a popup alert right after the transaction is added.

### Small example

If the shopping budget is 100 and current shopping spending is 85, then:

- user adds a new shopping expense of 20
- updated shopping total becomes 105
- backend returns over budget status
- frontend shows popup alert

## Spending Visualization

### What spending visualization means in my app

Spending visualization means showing financial data in chart form so the user can understand spending patterns more quickly than by only reading transaction lists or totals.

For this cycle, I want to add a visualization section to the application. It should help the user understand:
- how much was spent or earned in the selected period
- how spending is distributed by category
- which category has the highest amount
- how totals change based on time and type filters

### Options I considered

I considered different chart options, including:
- donut or pie chart for category breakdown
- bar chart for category comparison
- line chart for spending over time
- using only one chart versus supporting more than one chart later

Since I want the visualization to focus on category level spending, a donut chart fits well for the main visualization. At the same time, other chart types can still be explored later if I expand the stats page.

### Final visualization approach

I decided that the main visualization for this cycle should focus on category based spending for the selected time range and selected type. The visualization section should support useful analysis, not only a basic static chart.

The chart should work together with:
- time filter
- transaction type filter
- summary totals
- top category calculation

A donut chart is a strong choice for the current screen because it clearly shows category distribution. Bar charts and other visualizations can still be considered as future extensions if needed.

### Small example

If the user selects:
- Time = Last 3 months
- Type = Expenses

then the chart should show how total expenses in that period are split across categories. The visualization section can also show the top category and the total amount included in the chart.



## How I will test it

I will add backend tests that verify:
- transaction filtering returns correct records for each selected time range
- summary totals match the selected filter
- category budget calculations use expense transactions only
- over budget becomes true when a new expense crosses the category budget
- categories without saved budgets do not break the logic

I will also do manual UI checks to confirm:
- the selected time filter updates the data correctly
- the selected type filter updates the chart correctly
- the popup alert appears only when a category goes over budget
- the chart displays correct category totals
- the top category and total shown match the filtered data

## Review Cycle 4 Research Notes: Receipt Upload and Storage

For Review Cycle 4, I am adding a receipt upload feature to my expense tracking web application. The goal is to allow users to attach a receipt file to an expense and keep it linked with the transaction.

This section explains the approach I researched and the final design I selected.

## What receipt upload means in my app

In my application, a receipt is a file attached to an expense transaction. The system should allow the user to:
- upload a receipt when creating an expense
- attach a receipt to an existing transaction
- view the receipt later
- download the receipt if needed

## Options I considered

### Option 1: Store files in the database

One option was to store receipt files directly in SQLite using BLOB data.

Advantages:
- everything stored in one place
- no separate file handling

Disadvantages:
- database size increases quickly
- slower performance for large files
- harder to debug and manage

### Option 2: Store files in the filesystem (chosen approach)

Another option was to store receipt files in a local folder and save only metadata in the database.

Advantages:
- database remains small
- better performance for file access
- easier to manage files
- simple to implement for this project

Disadvantages:
- files and database are stored separately

I selected this approach because it is simple and fits the scope of this project.

## Final storage approach

Receipt files are stored in a local folder:

`backend/uploads/receipts`

The database stores only metadata:
- receipt_file_name
- receipt_file_path
- receipt_uploaded_at

Each receipt is linked to a transaction using the transaction ID.

## Backend design

The backend supports receipt handling using FastAPI.

Endpoints used:

- POST `/transactions/{id}/receipt`
  - uploads and saves the file
  - updates the transaction with receipt metadata

- GET `/transactions/{id}/receipt`
  - returns the file for download

- GET `/transactions/{id}/receipt/preview`
  - returns the file for browser preview

FastAPI UploadFile is used because it supports efficient file handling.

## Frontend integration

The frontend was updated to support receipt handling:

- file input added to the transaction form
- after creating a transaction, the receipt is uploaded using the transaction ID
- transaction list shows:
  - receipt attached indicator
  - view receipt option
  - download receipt option

## Small example

User adds an expense:
- amount: 20
- category: food
- uploads receipt image

System:
- creates transaction with ID = 5
- saves file in uploads folder
- stores file path in database
- allows user to view or download later

## What I learned

### 1) File type support
Browsers support preview for common formats like PNG, JPG, and PDF. Some formats like HEIC may not preview in all browsers.

### 2) Separation of concerns
Keeping files outside the database makes the system simpler and faster.

### 3) System limitations
This approach works well for local development but is not suitable for large scale systems. In production, cloud storage such as AWS S3 would be a better option.

## How I will test it

I will test the receipt feature in both the backend and frontend.

Backend tests will verify:
- receipt upload works for a valid transaction
- receipt retrieval works for a valid transaction
- uploading a receipt for a missing transaction returns an error
- retrieving a receipt when no receipt exists returns an error

Frontend and manual checks will verify:
- the user can choose a receipt file in the transaction form
- the receipt uploads after the transaction is created
- the transaction list shows that a receipt is attached
- the user can preview the receipt in the browser
- the user can download the receipt from the app

## Final decision

I decided to use:
- FastAPI for file upload handling
- local filesystem for file storage
- SQLite for storing metadata

This approach is simple, efficient, and easy to explain in the final paper and demo.