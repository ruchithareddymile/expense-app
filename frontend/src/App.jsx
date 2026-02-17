import { useEffect, useMemo, useState } from 'react'
import './App.css'

import SummaryCard from './components/Summarycard.jsx'
import TransactionForm from './components/TransactionForm.jsx'
import TransactionsList from './components/TransactionsList.jsx'
import { createTransaction, getTransactions } from './services/api.js'
import { formatLongDate, safeNumber } from './utils/format.js'

function App() {
  const username = 'Hello! 👋'
  const todayText = useMemo(() => formatLongDate(new Date()), [])

  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [note, setNote] = useState('')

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

    return { income, expenses, balance: income - expenses }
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
      const data = await getTransactions()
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

      await createTransaction(payload)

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
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: 44, fontWeight: 900, color: '#0b1b3a' }}>
            Where&apos;d It Go?
          </div>
          <div style={{ marginTop: 6, fontSize: 16, opacity: 0.75 }}>Simple finance tracker</div>
        </div>

        <div style={{ maxWidth: 720, margin: '0 auto 14px', textAlign: 'left' }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{username}</div>
          <div style={{ marginTop: 2, opacity: 0.7, fontSize: 13 }}>{todayText}</div>
        </div>

        <SummaryCard summary={summary} />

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
          <TransactionForm
            type={type}
            setType={setType}
            amount={amount}
            setAmount={setAmount}
            category={category}
            setCategory={setCategory}
            note={note}
            setNote={setNote}
            isFormValid={isFormValid}
            saving={saving}
            onSubmit={handleSubmit}
          />

          <TransactionsList
            recent={recent}
            loading={loading}
            error={error}
            onRefresh={loadTransactions}
          />
        </div>
      </div>
    </div>
  )
}

export default App