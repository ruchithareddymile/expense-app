import TransactionList from './TransactionList'

function TransactionsSection({
  items,
  loading,
  loadBudgetStatus,
  loadSummary,
  loadTransactions,
  onDeleteTransaction,
  setTimeFilter,
  timeFilter,
}) {
  return (
    <div id="transactions-section" className="transactions-section">
      <div className="transactions-toolbar">
        <label className="transactions-filter-group">
          <span className="transactions-filter-label">Time Filter</span>
          <select
            className="transactions-filter-select"
            value={timeFilter}
            onChange={(e) => setTimeFilter(e.target.value)}
          >
            <option value="all_time">All Time</option>
            <option value="this_month">This Month</option>
            <option value="last_3_months">Last 3 Months</option>
            <option value="last_6_months">Last 6 Months</option>
            <option value="this_year">This Year</option>
          </select>
        </label>

        <button
          type="button"
          className="transactions-refresh-button"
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

      <TransactionList
        items={items}
        loading={loading}
        onDeleteTransaction={onDeleteTransaction}
      />
    </div>
  )
}

export default TransactionsSection
