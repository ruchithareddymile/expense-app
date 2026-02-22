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


