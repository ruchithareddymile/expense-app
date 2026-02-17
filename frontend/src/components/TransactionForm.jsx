export default function TransactionForm({
  type,
  setType,
  amount,
  setAmount,
  category,
  setCategory,
  note,
  setNote,
  isFormValid,
  saving,
  onSubmit,
}) {
  return (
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

      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 10, marginTop: 12 }}>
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
  )
}