# Abstract

This project focuses on developing a Smart Expense Management Web Application that helps users track and understand their personal financial activities. Many individuals record expenses casually or depend on memory, which often leads to poor awareness of spending patterns. The purpose of this project is to build a structured system that not only records income and expenses but also provides meaningful financial insights.

The application is implemented using a full stack architecture with React for the frontend, FastAPI for the backend, and SQLite for data storage. Users can enter transactions including amount, category, type, and optional notes. The system stores this information persistently and calculates summary values such as total income, total expenses, and available balance automatically. It also allows users to filter transactions by different time ranges such as all time, this month, last 3 months, last 6 months, and this year to better analyze spending behavior.

An important part of this project is the budgeting feature. In addition to a global monthly budget, the system also supports category based monthly budgets. When a new expense is saved, the backend checks whether that category has crossed its monthly budget and the frontend displays an over budget popup alert if needed. The application also includes a spending visualization view that helps users understand category level expense distribution more clearly. Overall, this project aims to move beyond simple expense tracking and provide a more structured approach to financial awareness and budgeting.

# Introduction

Managing personal finances is an essential part of daily life, yet many individuals do not use structured systems to track their spending. Without proper tracking, it becomes difficult to understand where money is being spent and whether financial goals are being met. While several commercial applications are available, they may include unnecessary complexity or features that are not suitable for individual users or students. This project aims to design and implement a simple yet effective Smart Expense Management Application.

The primary goal of this project is to create a web based system that allows users to record income and expenses and view their available balance in real time. Each transaction is stored with relevant details such as category, amount, note, and timestamp. Transactions are displayed in reverse chronological order, with the most recent entries shown first. The system also supports filtering transactions by selected time periods so users can evaluate spending across different ranges.

Beyond basic tracking, this project introduces both global and category based budgeting support. Users can define a monthly limit and also save separate monthly budgets for selected categories. When a newly added expense causes a category to cross its monthly budget, the application provides an over budget popup alert after saving the transaction. The system also includes a spending visualization view that helps users understand how expenses are distributed across categories for the selected filter.

From a technical perspective, this project demonstrates the integration of frontend and backend technologies along with database management. It involves API development, relational data modeling, backend filtering logic, budgeting logic, automated testing, and user interface design. The overall objective is to build a structured and scalable expense management platform that supports both financial record keeping and better spending awareness.

# Objective

The objective of this project is to design and build a full stack expense tracker web application that helps users record income and expenses in a consistent and structured way. The system should store transactions reliably and display them back to the user, along with summary totals such as total income, total expenses, and available balance.

Another objective is to support budgeting so users can compare their current month spending against a monthly limit. In this review cycle, the project also extends budgeting by adding category based monthly budgets and an over budget popup alert after saving an expense that crosses a category limit. The application should also support time based transaction filtering and spending visualization so users can better analyze spending patterns across different periods.

The project also focuses on reliability by adding backend tests so important calculations and API behavior can be verified with repeatable test cases. These tests should confirm that filtering, budgeting, and over budget calculations work correctly for different transaction scenarios.

# Methodology

This project uses a full stack architecture with a React frontend, a FastAPI backend, and SQLite for data storage. The frontend provides the user interface to add transactions with amount, type (income or expense), category, and an optional note. The backend exposes REST API endpoints that the frontend calls to save and retrieve data. SQLite stores transactions and budget settings so the data remains available after restarting the application.

Transactions are stored with fields such as amount, category, type, note, and an automatically generated UTC timestamp. Summary totals are computed on the backend using database aggregation. Total income is calculated by summing all income transactions, total expenses is calculated by summing all expense transactions, and available balance is computed as total income minus total expenses.

For monthly budgeting, the backend stores one global monthly limit. To calculate spent this month, the backend sums only expense transactions whose timestamps fall within the current month range using UTC month boundaries. Remaining budget is calculated as monthly limit minus spent this month, and over budget becomes true when spent this month is greater than the limit.

In Review Cycle 3, the methodology was extended to support time based transaction filtering, category based monthly budgets, popup over budget alerts, and spending visualization. For filtering, the frontend sends the selected time filter to the backend, and the backend calculates the correct date range before querying SQLite. The supported filters are all time, this month, last 3 months, last 6 months, and this year.

For category budgeting, the backend stores separate monthly limits for selected predefined categories. Current month spending for each category is calculated using expense transactions only. After saving a new expense, the backend checks whether the updated total for that category has crossed its saved budget and returns that result to the frontend. The frontend then shows a popup alert after saving when the category goes over budget.

The spending visualization is built from filtered expense data grouped by category. The frontend displays the chart in a separate visualization view and uses the selected time filter to keep the chart data consistent with the transaction list and summary values.

To validate correctness, automated backend tests are run using pytest. The tests run on a separate temporary database and confirm that summary totals, time based filtering, category budget values, and over budget behavior match expected results for different transaction scenarios. Manual UI checks are also used to confirm that filters, category budgets, alerts, and visualization update correctly in the application.

# Results

The main result of this review cycle is an improved expense tracker web application that supports more detailed budgeting and spending analysis. Compared to the earlier version, the system now allows users to filter transactions by time range, manage category based monthly budgets, receive over budget alerts after saving an expense, and view spending data through chart based visualization.

## Time Based Transaction Filtering

One important improvement in this review cycle is time based transaction filtering. The application now supports All time, This month, Last 3 months, Last 6 months, and This year. When the user selects one of these options, the transaction list updates to show only the records in that time range. The summary values also change with the selected filter so the totals shown on the screen match the filtered transaction data.

## Category Based Monthly Budgets

Another major result is the addition of category based monthly budgets. In addition to the global monthly budget, the user can now save a separate monthly limit for a selected category such as Food or Shopping. The backend calculates current month spending for each category using only expense transactions. The frontend shows the category budget, the amount spent in the current month, the remaining amount, and whether the category is still within budget or already over budget.

## Over Budget Alert After Saving an Expense

This review cycle also adds an over budget alert for category budgets. When the user saves a new expense, the transaction is first stored in the database. After that, the backend checks whether the updated spending total for that category has crossed the saved monthly budget. If the category is now over budget, the frontend shows a popup alert to inform the user. This keeps the transaction record accurate while also giving immediate feedback about overspending.

## Spending Visualization

The application now includes a spending visualization view. The user can open the chart page from the navigation links on the main screen. The visualization shows expense distribution by category for the selected time filter. It also displays the top spending category and the total amount represented in the chart. This makes it easier to understand where the money is going without reading only tables or raw totals.

## Navigation and User Interface Updates

The user interface was also updated to improve usability. The time filter was moved into the Transactions section so it is placed closer to the transaction list it controls. Navigation links were added below the title so the user can move quickly to Monthly Budget, Category Budget, Add Expense, Transactions, and Spending Visualization. The Spending Visualization link opens a separate view, while the other links keep the user on the main page and move to the correct section.

# Evaluation

## Backend Testing

Pytest was used to test the backend logic on a separate temporary database. These tests verified that summary totals update correctly, transaction filtering returns the correct records for selected time ranges, category budget calculations use expense transactions only, and over budget logic becomes true when a new expense crosses a category budget. The tests also verified that categories without saved budgets do not break the logic and that category budget status still returns valid values in those cases.

## Manual Checking of Application Behavior

In addition to backend testing, the main user flows were checked manually in the frontend. Changing the selected time filter updated the transaction list and summary values correctly. Category budgets could be added and deleted, over budget alerts appeared after saving an expense that crossed a category limit, and the spending visualization view displayed filtered expense data correctly.

# Current Limitations

Although the application now supports filtering, category budgets, alerts, visualizations, and backend tests, there are still some limitations. The current testing work focuses mainly on backend logic, while frontend user interface testing is still manual. The project also runs locally for development and demonstration, so deployment and broader user testing are not included in the current scope.

Another limitation is that the category list is still predefined. The user can select from the existing categories, but category creation and category editing are not yet supported. In addition, the current visualization focuses mainly on category based expense distribution, so the analytics support is still limited to the chart types and views implemented in this review cycle.