import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fetchStats } from '../api'
import { categoryColor } from '../constants'

const PERIOD_OPTIONS = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'last_3_months', label: 'Last 3 months' },
  { key: 'this_year', label: 'This year' },
  { key: 'all_time', label: 'All time' },
]

const moneyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

function money(value) {
  return moneyFormatter.format(Number(value) || 0)
}

function changeHint(stats) {
  if (!stats.compared_with) return 'Not shown for all time'
  if (stats.change_percent === null) return `Nothing spent ${stats.compared_with}`
  return `vs ${money(stats.previous_expenses)} ${stats.compared_with}`
}

function SpendingVisualization() {
  const [period, setPeriod] = useState('this_month')
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')

  // The numbers come from the backend. Loading again whenever the period changes.
  useEffect(() => {
    let cancelled = false

    fetchStats(period)
      .then((data) => {
        if (cancelled) return
        setStats(data)
        setError('')
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : 'Could not load your stats.')
      })

    return () => {
      cancelled = true
    }
  }, [period])

  const hasExpenses = stats && stats.categories.length > 0
  const hasTrend = stats && stats.months.some((m) => m.income > 0 || m.expenses > 0)

  return (
    <div id="spending-visualization" className="insights">
      <div className="insights-periods" role="group" aria-label="Time period">
        {PERIOD_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            className={`insights-period${period === option.key ? ' insights-period-active' : ''}`}
            aria-pressed={period === option.key}
            onClick={() => setPeriod(option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {error ? <div className="insights-note insights-error">{error}</div> : null}
      {!stats && !error ? <div className="insights-note">Loading your numbers...</div> : null}

      {stats ? (
        <>
          <div className="insights-tiles">
            <div className="insights-tile">
              <div className="insights-tile-label">Spent</div>
              <div className="insights-tile-value insights-expense">{money(stats.expenses)}</div>
            </div>
            <div className="insights-tile">
              <div className="insights-tile-label">Income</div>
              <div className="insights-tile-value insights-income">{money(stats.income)}</div>
            </div>
            <div className="insights-tile">
              <div className="insights-tile-label">Saved</div>
              <div
                className={`insights-tile-value ${
                  stats.saved >= 0 ? 'insights-income' : 'insights-expense'
                }`}
              >
                {money(stats.saved)}
              </div>
            </div>
            <div className="insights-tile">
              <div className="insights-tile-label">Spending change</div>
              {stats.change_percent === null ? (
                <div className="insights-tile-value">-</div>
              ) : (
                <div
                  className={`insights-tile-value ${
                    stats.change_percent > 0 ? 'insights-expense' : 'insights-income'
                  }`}
                >
                  {stats.change_percent > 0 ? '\u2191' : stats.change_percent < 0 ? '\u2193' : ''}{' '}
                  {Math.abs(stats.change_percent)}%
                </div>
              )}
              <div className="insights-tile-hint">{changeHint(stats)}</div>
            </div>
          </div>

          <section className="insights-card">
            <h3 className="insights-title">Where the money went</h3>

            {!hasExpenses ? (
              <div className="insights-note">No expenses in this period.</div>
            ) : (
              <>
                <div className="insights-donut">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stats.categories}
                        dataKey="total"
                        nameKey="category"
                        innerRadius="62%"
                        outerRadius="92%"
                        paddingAngle={1}
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {stats.categories.map((item) => (
                          <Cell key={item.category} fill={categoryColor(item.category)} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => money(value)} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="insights-donut-center">
                    <div className="insights-donut-label">Spent</div>
                    <div className="insights-donut-total">{money(stats.expenses)}</div>
                  </div>
                </div>

                <ul className="insights-category-list">
                  {stats.categories.map((item) => (
                    <li key={item.category} className="insights-category">
                      <span
                        className="insights-dot"
                        style={{ background: categoryColor(item.category) }}
                      />
                      <div className="insights-category-main">
                        <div className="insights-category-row">
                          <span className="insights-category-name">{item.category}</span>
                          <span className="insights-category-amount">{money(item.total)}</span>
                        </div>
                        <div className="insights-bar-track">
                          <div
                            className="insights-bar-fill"
                            style={{
                              width: `${Math.max(item.percent, 2)}%`,
                              background: categoryColor(item.category),
                            }}
                          />
                        </div>
                        <div className="insights-category-percent">{item.percent}% of spending</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="insights-card">
            <h3 className="insights-title">Last 6 months</h3>

            {!hasTrend ? (
              <div className="insights-note">Nothing to show yet.</div>
            ) : (
              <div className="insights-trend">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.months} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8eaee" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                      width={48}
                      tickFormatter={(value) => `$${value}`}
                    />
                    <Tooltip formatter={(value) => money(value)} cursor={{ fill: '#f1f3f6' }} />
                    <Legend />
                    <Bar dataKey="income" name="Income" fill="#5b8c6b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses" fill="#b5625d" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}

export default SpendingVisualization
