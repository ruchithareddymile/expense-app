import { useEffect, useMemo, useState } from 'react'
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import './App.css'


const CATEGORIES = [
  'Food',
  'Groceries',
  'Rent',
  'Internet',
  'Utilities',
  'Transport',
  'Shopping',
  'Health',
  'Entertainment',
  'Other',
]
const API_BASE = 'http://127.0.0.1:8000'
const CHART_COLORS = ['#22c55e', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#14b8a6', '#f97316', '#ec4899']

function App() {
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('Other')
  const [note, setNote] = useState('')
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

  const isFormValid = useMemo(() => {
    const amt = Number(amount)
    return Number.isFinite(amt) && amt > 0 && category.trim().length > 0
  }, [amount, category])

  async function loadSummary(selectedFilter = timeFilter) {
    setError('')

    try {
      const res = await fetch(`${API_BASE}/summary?time_filter=${selectedFilter}`)
      if (!res.ok) {
        throw new Error(`GET /summary failed (${res.status})`)
      }
      const data = await res.json()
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
      const res = await fetch(`${API_BASE}/budget`)
      if (!res.ok) {
        throw new Error(`GET /budget failed (${res.status})`)
      }
      const data = await res.json()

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
      const res = await fetch(`${API_BASE}/budget/status`)
      if (!res.ok) {
        throw new Error(`GET /budget/status failed (${res.status})`)
      }
      const data = await res.json()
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
      const res = await fetch(`${API_BASE}/category-budgets`)
      if (!res.ok) {
        throw new Error(`GET /category-budgets failed (${res.status})`)
      }

      const data = await res.json()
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
      const res = await fetch(`${API_BASE}/transactions?time_filter=${selectedFilter}`)
      if (!res.ok) {
        throw new Error(`GET /transactions failed (${res.status})`)
      }
      const data = await res.json()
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

      const res = await fetch(`${API_BASE}/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const text = await res.text()
        throw new Error(`POST /transactions failed (${res.status}): ${text}`)
      }

      const data = await res.json()
      const budgetAlert = data?.budget_alert ?? null

      // Clear the form and refresh the list from the database
      setAmount('')
      setCategory('Other')
      setNote('')
      await loadTransactions(timeFilter)
      await loadSummary(timeFilter)
      await loadBudgetStatus()
      await loadCategoryBudgets()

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
      const res = await fetch(`${API_BASE}/budget`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthly_limit: limitNum }),
      })

      if (!res.ok) {
        const text = await res.text()
        throw new Error(`POST /budget failed (${res.status}): ${text}`)
      }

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
      const res = await fetch(`${API_BASE}/category-budgets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: categoryName,
          monthly_limit: limitNum,
        }),
      })

      if (!res.ok) {
        const text = await res.text()
        throw new Error(`POST /category-budgets failed (${res.status}): ${text}`)
      }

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
      const res = await fetch(
        `${API_BASE}/category-budgets/${encodeURIComponent(categoryName)}`,
        {
          method: 'DELETE',
        }
      )

      if (!res.ok) {
        const text = await res.text()
        throw new Error(`DELETE /category-budgets failed (${res.status}): ${text}`)
      }

      await loadCategoryBudgets()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete category budget')
    }
  }

  function goToSection(sectionId) {
    setActiveView('home')

    requestAnimationFrame(() => {
      const element = document.getElementById(sectionId)
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    })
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

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: 24 }}>
      <h1 style={{ marginBottom: 8 }}>Expense Tracker</h1>
      <p style={{ marginTop: 0, opacity: 0.8 }}>
        Track income and expenses
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, alignItems: 'center' }}>
        <a
          href="#monthly-budget-section"
          onClick={(e) => {
            e.preventDefault()
            goToSection('monthly-budget-section')
          }}
          style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
        >
          Monthly Budget
        </a>
        <span style={{ color: '#94a3b8', fontSize: 14 }}>|</span>
        <a
          href="#category-budget-section"
          onClick={(e) => {
            e.preventDefault()
            goToSection('category-budget-section')
          }}
          style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
        >
          Category Budget
        </a>
        <span style={{ color: '#94a3b8', fontSize: 14 }}>|</span>
        <a
          href="#add-expense-section"
          onClick={(e) => {
            e.preventDefault()
            goToSection('add-expense-section')
          }}
          style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
        >
          Add Expense
        </a>
        <span style={{ color: '#94a3b8', fontSize: 14 }}>|</span>
        <a
          href="#transactions-section"
          onClick={(e) => {
            e.preventDefault()
            goToSection('transactions-section')
          }}
          style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
        >
          Transactions
        </a>
        <span style={{ color: '#94a3b8', fontSize: 14 }}>|</span>
        <a
          href="#spending-visualization"
          onClick={(e) => {
            e.preventDefault()
            setActiveView('visualization')
          }}
          style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
        >
          Spending Visualization
        </a>
      </div>
      {activeView === 'home' ? (
        <>

      {/* Summary (layout only for now) */}
      <div className="summaryCard">
        <div className="summaryHeader">
          <div className="summaryLabel">Available Balance</div>
          <div className="summaryValue">${summary.balance.toFixed(2)}</div>
        </div>

        <div className="summaryGrid">
          <div className="summaryMiniCard">
            <div className="summaryMiniLabel">Total Income</div>
            <div className="summaryMiniValue">${summary.income_total.toFixed(2)}</div>
          </div>

          <div className="summaryMiniCard">
            <div className="summaryMiniLabel">Total Expenses</div>
            <div className="summaryMiniValue">${summary.expense_total.toFixed(2)}</div>
          </div>
        </div>

      </div>

      {/* Monthly Budget (UI only for now) */}
      <div
        id="monthly-budget-section"
        style={{
          marginTop: 16,
          border: '1px solid #ddd',
          borderRadius: 12,
          padding: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Monthly Budget</h2>
          <div style={{ fontSize: 12, opacity: 0.75 }}>{currentMonthName}</div>
        </div>

        <form onSubmit={handleSaveBudget} style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
          <input
            value={monthlyLimit}
            onChange={(e) => setMonthlyLimit(e.target.value)}
            inputMode="decimal"
            placeholder="Set monthly limit, e.g., 300"
            style={{ flex: '1 1 220px' }}
          />
          <button type="submit" disabled={!monthlyLimit.trim()}>
            Save budget
          </button>
        </form>

        <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 10 }}>
            <div style={{ fontSize: 12, opacity: 0.75 }}>Budget limit</div>
            <div style={{ fontWeight: 700, marginTop: 4 }}>
              {budgetStatus.monthly_limit === null ? 'Not set' : `$${Number(budgetStatus.monthly_limit).toFixed(2)}`}
            </div>
          </div>

          <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 10 }}>
            <div style={{ fontSize: 12, opacity: 0.75 }}>Spent this month</div>
            <div style={{ fontWeight: 700, marginTop: 4 }}>${Number(budgetStatus.spent_this_month).toFixed(2)}</div>
          </div>

          <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 10 }}>
            <div style={{ fontSize: 12, opacity: 0.75 }}>Remaining</div>
            <div style={{ fontWeight: 700, marginTop: 4 }}>
              {budgetStatus.remaining === null ? '—' : `$${Number(budgetStatus.remaining).toFixed(2)}`}
            </div>
          </div>

          <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 10 }}>
            <div style={{ fontSize: 12, opacity: 0.75 }}>Status</div>
            <div style={{ fontWeight: 700, marginTop: 4 }}>
              {budgetStatus.over_budget === null ? '—' : budgetStatus.over_budget ? 'Over budget' : 'On track'}
            </div>
          </div>
        </div>
      </div>

      <div
        id="category-budget-section"
        style={{
          marginTop: 16,
          border: '1px solid #ddd',
          borderRadius: 12,
          padding: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Category Budgets</h2>
          <button
            type="button"
            onClick={() => setShowAddCategoryBudget((prev) => !prev)}
            disabled={availableBudgetCategories.length === 0}
          >
            {showAddCategoryBudget ? 'Close' : 'Add'}
          </button>
        </div>

        <div style={{ marginTop: 12, display: 'grid', gap: 12 }}>
          {savedCategoryBudgets.length === 0 ? (
            <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 12 }}>
              No category budgets added yet.
            </div>
          ) : (
            savedCategoryBudgets.map((item) => (
              <div
                key={item.category}
                style={{
                  border: '1px solid #eee',
                  borderRadius: 10,
                  padding: 12,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: 18 }}>{item.category}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        padding: '6px 14px',
                        borderRadius: 999,
                        fontWeight: 700,
                        background: item.over_budget ? '#fee2e2' : '#dcfce7',
                        color: item.over_budget ? '#b91c1c' : '#166534',
                      }}
                    >
                      {item.over_budget ? 'Over' : 'OK'}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategoryBudget(item.category)}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: 14, opacity: 0.8, display: 'grid', gap: 4 }}>
                  <div>
                    Spent ${Number(item.spent_this_month).toFixed(2)} / ${Number(item.monthly_limit).toFixed(2)}
                  </div>
                  <div style={{ fontWeight: 600, color: item.over_budget ? '#b91c1c' : '#166534' }}>
                    {item.over_budget
                      ? `Over by $${Math.abs(Number(item.remaining ?? 0)).toFixed(2)}`
                      : `Remaining $${Number(item.remaining ?? 0).toFixed(2)}`}
                  </div>
                </div>

                <div
                  style={{
                    height: 14,
                    borderRadius: 999,
                    background: '#e5e7eb',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min(
                        (Number(item.spent_this_month) / Number(item.monthly_limit || 1)) * 100,
                        100
                      )}%`,
                      background: item.over_budget ? '#ef4444' : '#22c55e',
                    }}
                  />
                </div>
              </div>
            ))
          )}

          {showAddCategoryBudget ? (
            <form
              onSubmit={handleSaveCategoryBudget}
              style={{
                border: '1px solid #eee',
                borderRadius: 10,
                padding: 12,
                display: 'grid',
                gap: 12,
              }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 12,
                }}
              >
                <label style={{ display: 'grid', gap: 6 }}>
                  <span>Category</span>
                  <select value={newBudgetCategory} onChange={(e) => setNewBudgetCategory(e.target.value)}>
                    <option value="">Select</option>
                    {availableBudgetCategories.map((categoryName) => (
                      <option key={categoryName} value={categoryName}>
                        {categoryName}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: 6 }}>
                  <span>Monthly Limit</span>
                  <input
                    value={newBudgetLimit}
                    onChange={(e) => setNewBudgetLimit(e.target.value)}
                    inputMode="decimal"
                    placeholder="Enter monthly limit"
                  />
                </label>
              </div>

              <div>
                <button type="submit">Save</button>
              </div>
            </form>
          ) : null}
        </div>
      </div>

      <div
        id="add-expense-section"
        style={{
          marginTop: 16,
          border: '1px solid #ddd',
          borderRadius: 12,
          padding: 12,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 18 }}>Add Expense</h2>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12, marginTop: 12 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            Type
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </label>

          <label style={{ display: 'grid', gap: 6 }}>
            Amount
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="decimal"
              placeholder="e.g., 25.50"
            />
          </label>

          <label style={{ display: 'grid', gap: 6 }}>
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: 'grid', gap: 6 }}>
            Note (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g., Walmart" />
          </label>

          <button type="submit" disabled={!isFormValid || saving}>
            {saving ? 'Saving…' : 'Save transaction'}
          </button>
        </form>
      </div>

      {error ? (
        <div style={{ marginTop: 12, padding: 12, border: '1px solid #ddd', borderRadius: 8 }}>
          {error}
        </div>
      ) : null}

      <div
        id="transactions-section"
        style={{
          marginTop: 16,
          border: '1px solid #ddd',
          borderRadius: 12,
          padding: 12,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18 }}>Transactions</h2>

          <div style={{ display: 'flex', alignItems: 'end', gap: 10, flexWrap: 'wrap' }}>
            <label style={{ display: 'grid', gap: 6, minWidth: 180 }}>
              <span style={{ fontSize: 12, opacity: 0.75 }}>Time Filter</span>
              <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)}>
                <option value="all_time">All Time</option>
                <option value="this_month">This Month</option>
                <option value="last_3_months">Last 3 Months</option>
                <option value="last_6_months">Last 6 Months</option>
                <option value="this_year">This Year</option>
              </select>
            </label>

            <button
              type="button"
              onClick={async () => {
                await loadSummary(timeFilter)
                await loadBudgetStatus()
                await loadTransactions(timeFilter)
              }}
              disabled={loading}
            >
              {loading ? 'Loading…' : 'Refresh'}
            </button>
          </div>
        </div>

        <div
          style={{
            marginTop: 12,
            border: '1px solid #eee',
            borderRadius: 10,
            padding: 12,
            maxHeight: 320,
            overflowY: 'auto',
          }}
        >
          {items.length === 0 && !loading ? <div>No transactions yet.</div> : null}

          {items.map((t) => (
            <div
              key={t.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 6px',
                borderBottom: '1px solid #eee',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.category}
                </div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>
                  {t.type} • {t.created_at}{t.note ? ` • ${t.note}` : ''}
                </div>
              </div>

              <div style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                {Number(t.amount).toFixed(2)}
              </div>
            </div>
          ))}
        </div>
      </div>
        </>
      ) : (
        <div
          id="spending-visualization"
          style={{
            marginTop: 16,
            border: '1px solid #ddd',
            borderRadius: 12,
            padding: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Spending Visualization</h2>
            <button type="button" onClick={() => setActiveView('home')}>
              Back
            </button>
          </div>

          <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 10 }}>
              <div style={{ fontSize: 12, opacity: 0.75 }}>Top Category</div>
              <div style={{ fontWeight: 700, marginTop: 4 }}>{topChartCategory}</div>
            </div>

            <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 10 }}>
              <div style={{ fontSize: 12, opacity: 0.75 }}>Total Shown</div>
              <div style={{ fontWeight: 700, marginTop: 4 }}>${totalChartAmount.toFixed(2)}</div>
            </div>
          </div>

          <div style={{ marginTop: 12, height: 420 }}>
            {expenseChartData.length === 0 ? (
              <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 12 }}>
                No expense data available for the selected filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={130}
                    innerRadius={65}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {expenseChartData.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={CHART_COLORS[index % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default App
