import { useEffect, useMemo, useState } from 'react'
import './App.css'

const API_BASE = 'http://127.0.0.1:8000'

function App() {
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [note, setNote] = useState('')

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const isFormValid = useMemo(() => {
    const amt = Number(amount);
    return Number.isFinite(amt) && amt > 0 && category.trim().length > 0;
  }, [amount, category]);

  async function loadTransactions() {
    setLoading(true)
    setError('')

    try {
      const res = await fetch(`${API_BASE}/transactions`)
      if (!res.ok) {
        throw new Error(`GET /transactions failed (${res.status})`)
      }
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTransactions()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isFormValid || saving) return;

    setSaving(true);
    setError("");

    try {
      const payload = {
        amount: Number(amount),
        category: category.trim(),
        type,
        note: note.trim() ? note.trim() : null,
      };

      const res = await fetch(`${API_BASE}/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const text = await res.text()
        throw new Error(`POST /transactions failed (${res.status}): ${text}`)
      }

      // Clear the form and refresh the list from the database
      setAmount('')
      setCategory('')
      setNote('')
      await loadTransactions()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save transaction");
    } finally {
      setSaving(false);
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
    <div style={{ maxWidth: 720, margin: "0 auto", padding: 24 }}>
      <h1 style={{ marginBottom: 8 }}>Expense Tracker</h1>
      <p style={{ marginTop: 0, opacity: 0.8 }}>
        Track income and expenses
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12, marginTop: 16 }}>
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
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="e.g., Groceries"
          />
        </label>

        <label style={{ display: 'grid', gap: 6 }}>
          Note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g., Walmart" />
        </label>

        <button type="submit" disabled={!isFormValid || saving}>
          {saving ? 'Saving…' : 'Save transaction'}
        </button>
      </form>

      {error ? (
        <div
          style={{
            marginTop: 12,
            padding: 12,
            border: "1px solid #ddd",
            borderRadius: 8,
          }}
        >
          {error}
        </div>
      ) : null}

      <div style={{ marginTop: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Transactions</h2>
        <button type="button" onClick={loadTransactions} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      <div
        style={{
          marginTop: 12,
          border: '1px solid #ddd',
          borderRadius: 8,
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
  );
}

export default App;
