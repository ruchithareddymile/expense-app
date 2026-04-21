function MonthlyBudgetSection({
  budgetStatus,
  currentMonthName,
  handleSaveBudget,
  monthlyLimit,
  setMonthlyLimit,
}) {
  return (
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
  )
}

export default MonthlyBudgetSection