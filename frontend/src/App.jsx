import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { CATEGORIES } from './constants'
import CategoryBudgetsSection from './components/CategoryBudgetsSection'
import MonthlyBudgetSection from './components/MonthlyBudgetSection'
import SpendingVisualization from './components/SpendingVisualization'
import SummarySection from './components/SummarySection'
import TransactionForm from './components/TransactionForm'
import TransactionsSection from './components/TransactionsSection'
import {
  createTransaction,
  deleteCategoryBudget,
  fetchBudget,
  fetchBudgetStatus,
  fetchCategoryBudgets,
  fetchSummary,
  fetchTransactions,
  saveBudget,
  saveCategoryBudget,
  uploadReceipt,
} from './api'




function App() {
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('Other')
  const [note, setNote] = useState('')
  const [receiptFile, setReceiptFile] = useState(null)
  const [timeFilter, setTimeFilter] = useState('all_time')

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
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
      const payload = {
        amount: Number(amount),
        category: category.trim(),
        type,
        note: note.trim() ? note.trim() : null,
      }

      const data = await createTransaction(payload)
      const savedTransaction = data?.transaction ?? null
      const budgetAlert = data?.budget_alert ?? null

      if (receiptFile && savedTransaction?.id) {
        await uploadReceipt(savedTransaction.id, receiptFile)
      }

      // Clear the form and refresh the list from the database
      setAmount('')
      setCategory('Other')
      setNote('')
      setReceiptFile(null)
      await loadTransactions(timeFilter)
      await loadSummary(timeFilter)
      await loadBudgetStatus()
      await loadCategoryBudgets()
      setActiveView('home')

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

  const savedCategoryBudgets = categoryBudgets.filter(
    (item) => item.monthly_limit !== null && item.monthly_limit !== undefined
  )

  const availableBudgetCategories = CATEGORIES.filter(
    (categoryName) =>
      !savedCategoryBudgets.some((item) => item.category === categoryName)
  )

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

  const dashboardCards = [
    {
      icon: '📄',
      title: 'Transactions',
      subtitle: 'View and filter transactions',
      view: 'transactions',
      className: 'dashboard-card-transactions',
    },
    {
      icon: '📊',
      title: 'Stats',
      subtitle: 'Spending visualization',
      view: 'visualization',
      className: 'dashboard-card-stats',
    },
    {
      icon: '🎯',
      title: 'Budgets',
      subtitle: 'Monthly and category budgets',
      view: 'budgets',
      className: 'dashboard-card-budgets',
    },
    {
      icon: '🧾',
      title: 'Add Transaction',
      subtitle: 'Add income or expense',
      view: 'add',
      className: 'dashboard-card-add',
    },
  ]

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-brand">
          <h1 className="app-title">Where’d-it-go?</h1>
          <p className="app-subtitle">A Simple Income and Expense Tracker</p>
        </div>
        {activeView !== 'home' ? (
          <button
            type="button"
            className="dashboard-return-button"
            onClick={() => setActiveView('home')}
          >
            ← Dashboard
          </button>
        ) : null}
      </header>

      <main className="app-main">
        {error ? <div className="error-message">{error}</div> : null}

        {activeView === 'home' ? (
          <div className="dashboard-view">
            <div className="dashboard-greeting">
              <h2>Hello 👋</h2>
              <p className="dashboard-date">{currentDate}</p>
            </div>

            <SummarySection summary={summary} />

            <div className="dashboard-grid">
              {dashboardCards.map((card) => (
                <button
                  key={card.view}
                  type="button"
                  className={`dashboard-card ${card.className}`}
                  onClick={() => setActiveView(card.view)}
                >
                  <span className="dashboard-card-icon">{card.icon}</span>
                  <span className="dashboard-card-content">
                    <span className="dashboard-card-title">{card.title}</span>
                    <span className="dashboard-card-description">{card.subtitle}</span>
                  </span>
                </button>
              ))}
            </div>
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
        ) : activeView === 'add' ? (
          <div className="page-view">
            <h2 className="page-header">Add Transaction</h2>
            <TransactionForm
              amount={amount}
              category={category}
              categories={CATEGORIES}
              handleSubmit={handleSubmit}
              isFormValid={isFormValid}
              note={note}
              receiptFile={receiptFile}
              saving={saving}
              setAmount={setAmount}
              setCategory={setCategory}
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

      <button
        type="button"
        aria-label="Add transaction"
        className="floating-add-button"
        onClick={() => setActiveView('add')}
      >
        +
      </button>
    </div>
  )
}

export default App
