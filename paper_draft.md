# Abstract

This project focuses on developing a Smart Expense Management Web Application that helps users track and understand their personal financial activities. Many individuals record expenses casually or depend on memory, which often leads to poor awareness of spending patterns. The purpose of this project is to build a structured system that not only records income and expenses but also provides meaningful financial insights.

The application is implemented using a full stack architecture with React for the frontend, FastAPI for the backend, and SQLite for data storage. Users can enter transactions including amount, category, date, and optional notes. The system stores this information persistently and calculates the available balance automatically. It also allows users to filter transactions by different time ranges such as today, this week, and this month to better analyze spending trends.

An important component of this project is the budget monitoring feature. Users can define spending limits, and the system evaluates recorded transactions against those limits. When spending approaches or exceeds the defined threshold, the application generates alerts. In addition, the system supports comparison of spending behavior across different periods to help users identify changes in financial patterns. Overall, this project aims to move beyond simple expense tracking and provide a smarter approach to financial awareness.

# Introduction

Managing personal finances is an essential part of daily life, yet many individuals do not use structured systems to track their spending. Without proper tracking, it becomes difficult to understand where money is being spent and whether financial goals are being met. While several commercial applications are available, they may include unnecessary complexity or features that are not suitable for individual users or students. This project aims to design and implement a simple yet effective Smart Expense Management Application.

The primary goal of this project is to create a web based system that allows users to record income and expenses and view their available balance in real time. Each transaction is stored with relevant details such as category, amount, note, and timestamp. Transactions are displayed in chronological order, with the most recent entries shown first. The system also supports filtering transactions by different time periods to allow users to evaluate short term and long term spending patterns.

Beyond basic tracking, this project introduces a budget alert mechanism. Users can define their own budget limits, and the system continuously checks spending against those limits. When spending reaches certain levels, the application provides warnings to encourage better financial decision making. The system also enables comparison of spending across months, helping users observe trends and identify areas where expenses have increased or decreased.

From a technical perspective, this project demonstrates the integration of frontend and backend technologies along with database management. It involves API development, relational data modeling, and user interface design. The overall objective is to build a structured and scalable expense management platform that supports both financial record keeping and intelligent budgeting assistance.

# Objective

The objective of this project is to design and build a full stack expense tracker web application that helps users record income and expenses in a consistent and structured way. The system should store transactions reliably and display them back to the user, along with summary totals such as total income, total expenses, and available balance.

Another objective is to support budgeting so users can compare their current month spending against a monthly limit. The application should calculate monthly spending using only expense transactions and clearly indicate when the user crosses the limit. The project also focuses on reliability by adding backend tests so important calculations and API behavior can be verified with repeatable test cases.