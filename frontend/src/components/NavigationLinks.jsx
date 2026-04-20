function NavigationLinks({ goToSection, setActiveView }) {
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, alignItems: 'center' }}>
      <a
        href="#monthly-budget-section"
        onClick={(e) => {
          e.preventDefault()
          goToSection('monthly-budget-section')
        }}
        style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
      >
        Monthly Budget
      </a>

      <span style={{ color: '#94a3b8', fontSize: 14 }}>|</span>

      <a
        href="#category-budget-section"
        onClick={(e) => {
          e.preventDefault()
          goToSection('category-budget-section')
        }}
        style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
      >
        Category Budget
      </a>

      <span style={{ color: '#94a3b8', fontSize: 14 }}>|</span>

      <a
        href="#add-expense-section"
        onClick={(e) => {
          e.preventDefault()
          goToSection('add-expense-section')
        }}
        style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
      >
        Add Expense
      </a>

      <span style={{ color: '#94a3b8', fontSize: 14 }}>|</span>

      <a
        href="#transactions-section"
        onClick={(e) => {
          e.preventDefault()
          goToSection('transactions-section')
        }}
        style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
      >
        Transactions
      </a>

      <span style={{ color: '#94a3b8', fontSize: 14 }}>|</span>

      <a
        href="#spending-visualization"
        onClick={(e) => {
          e.preventDefault()
          setActiveView('visualization')
        }}
        style={{ color: '#60a5fa', fontSize: 14, textDecoration: 'none' }}
      >
        Spending Visualization
      </a>
    </div>
  )
}

export default NavigationLinks