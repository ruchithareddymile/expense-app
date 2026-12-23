import { useState } from 'react'
import { canScan, scanReceipt } from '../receiptScanner'

function TransactionForm({
  amount,
  category,
  categories,
  handleSubmit,
  isFormValid,
  date,
  note,
  receiptFile,
  saving,
  setAmount,
  setCategory,
  setDate,
  setNote,
  setReceiptFile,
  setType,
  type,
}) {
  // the scan result belongs to one file, so it disappears when another file is picked
  const [scanState, setScanState] = useState({ file: null, status: 'idle', message: '' })
  const scan = scanState.file === receiptFile ? scanState : { status: 'idle', message: '' }
  const isScanning = scan.status === 'scanning'

  async function handleScan() {
    const file = receiptFile
    setScanState({ file, status: 'scanning', message: 'Getting ready…' })

    try {
      const result = await scanReceipt(file, (progress) => {
        const message = progress.loading
          ? 'Getting ready… (the first scan takes a bit longer)'
          : `Reading the receipt… ${progress.percent}%`
        setScanState({ file, status: 'scanning', message })
      })

      const filled = []
      const missing = []

      if (result.amount !== null) {
        setAmount(result.amount.toFixed(2))
        filled.push(`amount $${result.amount.toFixed(2)}`)
      } else {
        missing.push('the total')
      }

      if (result.date) {
        setDate(result.date)
        filled.push(`date ${result.date}`)
      } else {
        missing.push('the date')
      }

      // never replace a note the user already typed
      if (result.merchant && !note.trim()) {
        setNote(result.merchant)
        filled.push(`note “${result.merchant}”`)
      }

      let message
      if (filled.length === 0) {
        message = 'I could not find anything on this photo. A flatter, brighter photo usually works better.'
      } else {
        message = `Filled in: ${filled.join(', ')}. Please check it before saving.`
        if (missing.length > 0) message += ` I could not find ${missing.join(' or ')}.`
      }
      setScanState({ file, status: 'done', message })
    } catch {
      setScanState({
        file,
        status: 'error',
        message: 'Could not read this photo. Try a JPG or PNG, or type the details yourself.',
      })
    }
  }

  const typedCategory = category.trim()
  const isNewCategory =
    typedCategory.length > 0 &&
    !categories.some((c) => c.toLowerCase() === typedCategory.toLowerCase())

  return (
    <div
      id="add-expense-section"
      style={{
        marginTop: 16,
        border: '1px solid #ddd',
        borderRadius: 12,
        padding: 12,
      }}
    >
      <h2 style={{ margin: 0, fontSize: 18 }}>Transaction details</h2>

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
          <input
            list="category-options"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Pick one or type a new one"
            maxLength={20}
            autoComplete="off"
          />
          <datalist id="category-options">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {isNewCategory ? (
            <span style={{ fontSize: 12, opacity: 0.7, fontWeight: 400 }}>
              “{typedCategory}” will be added as a new category.
            </span>
          ) : null}
        </label>

        <label style={{ display: 'grid', gap: 6 }}>
          Date
          <input
            type="date"
            value={date}
            max={new Date().toLocaleDateString('en-CA')}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>

        <label style={{ display: 'grid', gap: 6 }}>
          Note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g., Walmart" />
        </label>

        <label style={{ display: 'grid', gap: 6 }}>
          Receipt
          <input
            type="file"
            accept="image/*,.pdf"
            disabled={isScanning}
            onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
          />
          {receiptFile ? (
            <span style={{ fontSize: 12, opacity: 0.7 }}>
              Selected: {receiptFile.name}
            </span>
          ) : null}
        </label>

        {canScan(receiptFile) ? (
          <div style={{ display: 'grid', gap: 6 }}>
            <button type="button" onClick={handleScan} disabled={isScanning}>
              {isScanning ? 'Scanning…' : 'Scan receipt to fill in the details'}
            </button>
            {scan.message ? (
              <span style={{ fontSize: 12, opacity: 0.8 }} role="status">
                {scan.message}
              </span>
            ) : null}
          </div>
        ) : null}

        <button type="submit" disabled={!isFormValid || saving}>
          {saving ? 'Saving…' : 'Save transaction'}
        </button>
      </form>
    </div>
  )
}

export default TransactionForm