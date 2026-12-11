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
            onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
          />
          {receiptFile ? (
            <span style={{ fontSize: 12, opacity: 0.7 }}>
              Selected: {receiptFile.name}
            </span>
          ) : null}
        </label>

        <button type="submit" disabled={!isFormValid || saving}>
          {saving ? 'Saving…' : 'Save transaction'}
        </button>
      </form>
    </div>
  )
}

export default TransactionForm