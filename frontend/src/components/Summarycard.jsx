import { money } from '../utils/format.js'

export default function SummaryCard({ summary }) {
  return (
    <div
      style={{
        maxWidth: 720,
        margin: '0 auto',
        background: '#fff',
        border: '1px solid #e7e9ee',
        borderRadius: 16,
        padding: 18,
        boxShadow: '0 2px 14px rgba(15, 23, 42, 0.04)',
      }}
    >
      <div style={{ fontSize: 14, opacity: 0.7 }}>Available Balance</div>
      <div style={{ fontSize: 54, fontWeight: 900, marginTop: 4 }}>
        ${money(summary.balance)}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
        <div style={{ border: '1px solid #e7e9ee', borderRadius: 14, padding: 14 }}>
          <div style={{ fontSize: 13, opacity: 0.7 }}>Total Income</div>
          <div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>
            ${money(summary.income)}
          </div>
        </div>

        <div style={{ border: '1px solid #e7e9ee', borderRadius: 14, padding: 14 }}>
          <div style={{ fontSize: 13, opacity: 0.7 }}>Total Expenses</div>
          <div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>
            ${money(summary.expenses)}
          </div>
        </div>
      </div>
    </div>
  )
}