// The switch at the top of the Insights pages: Spending or Budgets.
function InsightsTabs({ activeView, setActiveView }) {
  const tabs = [
    { label: 'Spending', view: 'visualization' },
    { label: 'Budgets', view: 'budgets' },
  ]

  return (
    <div className="insights-tabs" role="tablist" aria-label="Insights">
      {tabs.map((tab) => (
        <button
          key={tab.view}
          type="button"
          role="tab"
          aria-selected={activeView === tab.view}
          className={`insights-tab${activeView === tab.view ? ' insights-tab-active' : ''}`}
          onClick={() => setActiveView(tab.view)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

export default InsightsTabs
