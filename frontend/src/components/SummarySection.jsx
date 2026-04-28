function SummarySection({ summary }) {
  return (
    <div className="summaryCard">
      <div className="summaryHeader">
        <div className="summaryLabel">Available Balance</div>
        <div className="summaryValue">${summary.balance.toFixed(2)}</div>
      </div>

      <div className="summaryGrid">
        <div className="summaryMiniCard">
          <div className="summaryMiniLabel">Total Income</div>
          <div className="summaryMiniValue">${summary.income_total.toFixed(2)}</div>
        </div>

        <div className="summaryMiniCard">
          <div className="summaryMiniLabel">Total Expenses</div>
          <div className="summaryMiniValue">${summary.expense_total.toFixed(2)}</div>
        </div>
      </div>
    </div>
  )
}

export default SummarySection