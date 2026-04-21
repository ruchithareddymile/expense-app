import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { CHART_COLORS } from '../constants'

function SpendingVisualization({
  expenseChartData,
  setActiveView,
  topChartCategory,
  totalChartAmount,
}) {
  return (
    <div
      id="spending-visualization"
      style={{
        marginTop: 16,
        border: '1px solid #ddd',
        borderRadius: 12,
        padding: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Spending Visualization</h2>
        <button type="button" onClick={() => setActiveView('home')}>
          Back
        </button>
      </div>

      <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 10 }}>
          <div style={{ fontSize: 12, opacity: 0.75 }}>Top Category</div>
          <div style={{ fontWeight: 700, marginTop: 4 }}>{topChartCategory}</div>
        </div>

        <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 10 }}>
          <div style={{ fontSize: 12, opacity: 0.75 }}>Total Shown</div>
          <div style={{ fontWeight: 700, marginTop: 4 }}>${totalChartAmount.toFixed(2)}</div>
        </div>
      </div>

      <div style={{ marginTop: 12, height: 420 }}>
        {expenseChartData.length === 0 ? (
          <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 12 }}>
            No expense data available for the selected filter.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={expenseChartData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={130}
                innerRadius={65}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              >
                {expenseChartData.map((entry, index) => (
                  <Cell
                    key={entry.name}
                    fill={CHART_COLORS[index % CHART_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip formatter={(value) => `$${Number(value).toFixed(2)}`} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}

export default SpendingVisualization