import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { clearSession, getSession } from './auth'
import AskMoney from './components/AskMoney'
import LoginScreen from './components/LoginScreen'
import { CATEGORIES } from './constants'
import CategoryBudgetsSection from './components/CategoryBudgetsSection'
import MonthlyBudgetSection from './components/MonthlyBudgetSection'
import SpendingVisualization from './components/SpendingVisualization'
import TransactionForm from './components/TransactionForm'
import TransactionsSection from './components/TransactionsSection'
import {
  createTransaction,
  deleteCategoryBudget,
  deleteTransaction,
  fetchBudget,
  fetchBudgetStatus,
  fetchCategoryBudgets,
  fetchSummary,
  fetchTransactions,
  saveBudget,
  saveCategoryBudget,
  uploadReceipt,
} from './api'

const primaryNavigationItems = [
  { label: 'Home', icon: 'home', view: 'home' },
  { label: 'Transactions', icon: 'transactions', view: 'transactions' },
  { label: 'Add', icon: 'add', view: 'add', isAdd: true },
  { label: 'Budgets', icon: 'budgets', view: 'budgets' },
  { label: 'Ask', icon: 'ask', view: 'ask' },
  { label: 'Stats', icon: 'stats', view: 'visualization' },
]

function OutlineIcon({ name }) {
  const paths = {
    home: (
      <>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5M9 21v-7h6v7" />
      </>
    ),
    transactions: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </>
    ),
    add: <path d="M12 5v14M5 12h14" />,
    budgets: (
      <>
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="3" />
        <path d="m14.2 9.8 5-5" />
      </>
    ),
    ask: (
      <>
        <path d="M4 5h16v11H9l-5 4V5Z" />
        <path d="M8.5 10h7" />
      </>
    ),
    stats: (
      <>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </>
    ),
    receipt: (
      <>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </>
    ),
  }

  return (
    <svg
      className="outline-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

function PrimaryNavigation({ activeView, onNavigate }) {
  return (
    <nav className="primary-navigation" aria-label="Primary navigation">
      <div className="primary-navigation-list">
        {primaryNavigationItems.map((item) => {
          const isActive = activeView === item.view

          return (
            <button
              key={item.view}
              type="button"
              className={`primary-navigation-item${item.isAdd ? ' primary-navigation-add' : ''}${
                isActive ? ' primary-navigation-item-active' : ''
              }`}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onNavigate(item.view)}
            >
              <span className="primary-navigation-icon" aria-hidden="true">
                <OutlineIcon name={item.icon} />
              </span>
              <span className="primary-navigation-label">{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

function formatCurrency(value) {
  const numericValue = Number(value)
  const amount = Number.isFinite(numericValue) ? numericValue : 0
  return amount < 0
    ? `-${currencyFormatter.format(Math.abs(amount))}`
    : currencyFormatter.format(amount)
}

function HomeSummaryCard({ summary }) {
  const incomeValue = Number(summary.income_total)
  const expenseValue = Number(summary.expense_total)
  const balanceValue = Number(summary.balance)
  const income = Number.isFinite(incomeValue) ? Math.max(0, incomeValue) : 0
  const expenses = Number.isFinite(expenseValue) ? Math.max(0, expenseValue) : 0
  const balance = Number.isFinite(balanceValue) ? balanceValue : 0
  const totalActivity = income + expenses
  const hasNoActivity = income === 0 && expenses === 0
  const hasNoIncome = income === 0 && expenses > 0
  const isOverIncome = income > 0 && expenses > income
  const rawSpentPercentage = income > 0 ? (expenses / income) * 100 : hasNoIncome ? 100 : 0
  const donutSpentShare = Math.min(100, Math.max(0, Math.round(rawSpentPercentage)))
  const donutRemainingShare = 100 - donutSpentShare
  const overAmount = Math.max(0, expenses - income)
  const overPercentage = isOverIncome
    ? Math.max(0, Math.round((overAmount / income) * 100))
    : 0

  let donutLabel = `${donutSpentShare}% spent and ${donutRemainingShare}% remaining`
  let statusMessage = `You’ve spent ${donutSpentShare}% of your income this month.`

  if (hasNoActivity) {
    donutLabel = '0% spent. No activity'
    statusMessage = 'No transactions recorded yet.'
  } else if (hasNoIncome) {
    donutLabel = '100% spent. No income'
    statusMessage = `You spent ${formatCurrency(expenses)} with no recorded income.`
  } else if (isOverIncome) {
    donutLabel = `100% spent and ${overPercentage}% over income`
    statusMessage = `You spent ${formatCurrency(overAmount)} more than your income.`
  }

  return (
    <section className="home-summary-card">
      <div className="home-summary-values">
        <div className="home-summary-balance-label">Available Balance</div>
        <div className="home-summary-balance-value">{formatCurrency(balance)}</div>
        <div className="home-summary-totals">
          <div>
            <span>Total Income</span>
            <strong className="home-income-value">{formatCurrency(income)}</strong>
          </div>
          <div>
            <span>Total Expenses</span>
            <strong className="home-expense-value">{formatCurrency(expenses)}</strong>
          </div>
        </div>
      </div>

      <div className="home-summary-chart">
        <div className="home-donut" role="img" aria-label={donutLabel}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle className="home-donut-track" cx="50" cy="50" r="42" pathLength="100" />
            {totalActivity > 0 ? (
              <>
                <circle
                  className="home-donut-income"
                  cx="50"
                  cy="50"
                  r="42"
                  pathLength="100"
                  strokeDasharray={`${donutRemainingShare} ${100 - donutRemainingShare}`}
                />
                <circle
                  className="home-donut-expense"
                  cx="50"
                  cy="50"
                  r="42"
                  pathLength="100"
                  strokeDasharray={`${donutSpentShare} ${100 - donutSpentShare}`}
                  strokeDashoffset={-donutRemainingShare}
                />
              </>
            ) : null}
          </svg>
          <div className="home-donut-center">
            <strong>{donutSpentShare}%</strong>
            <span>Spent</span>
          </div>
        </div>
        <div className="home-donut-status">
          <span className={`home-donut-status-pill ${
            hasNoActivity
              ? 'home-donut-status-neutral'
              : hasNoIncome || isOverIncome
                ? 'home-donut-status-danger'
                : 'home-donut-status-success'
          }`}>
            {hasNoActivity
              ? 'No activity'
              : hasNoIncome
                ? 'No income'
                : isOverIncome
                  ? `${overPercentage}% over income`
                  : `${donutRemainingShare}% remaining`}
          </span>
        </div>
      </div>

      <div className="home-summary-status">
        <div className="home-summary-legend" aria-label="Chart legend">
          <div>
            <span className="home-legend-dot home-legend-income" />
            <span>Income</span>
          </div>
          <div>
            <span className="home-legend-dot home-legend-expense" />
            <span>Expenses</span>
          </div>
        </div>
        <div className={`home-summary-status-box ${
          expenses > income ? 'home-status-over' : ''
        }`}>
          {statusMessage}
        </div>
      </div>
    </section>
  )
}

function RecentTransactions({ items, onViewAll }) {
  const recentItems = items.slice(0, 3)

  return (
    <section className="home-recent-card">
      <div className="home-recent-header">
        <h2>Recent Transactions</h2>
        <button type="button" className="home-view-all-button" onClick={onViewAll}>
          View all
        </button>
      </div>

      <div className="home-recent-list">
        {recentItems.length === 0 ? (
          <div className="home-recent-empty">No transactions yet.</div>
        ) : recentItems.map((transaction) => {
          const isIncome = transaction.type === 'income'

          return (
            <div className="home-recent-item" key={transaction.id}>
              <span className="home-recent-icon" aria-hidden="true">
                <OutlineIcon name="receipt" />
              </span>
              <div className="home-recent-details">
                <strong>{transaction.category}</strong>
                {transaction.note ? <span className="home-recent-note">{transaction.note}</span> : null}
                <span className="home-recent-date">{transaction.created_at?.split('T')[0]}</span>
              </div>
              <strong className={isIncome ? 'home-recent-income' : 'home-recent-expense'}>
                {isIncome ? '+' : '-'}{formatCurrency(Math.abs(Number(transaction.amount) || 0))}
              </strong>
            </div>
          )
        })}
      </div>
    </section>
  )
}


// Today's date as YYYY-MM-DD in the user's own timezone
function todayString() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function ExpenseApp({ email, isDemo, onLogout }) {
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayString())
  const [receiptFile, setReceiptFile] = useState(null)
  const [timeFilter, setTimeFilter] = useState('all_time')

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [slowLoad, setSlowLoad] = useState(false)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState({ income_total: 0, expense_total: 0, balance: 0 })
  const [monthlyLimit, setMonthlyLimit] = useState('')
  const [budgetStatus, setBudgetStatus] = useState({
    monthly_limit: null,
    spent_this_month: 0,
    remaining: null,
    over_budget: null,
  })
  const [categoryBudgets, setCategoryBudgets] = useState([])
  const [showAddCategoryBudget, setShowAddCategoryBudget] = useState(false)
  const [newBudgetCategory, setNewBudgetCategory] = useState('')
  const [newBudgetLimit, setNewBudgetLimit] = useState('')
  const [activeView, setActiveView] = useState('home')
  const [askMessages, setAskMessages] = useState([])
  const [returnView, setReturnView] = useState(null)
  const currentMonthName = new Date().toLocaleString('en-US', { month: 'long' })
  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  const isFormValid = useMemo(() => {
    const amt = Number(amount)
    return Number.isFinite(amt) && amt > 0 && category.trim().length > 0
  }, [amount, category])

  async function loadSummary(selectedFilter = timeFilter) {
    setError('')

    try {
      const data = await fetchSummary(selectedFilter)
      setSummary({
        income_total: Number(data.income_total) || 0,
        expense_total: Number(data.expense_total) || 0,
        balance: Number(data.balance) || 0,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load summary')
    }
  }

  async function loadBudget() {
    setError('')

    try {
      const data = await fetchBudget()

      if (data && data.monthly_limit !== null && data.monthly_limit !== undefined) {
        setMonthlyLimit(String(data.monthly_limit))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load budget')
    }
  }

  async function loadBudgetStatus() {
    setError('')

    try {
      const data = await fetchBudgetStatus()
      setBudgetStatus({
        monthly_limit: data.monthly_limit ?? null,
        spent_this_month: Number(data.spent_this_month) || 0,
        remaining: data.remaining ?? null,
        over_budget: data.over_budget ?? null,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load budget status')
    }
  }

  async function loadCategoryBudgets() {
    setError('')

    try {
      const data = await fetchCategoryBudgets()
      const items = Array.isArray(data.items) ? data.items : []
      setCategoryBudgets(items)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load category budgets')
    }
  }

  async function loadTransactions(selectedFilter = timeFilter) {
    setLoading(true)
    setError('')

    try {
      const data = await fetchTransactions(selectedFilter)
      setItems(Array.isArray(data.items) ? data.items : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load transactions')
    } finally {
      setLoading(false)
    }
  }

  // Free hosting sleeps when idle. If loading takes more than 2.5 seconds,
  // show a message so the page doesn't look broken.
  useEffect(() => {
    if (!loading) return
    const timer = setTimeout(() => setSlowLoad(true), 2500)
    return () => {
      clearTimeout(timer)
      setSlowLoad(false)
    }
  }, [loading])

  useEffect(() => {
    loadSummary(timeFilter)
    loadTransactions(timeFilter)
  }, [timeFilter])

  useEffect(() => {
    loadBudget()
    loadBudgetStatus()
    loadCategoryBudgets()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!isFormValid || saving) return

    setSaving(true)
    setError('')

    try {
      // If the typed category matches an existing one (ignoring case), reuse it
      // so "food" and "Food" don't become two categories.
      const typedCategory = category.trim()
      const matchedCategory =
        allCategories.find((c) => c.toLowerCase() === typedCategory.toLowerCase()) ||
        typedCategory

      const payload = {
        amount: Number(amount),
        category: matchedCategory,
        type,
        note: note.trim() ? note.trim() : null,
        // Only send the date when it is an earlier day. Today keeps the real time.
        ...(date && date < todayString() ? { date } : {}),
      }

      const data = await createTransaction(payload)
      const savedTransaction = data?.transaction ?? null
      const budgetAlert = data?.budget_alert ?? null

      // the demo does not keep receipts, but the scanner still works on them
      if (receiptFile && savedTransaction?.id && !isDemo) {
        await uploadReceipt(savedTransaction.id, receiptFile)
      }

      // Clear the form and refresh the list from the database
      setAmount('')
      setCategory('')
      setNote('')
      setDate(todayString())
      setReceiptFile(null)
      // Refresh everything at the same time instead of one after another
      await Promise.all([
        loadTransactions(timeFilter),
        loadSummary(timeFilter),
        loadBudgetStatus(),
        loadCategoryBudgets(),
      ])
      setActiveView(returnView || 'home')
      setReturnView(null)

      if (budgetAlert && budgetAlert.over_budget) {
        alert(
          `${budgetAlert.category} is over budget for this month. ` +
          `Spent: $${Number(budgetAlert.spent_this_month).toFixed(2)} / ` +
          `Limit: $${Number(budgetAlert.monthly_limit).toFixed(2)}`
        )
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save transaction')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteTransaction(transactionId) {
    setError('')

    try {
      await deleteTransaction(transactionId)
      // Refresh the list and the totals at the same time
      await Promise.all([
        loadTransactions(timeFilter),
        loadSummary(timeFilter),
        loadBudgetStatus(),
        loadCategoryBudgets(),
      ])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete transaction')
    }
  }

  async function handleSaveBudget(e) {
    e.preventDefault()

    const limitNum = Number(monthlyLimit)
    if (!Number.isFinite(limitNum) || limitNum <= 0) {
      setError('Monthly limit must be a number greater than 0')
      return
    }

    setError('')

    try {
      await saveBudget({ monthly_limit: limitNum })
      await loadBudget()
      await loadBudgetStatus()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save budget')
    }
  }

  async function handleSaveCategoryBudget(e) {
    e.preventDefault()

    const categoryName = newBudgetCategory.trim()
    const limitNum = Number(newBudgetLimit)

    if (!categoryName) {
      setError('Please select a category')
      return
    }

    if (!Number.isFinite(limitNum) || limitNum <= 0) {
      setError('Category budget must be a number greater than 0')
      return
    }

    setError('')

    try {
      await saveCategoryBudget({
        category: categoryName,
        monthly_limit: limitNum,
      })
      setNewBudgetCategory('')
      setNewBudgetLimit('')
      setShowAddCategoryBudget(false)
      await loadCategoryBudgets()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save category budget')
    }
  }

  async function handleDeleteCategoryBudget(categoryName) {
    setError('')

    try {
      await deleteCategoryBudget(categoryName)
      await loadCategoryBudgets()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete category budget')
    }
  }

  function navigateToView(view) {
    if (view === 'add') {
      if (activeView !== 'add') {
        setReturnView(activeView)
      }

      setActiveView('add')
      return
    }

    setActiveView(view)
  }

  const savedCategoryBudgets = categoryBudgets.filter(
    (item) => item.monthly_limit !== null && item.monthly_limit !== undefined
  )

  const availableBudgetCategories = CATEGORIES.filter(
    (categoryName) =>
      !savedCategoryBudgets.some((item) => item.category === categoryName)
  )

  // Default categories plus any custom ones already used in transactions
  const allCategories = useMemo(() => {
    const extra = []
    items.forEach((item) => {
      const name = (item.category || '').trim()
      if (
        name &&
        !CATEGORIES.some((c) => c.toLowerCase() === name.toLowerCase()) &&
        !extra.some((c) => c.toLowerCase() === name.toLowerCase())
      ) {
        extra.push(name)
      }
    })
    return [...CATEGORIES, ...extra.sort()]
  }, [items])

  const expenseChartData = useMemo(() => {
    const totals = {}

    items.forEach((item) => {
      if (item.type !== 'expense') return
      const categoryName = item.category || 'Other'
      totals[categoryName] = (totals[categoryName] || 0) + Number(item.amount || 0)
    })

    return Object.entries(totals)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [items])

  const totalChartAmount = expenseChartData.reduce((sum, item) => sum + item.value, 0)
  const topChartCategory = expenseChartData.length > 0 ? expenseChartData[0].name : '—'

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-brand">
          <h1 className="app-title">Where’d-it-go?</h1>
          <p className="app-subtitle">A Simple Income and Expense Tracker</p>
          <div className="app-user">
            <span>{isDemo ? 'Demo account' : email}</span>
            <button type="button" onClick={onLogout}>
              {isDemo ? 'Leave demo' : 'Log out'}
            </button>
          </div>
        </div>
      </header>

      {isDemo ? (
        <div className="demo-banner">
          You are trying the demo with sample data. It is deleted after a day and receipts are not
          saved.{' '}
          <button type="button" className="auth-switch" onClick={onLogout}>
            Create your own account
          </button>
        </div>
      ) : null}

      <PrimaryNavigation activeView={activeView} onNavigate={navigateToView} />

      <main className="app-main">
        {slowLoad ? (
          <div className="server-banner">
            Waking up the server. The free hosting sleeps when idle, so the first load can take up to a minute.
          </div>
        ) : null}
        {error ? <div className="error-message">{error}</div> : null}

        {activeView === 'home' ? (
          <div className="dashboard-view">
            <div className="dashboard-greeting">
              <h2>Hello 👋</h2>
              <p className="dashboard-date">{currentDate}</p>
            </div>

            <HomeSummaryCard summary={summary} />
            <RecentTransactions
              items={items}
              onViewAll={() => navigateToView('transactions')}
            />
          </div>
        ) : activeView === 'transactions' ? (
          <div className="page-view">
            <h2 className="page-header">Transactions</h2>
            <TransactionsSection
              items={items}
              loading={loading}
              loadBudgetStatus={loadBudgetStatus}
              loadSummary={loadSummary}
              loadTransactions={loadTransactions}
              onDeleteTransaction={handleDeleteTransaction}
              setTimeFilter={setTimeFilter}
              timeFilter={timeFilter}
            />
          </div>
        ) : activeView === 'budgets' ? (
          <div className="page-view">
            <h2 className="page-header">Budgets</h2>
            <MonthlyBudgetSection
              budgetStatus={budgetStatus}
              currentMonthName={currentMonthName}
              handleSaveBudget={handleSaveBudget}
              monthlyLimit={monthlyLimit}
              setMonthlyLimit={setMonthlyLimit}
            />
            <CategoryBudgetsSection
              availableBudgetCategories={availableBudgetCategories}
              handleDeleteCategoryBudget={handleDeleteCategoryBudget}
              handleSaveCategoryBudget={handleSaveCategoryBudget}
              newBudgetCategory={newBudgetCategory}
              newBudgetLimit={newBudgetLimit}
              savedCategoryBudgets={savedCategoryBudgets}
              setNewBudgetCategory={setNewBudgetCategory}
              setNewBudgetLimit={setNewBudgetLimit}
              setShowAddCategoryBudget={setShowAddCategoryBudget}
              showAddCategoryBudget={showAddCategoryBudget}
            />
          </div>
        ) : activeView === 'ask' ? (
          <div className="page-view">
            <h2 className="page-header">Ask your money</h2>
            <AskMoney messages={askMessages} setMessages={setAskMessages} />
          </div>
        ) : activeView === 'add' ? (
          <div className="page-view">
            <h2 className="page-header">Add Transaction</h2>
            <TransactionForm
              amount={amount}
              category={category}
              categories={allCategories}
              handleSubmit={handleSubmit}
              isDemo={isDemo}
              isFormValid={isFormValid}
              date={date}
              note={note}
              receiptFile={receiptFile}
              saving={saving}
              setAmount={setAmount}
              setCategory={setCategory}
              setDate={setDate}
              setNote={setNote}
              setReceiptFile={setReceiptFile}
              setType={setType}
              type={type}
            />
          </div>
        ) : (
          <div className="page-view">
            <h2 className="page-header">Stats</h2>
            <SpendingVisualization
              expenseChartData={expenseChartData}
              setActiveView={setActiveView}
              topChartCategory={topChartCategory}
              totalChartAmount={totalChartAmount}
            />
          </div>
        )}
      </main>
    </div>
  )
}

// Shows the login screen until someone is logged in, then the app itself.
function App() {
  const [session, setSession] = useState(() => getSession())
  const [notice, setNotice] = useState('')

  // api.js sends this when the server says the login is no longer good
  useEffect(() => {
    function handleExpired() {
      setSession(null)
      setNotice('Your login expired. Please log in again.')
    }
    window.addEventListener('session-expired', handleExpired)
    return () => window.removeEventListener('session-expired', handleExpired)
  }, [])

  function handleLogout() {
    clearSession()
    setNotice('')
    setSession(null)
  }

  if (!session) {
    return <LoginScreen notice={notice} onLoggedIn={setSession} />
  }

  // the key starts the app fresh when a different person logs in
  return (
    <ExpenseApp
      key={session.email}
      email={session.email}
      isDemo={Boolean(session.demo)}
      onLogout={handleLogout}
    />
  )
}

export default App
