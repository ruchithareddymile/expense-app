# Project Outline

## Project Title  
**Smart Expense Management Web Application with Budget Monitoring**


## 1. Introduction

In this project, I am investigating how to design and build a structured expense tracking web application that helps users record income and expenses in one place. I want to understand how a frontend, backend, and database connect in a full stack system so transactions are stored correctly, retrieved reliably, and shown back to the user.

The overall goal is to go beyond only saving expenses and also support better financial awareness. The app will show totals like total income, total expenses, and available balance, and it will include monthly budgeting so users can compare current month spending with a limit.

## 2. Objectives

The main objective of this project is to build a working expense tracker that can store transactions and give useful financial totals to the user. The system should support adding income and expenses, saving them in a database, and showing summary values like total income, total expenses, and available balance.

The system should also support categories so the user can select a predefined category while adding a transaction, like Food, Groceries, Rent, and Utilities. This helps keep the data consistent and makes it easier to understand spending patterns later.

As the project continues, I plan to improve the app with features like time based filtering, category based monthly budgets, and alerts when spending reaches or exceeds the budget set by the user. I will also keep improving validation and testing so the application becomes more reliable and closer to a quality web application by the end of the remaining review cycles.

## 3. Approach

I am building this project in review cycles and each cycle will have a small milestone. I will follow the GitHub workflow for each task by creating an issue, working on a separate branch, making incremental commits, opening a pull request, and then merging after review.

For the technical approach, the frontend is built using React and the backend is built using FastAPI. SQLite is used to store transactions and budget data, and the frontend talks to the backend through REST API endpoints. In Review Cycle 1, I built the base prototype for adding and listing transactions with database storage. In Review Cycle 2, I added summary totals, predefined categories, a monthly budget feature, and backend tests to prove the calculations work.

In Review Cycle 3, I plan to add time based filtering, category based budget alerts and spending visualizations so the user can view their spending patterns more easily. In Review Cycle 4, I plan to improve validation, improve usability, polish the UI, and complete final documentation and testing.

## 4. Expected Results

At the end of this project, I expect to have a working and complete expense tracker web application that can record income and expenses, store them in a database, and display them back to the user reliably. The system will produce clear summary totals such as total income, total expenses, and available balance, so the user can quickly understand their overall financial state.

I also expect the application to support budgeting and insights features that improve decision making. This includes monthly budget monitoring with alerts when spending reaches or exceeds the limit, time based filtering to view transactions for different ranges, and spending visualizations to help users understand where their money goes across categories. Overall, the final result will demonstrate full stack development with clean API integration, consistent data storage, and a usable interface that can be extended further.

## 5. Evaluation

I will evaluate the project by checking that the application works correctly end to end, from saving transactions to showing results in the UI. The main checks are that transactions are stored and retrieved reliably from the database, and that calculations like total income, total expenses, available balance, and monthly spending totals are correct.

I will also evaluate the budgeting and insights features based on expected behavior. This includes confirming that budget alerts trigger when spending reaches or exceeds a limit, that time based filters return the correct transactions, and that visualizations match the stored data. For validation, I will use automated backend tests using pytest and manual testing through the UI with different inputs like large values, invalid values, and empty state cases.