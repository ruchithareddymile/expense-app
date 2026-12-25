import { useEffect, useState } from 'react'
import { fetchCategorySuggestion } from '../api'
import { canScan, scanReceipt } from '../receiptScanner'

// The model only suggests when it is at least this sure.
const MIN_CONFIDENCE = 0.5

function TransactionForm({
  amount,
  category,
  categories,
  handleSubmit,
  isDemo,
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

  // changing this number gives the file box a new identity, which empties it
  const [fileBoxKey, setFileBoxKey] = useState(0)

  // a suggested category for the note, shown only while the Category box is empty
  const [suggestion, setSuggestion] = useState(null)
  const showSuggestion =
    suggestion && !category.trim() && suggestion.forNote === note.trim()

  useEffect(() => {
    const text = note.trim()
    if (text.length < 3 || category.trim()) return

    const timer = setTimeout(async () => {
      try {
        const result = await fetchCategorySuggestion(text)
        if (result.category && result.confidence >= MIN_CONFIDENCE) {
          setSuggestion({ forNote: text, category: result.category })
        }
      } catch {
        // suggestions are optional, so a failed one is simply not shown
      }
    }, 600)

    return () => clearTimeout(timer)
  }, [note, category])

  // put every box back to how it looks when the form is first opened
  function handleClear() {
    setType('expense')
    setAmount('')
    setCategory('')
    setDate(new Date().toLocaleDateString('en-CA'))
    setNote('')
    setReceiptFile(null)
    setFileBoxKey((key) => key + 1)
    setSuggestion(null)
    setScanState({ file: null, status: 'idle', message: '' })
  }

  const hasAnythingFilledIn =
    amount !== '' || category !== '' || note !== '' || receiptFile !== null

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

      // fill in the category too when the model is sure and the box is still empty
      const nameToCheck = note.trim() || result.merchant
      if (nameToCheck && !category.trim()) {
        try {
          const guess = await fetchCategorySuggestion(nameToCheck)
          if (guess.category && guess.confidence >= MIN_CONFIDENCE) {
            setCategory(guess.category)
            filled.push(`category ${guess.category}`)
          }
        } catch {
          // the scan still worked, there is just no category suggestion
        }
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
          {showSuggestion ? (
            <span style={{ fontSize: 12, fontWeight: 400 }}>
              Suggested:{' '}
              <button
                type="button"
                onClick={() => setCategory(suggestion.category)}
                style={{ padding: '2px 10px', fontSize: 12 }}
              >
                {suggestion.category}
              </button>
            </span>
          ) : null}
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
            key={fileBoxKey}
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
          {isDemo ? (
            <span style={{ fontSize: 12, opacity: 0.7, fontWeight: 400 }}>
              In the demo you can scan a receipt to fill in the form, but the photo is not saved.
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

        {hasAnythingFilledIn ? (
          <button type="button" onClick={handleClear} disabled={saving || isScanning}>
            Clear the form
          </button>
        ) : null}
      </form>
    </div>
  )
}

export default TransactionForm