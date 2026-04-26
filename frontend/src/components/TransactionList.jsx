import { API_BASE } from '../constants'
function TransactionList({ items, loading }) {
  return (
    <div
      style={{
        marginTop: 12,
        border: '1px solid #eee',
        borderRadius: 10,
        padding: 12,
        maxHeight: 320,
        overflowY: 'auto',
      }}
    >
      {items.length === 0 && !loading ? <div>No transactions yet.</div> : null}

      {items.map((t) => (
        <div
          key={t.id}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            padding: '10px 6px',
            borderBottom: '1px solid #eee',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {t.category}
            </div>
            <div style={{ fontSize: 12, opacity: 0.75 }}>
              {t.type} • {t.created_at?.split('T')[0]}{t.note ? ` • ${t.note}` : ''}
            </div>
            {t.receipt_file_name ? (
              <div style={{ marginTop: 4, fontSize: 12 }}>
                <span style={{ opacity: 0.75 }}>Receipt attached</span>
                {' • '}
                <a
                  href={`${API_BASE}/transactions/${t.id}/receipt/preview`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View Receipt
                </a>
                {' • '}
                <a
                  href={`${API_BASE}/transactions/${t.id}/receipt`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Download Receipt
                </a>
              </div>
            ) : null}
          </div>

          <div style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
            {Number(t.amount).toFixed(2)}
          </div>
        </div>
      ))}
    </div>
  )
}

export default TransactionList