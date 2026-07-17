import { API_BASE } from '../constants'
function TransactionList({ items, loading }) {
  return (
    <div className="transaction-list">
      {items.length === 0 && !loading ? (
        <div className="transaction-empty-state">No transactions yet.</div>
      ) : null}

      {items.map((t) => {
        const isIncome = t.type === 'income'

        return (
          <div key={t.id} className="transaction-item" data-type={t.type}>
            <div className="transaction-item-main">
              <span className="transaction-icon" aria-hidden="true">
                {isIncome ? '↗' : '↘'}
              </span>

              <div className="transaction-details">
                <div className="transaction-category">{t.category}</div>
                <div className="transaction-meta">
                  {t.type} • {t.created_at?.split('T')[0]}
                </div>
                {t.note ? <div className="transaction-note">{t.note}</div> : null}
                {t.receipt_file_name ? (
                  <div className="transaction-receipts">
                    <span>Receipt attached</span>
                    <a
                      className="receipt-link"
                      href={`${API_BASE}/transactions/${t.id}/receipt/preview`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View Receipt
                    </a>
                    <a
                      className="receipt-link"
                      href={`${API_BASE}/transactions/${t.id}/receipt`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Download Receipt
                    </a>
                  </div>
                ) : null}
              </div>
            </div>

            <div
              className={`transaction-amount ${
                isIncome ? 'transaction-amount-income' : 'transaction-amount-expense'
              }`}
            >
              {isIncome ? '+' : '-'}${Math.abs(Number(t.amount)).toFixed(2)}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default TransactionList
