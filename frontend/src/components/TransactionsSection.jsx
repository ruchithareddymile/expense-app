import TransactionList from './TransactionList'

function TransactionsSection({
  items,
  loading,
  loadBudgetStatus,
  loadSummary,
  loadTransactions,
  setTimeFilter,
  timeFilter,
}) {
  return (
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

      <TransactionList items={items} loading={loading} />
    </div>
  )
}

export default TransactionsSection