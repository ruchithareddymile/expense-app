# Where’d It Go?

Where’d It Go? Is a expense tracking web application built as part of my Master’s project. The goal of this project is to help users track their income and expenses and clearly see where their money is going.

This is the working prototype updated through Review Cycle 3.


## Project Overview

This application allows a user to:

- Add income or expense transactions  
- View total income  
- View total expenses  
- See available balance  
- View a list of recent transactions 
- Select a predefined category while adding a transaction  
- Set a monthly budget limit  
- See monthly budget status (spent this month, remaining, over budget)   


- Filter transactions by selected time ranges  
- Set monthly budgets for individual categories  
- Receive an over budget popup alert after saving an expense  
- View spending visualization by category  

The main focus for this phase was to build a clean and working full-stack application where the frontend and backend are properly connected.


## Technology Used

The project is built using a full-stack structure:

- Frontend: React (Vite)  
- Backend: FastAPI  
- Database: SQLite  

The frontend handles the user interface and form inputs.  
The backend handles API requests and stores data in the database.  
SQLite is used for simple and lightweight data storage.


## Features Implemented

### Review Cycle 1


### App Layout
- App title and subheading  
- Greeting with current date  
- Clean and simple UI  

### Financial Summary
- Available balance  
- Total income  
- Total expenses  

The balance updates automatically whenever a new transaction is added.

### Add Transaction
Users can:
- Select income or expense  
- Enter amount  
- Enter category  
- Add an optional note  

After saving, the data is stored in the database and the screen updates.

### Transaction History
- Displays recent transactions  
- Shows category, date, note, and amount  
- Income appears in green  
- Expenses appear in red  

### Review Cycle 2

- Summary totals card (available balance, total income, total expenses)
- Predefined category dropdown
- Monthly budget feature (global monthly limit)
- Monthly budget status (spent this month, remaining, over budget)
- Backend tests using pytest

### Review Cycle 3

- Time based transaction filtering with all time, this month, last 3 months, last 6 months, and this year options
- Filtered summary totals based on the selected time range
- Category based monthly budgets for predefined categories
- Delete support for saved category budgets
- Over budget popup alert after saving an expense that crosses a category budget
- Spending visualization page for filtered expense data
- Navigation links for moving between sections and the visualization page
- Additional backend tests for filtering, category budget logic, and over budget behavior



## Backend Functionality

The backend provides the following API endpoints:

- GET /transactions → Returns all transactions  
- POST /transactions → Adds a new transaction  
- GET /summary → Returns total income, total expenses, and available balance
- GET /budget → Returns the saved monthly budget (or null if not set)
- POST /budget → Saves the monthly budget
- GET /budget/status → Returns monthly spending and budget status
- GET /category-budgets → Returns category budget status for predefined categories
- POST /category-budgets → Saves or updates a category budget
- DELETE /category-budgets/{category_name} → Deletes a saved category budget
- GET /transactions?time_filter=... → Returns transactions for the selected time range
- GET /summary?time_filter=... → Returns filtered summary totals

The database is automatically initialized when the server starts.

Basic error handling was added to improve stability.



## How to Run the Application

### 1. Run the Backend

Go to the backend folder:

```
cd backend
```

Create and activate virtual environment (Mac):

```
python3 -m venv venv
source venv/bin/activate
```

Install dependencies:

```
pip install -r requirements.txt
```

Start the server:

```
python -m uvicorn main:app --reload
```

The backend will run at:

```
http://127.0.0.1:8000
```

### 2. Run the Frontend

Open a new terminal and go to the frontend folder:

```
cd frontend
```

Install dependencies:

```
npm install
```
This project also uses Recharts for the spending visualization feature.

Start the development server:

```
npm run dev
```

The frontend will run at:

```
http://localhost:5173
```

### 3.Running Backend Tests

From the backend folder:

```
cd backend
pytest -q
```


## Current Status

At the end of Review Cycle 1:

- The application is fully working.  
- Users can add transactions.  
- The balance updates correctly.  
- The frontend and backend are successfully integrated.  
- Code has been cleaned and basic refactoring has been done.  

At the end of Review Cycle 2:
- Users can select predefined categories while adding a transaction.  
- Users can set a monthly budget and see current month budget status.  
- Backend tests pass for summary totals and budget logic.  


At the end of Review Cycle 3:
- Users can filter transactions and summary values by selected time ranges.
- Users can save and delete monthly budgets for predefined categories.
- The system shows an over budget popup alert after saving an expense that crosses a category budget.
- Users can view spending visualization for filtered expense data.
- Backend tests cover key Review Cycle 3 filtering and budgeting logic.

This project now includes the main Review Cycle 3 features and serves as the foundation for future improvements such as authentication and additional analytics.