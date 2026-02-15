import { useEffect, useMemo, useState } from 'react'
import './App.css'

const API_BASE = 'http://127.0.0.1:8000'

function safeNumber(n) {
  const x = Number(n)
  return Number.isFinite(x) ? x : 0
}

function money(n) {
  return safeNumber(n).toFixed(2)
}

function formatLongDate(d) {
  try {
    return d.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    })
  } catch {
    return String(d)
  }
}

function App() {
  // Login comes later. Keeping a simple greeting for Review 1.
  const username = 'Hello! 👋'
  const todayText = useMemo(() => formatLongDate(new Date()), [])

  // Add transaction form
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [note, setNote] = useState('')

  // Data
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const isFormValid = useMemo(() => {
    const amt = Number(amount)
    return Number.isFinite(amt) && amt > 0 && category.trim().length > 0
  }, [amount, category])

  const summary = useMemo(() => {
    let income = 0
    let expenses = 0

    for (const t of items) {
      const kind = String(t.type || '').toLowerCase()
      const amt = Math.abs(safeNumber(t.amount))
      if (kind === 'income') income += amt
      if (kind === 'expense') expenses += amt
    }

    return {
      income,
      expenses,
      balance: income - expenses,
    }
  }, [items])

  const recent = useMemo(() => {
    const arr = Array.isArray(items) ? [...items] : []
    arr.sort((a, b) => {
      const ad = Date.parse(a.created_at || '')
      const bd = Date.parse(b.created_at || '')
      if (Number.isFinite(ad) && Number.isFinite(bd)) return bd - ad
      return safeNumber(b.id) - safeNumber(a.id)
    })
    return arr.slice(0, 10)
  }, [items])

  async function loadTransactions() {
    setLoading(true)
    setError('')

    try {
      const res = await fetch(`${API_BASE}/transactions`)
      if (!res.ok) throw new Error(`GET /transactions failed (${res.status})`)

      const data = await res.json()
      // Backend returns { items: [...] }
      setItems(Array.isArray(data.items) ? data.items : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load transactions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadTransactions()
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

      setAmount('')
      setCategory('')
      setNote('')

      await loadTransactions()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save transaction')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f6f7f9' }}>
      <div style={{ maxWidth: 980, margin: '0 auto', padding: '28px 18px 56px' }}>
        {/* App title */}
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: 44, fontWeight: 900, color: '#0b1b3a' }}>
            Where&apos;d It Go?
          </div>
          <div style={{ marginTop: 6, fontSize: 16, opacity: 0.75 }}>
            Simple finance tracker
          </div>
        </div>

        {/* Greeting */}
        <div style={{ maxWidth: 720, margin: '0 auto 14px', textAlign: 'left' }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{username}</div>
          <div style={{ marginTop: 2, opacity: 0.7, fontSize: 13 }}>{todayText}</div>
        </div>

        {/* Summary card */}
        <div
          style={{
            maxWidth: 720,
            margin: '0 auto',
            background: '#fff',
            border: '1px solid #e7e9ee',
            borderRadius: 16,
            padding: 18,
            boxShadow: '0 2px 14px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div style={{ fontSize: 14, opacity: 0.7 }}>Available Balance</div>
          <div style={{ fontSize: 54, fontWeight: 900, marginTop: 4 }}>
            ${money(summary.balance)}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
            <div style={{ border: '1px solid #e7e9ee', borderRadius: 14, padding: 14 }}>
              <div style={{ fontSize: 13, opacity: 0.7 }}>Total Income</div>
              <div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>${money(summary.income)}</div>
            </div>

            <div style={{ border: '1px solid #e7e9ee', borderRadius: 14, padding: 14 }}>
              <div style={{ fontSize: 13, opacity: 0.7 }}>Total Expenses</div>
              <div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>${money(summary.expenses)}</div>
            </div>
          </div>
        </div>

        {/* Single screen: history + add transaction */}
        <div
          style={{
            maxWidth: 720,
            margin: '16px auto 0',
            display: 'grid',
            gridTemplateColumns: '0.8fr 1.2fr',
            gap: 14,
            alignItems: 'stretch',
          }}
        >
          {/* Add transaction */}
          <section
            style={{
              background: '#fff',
              border: '1px solid #e7e9ee',
              borderRadius: 16,
              padding: 14,
              boxShadow: '0 2px 14px rgba(15, 23, 42, 0.04)',
              height: '100%',
            }}
          >
            <div style={{ fontSize: 18, fontWeight: 900 }}>Add transaction</div>
            <div style={{ marginTop: 4, opacity: 0.7, fontSize: 13 }}>Quickly add income or expense</div>

            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 10, marginTop: 12 }}>
              <label style={{ display: 'grid', gap: 6 }}>
                <div style={{ fontSize: 12, opacity: 0.7 }}>Type</div>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  style={{
                    border: '1px solid #e7e9ee',
                    borderRadius: 12,
                    padding: '10px 12px',
                    fontWeight: 800,
                    background: '#fff',
                  }}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </label>

              <label style={{ display: 'grid', gap: 6 }}>
                <div style={{ fontSize: 12, opacity: 0.7 }}>Amount</div>
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  inputMode="decimal"
                  placeholder="e.g., 25.50"
                  style={{
                    border: '1px solid #e7e9ee',
                    borderRadius: 12,
                    padding: '10px 12px',
                    fontWeight: 700,
                  }}
                />
              </label>

              <label style={{ display: 'grid', gap: 6 }}>
                <div style={{ fontSize: 12, opacity: 0.7 }}>Category</div>
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g., Groceries"
                  style={{
                    border: '1px solid #e7e9ee',
                    borderRadius: 12,
                    padding: '10px 12px',
                    fontWeight: 700,
                  }}
                />
              </label>

              <label style={{ display: 'grid', gap: 6 }}>
                <div style={{ fontSize: 12, opacity: 0.7 }}>Note (optional)</div>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g., Walmart"
                  style={{
                    border: '1px solid #e7e9ee',
                    borderRadius: 12,
                    padding: '10px 12px',
                    fontWeight: 700,
                  }}
                />
              </label>

              <button
                type="submit"
                disabled={!isFormValid || saving}
                style={{
                  marginTop: 4,
                  borderRadius: 12,
                  padding: '11px 12px',
                  border: '1px solid #111827',
                  background: !isFormValid || saving ? '#9ca3af' : '#111827',
                  color: '#fff',
                  fontWeight: 900,
                  cursor: !isFormValid || saving ? 'not-allowed' : 'pointer',
                }}
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </form>
          </section>

          {/* Transaction history */}
          <section
            style={{
              background: '#fff',
              border: '1px solid #e7e9ee',
              borderRadius: 16,
              padding: 14,
              boxShadow: '0 2px 14px rgba(15, 23, 42, 0.04)',
              minHeight: 280,
              height: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 18, fontWeight: 900 }}>Recent transactions</div>
              <button
                type="button"
                onClick={loadTransactions}
                disabled={loading}
                style={{
                  border: '1px solid #e7e9ee',
                  background: '#fff',
                  borderRadius: 10,
                  padding: '8px 10px',
                  fontWeight: 800,
                  cursor: loading ? 'not-allowed' : 'pointer',
                }}
              >
                {loading ? 'Loading…' : 'Refresh'}
              </button>
            </div>

            {error ? (
              <div
                style={{
                  marginTop: 10,
                  padding: 10,
                  border: '1px solid #ffd6d6',
                  background: '#fff3f3',
                  borderRadius: 12,
                }}
              >
                {error}
              </div>
            ) : null}

            <div style={{ marginTop: 10, maxHeight: 360, overflowY: 'auto' }}>
              {recent.length === 0 && !loading ? (
                <div style={{ opacity: 0.7, padding: 10 }}>No transactions yet.</div>
              ) : null}

              {recent.map((t) => {
                const kind = String(t.type || '').toLowerCase()
                const isIncome = kind === 'income'
                const amt = Math.abs(safeNumber(t.amount))

                return (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '12px 10px',
                      border: '1px solid #eef0f4',
                      borderRadius: 14,
                      marginBottom: 10,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {t.category}
                      </div>
                      <div style={{ fontSize: 12, opacity: 0.7 }}>
                        {t.created_at}{t.note ? ` • ${t.note}` : ''}
                      </div>
                    </div>

                    <div
                      style={{
                        fontWeight: 900,
                        whiteSpace: 'nowrap',
                        color: isIncome ? '#0f8a3b' : '#c1121f',
                      }}
                    >
                      {isIncome ? '+' : '-'}${money(amt)}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

export default App
