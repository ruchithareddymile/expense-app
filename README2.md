# Where’d It Go?

Where’d It Go? Is a expense tracking web application built as part of my Master’s project. The goal of this project is to help users track their income and expenses and clearly see where their money is going.

This is the working prototype completed for Review Cycle 1.


## Project Overview

This application allows a user to:

- Add income or expense transactions  
- View total income  
- View total expenses  
- See available balance  
- View a list of recent transactions  

The main focus for this phase was to build a clean and working full-stack application where the frontend and backend are properly connected.


## Technology Used

The project is built using a full-stack structure:

- Frontend: React (Vite)  
- Backend: FastAPI  
- Database: SQLite  

The frontend handles the user interface and form inputs.  
The backend handles API requests and stores data in the database.  
SQLite is used for simple and lightweight data storage.


## Features Implemented in Review 1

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



## Backend Functionality

The backend provides the following API endpoints:

- GET /transactions → Returns all transactions  
- POST /transactions → Adds a new transaction  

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
python -m uvicorn app.main:app --reload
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

Start the development server:

```
npm run dev
```

The frontend will run at:

```
http://localhost:5173
```


## Current Status

At the end of Review Cycle 1:

- The application is fully working.  
- Users can add transactions.  
- The balance updates correctly.  
- The frontend and backend are successfully integrated.  
- Code has been cleaned and basic refactoring has been done.  

This serves as the foundation for future features like budgeting, visualizations, alerts, and authentication.