import { money, safeNumber } from '../utils/format.js'

export default function TransactionsList({ recent, loading, error, onRefresh }) {
  return (
    <section
      style={{
        background: '#fff',
        border: '1px solid #e7e9ee',
        borderRadius: 16,
        padding: 14,
        boxShadow: '0 2px 14px rgba(15, 23, 42, 0.04)',
        minHeight: 280,
        height: '100%',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: 18, fontWeight: 900 }}>Recent transactions</div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          style={{
            border: '1px solid #e7e9ee',
            background: '#fff',
            borderRadius: 10,
            padding: '8px 10px',
            fontWeight: 800,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {error ? (
        <div
          style={{
            marginTop: 10,
            padding: 10,
            border: '1px solid #ffd6d6',
            background: '#fff3f3',
            borderRadius: 12,
          }}
        >
          {error}
        </div>
      ) : null}

      <div style={{ marginTop: 10, maxHeight: 360, overflowY: 'auto' }}>
        {recent.length === 0 && !loading ? (
          <div style={{ opacity: 0.7, padding: 10 }}>No transactions yet.</div>
        ) : null}

        {recent.map((t) => {
          const kind = String(t.type || '').toLowerCase()
          const isIncome = kind === 'income'
          const amt = Math.abs(safeNumber(t.amount))

          return (
            <div
              key={t.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                padding: '12px 10px',
                border: '1px solid #eef0f4',
                borderRadius: 14,
                marginBottom: 10,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 900,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t.category}
                </div>
                <div style={{ fontSize: 12, opacity: 0.7 }}>
                  {t.created_at}
                  {t.note ? ` • ${t.note}` : ''}
                </div>
              </div>

              <div
                style={{
                  fontWeight: 900,
                  whiteSpace: 'nowrap',
                  color: isIncome ? '#0f8a3b' : '#c1121f',
                }}
              >
                {isIncome ? '+' : '-'}${money(amt)}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}