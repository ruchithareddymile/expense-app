import { useState } from 'react'
import { openReceipt } from '../api'

function TransactionList({ items, loading, onDeleteTransaction }) {
  const [deletingId, setDeletingId] = useState(null)

  async function handleOpenReceipt(t, download) {
    try {
      await openReceipt(t.id, t.receipt_file_name, { download })
    } catch {
      window.alert('Could not open the receipt. Please try again.')
    }
  }

  async function handleDelete(t) {
    const amount = Math.abs(Number(t.amount)).toFixed(2)
    const ok = window.confirm(
      `Delete this ${t.category} transaction of $${amount}?` +
        (t.receipt_file_name ? ' Its receipt will be deleted too.' : '')
    )
    if (!ok) return

    setDeletingId(t.id)
    try {
      await onDeleteTransaction(t.id)
    } finally {
      setDeletingId(null)
    }
  }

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
                    <button
                      type="button"
                      className="receipt-link"
                      onClick={() => handleOpenReceipt(t, false)}
                    >
                      View Receipt
                    </button>
                    <button
                      type="button"
                      className="receipt-link"
                      onClick={() => handleOpenReceipt(t, true)}
                    >
                      Download Receipt
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="transaction-side">
              <div
                className={`transaction-amount ${
                  isIncome ? 'transaction-amount-income' : 'transaction-amount-expense'
                }`}
              >
                {isIncome ? '+' : '-'}${Math.abs(Number(t.amount)).toFixed(2)}
              </div>

              <button
                type="button"
                className="transaction-delete-button"
                onClick={() => handleDelete(t)}
                disabled={deletingId === t.id}
              >
                {deletingId === t.id ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default TransactionList
