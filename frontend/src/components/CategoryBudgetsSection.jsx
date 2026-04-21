function CategoryBudgetsSection({
  availableBudgetCategories,
  handleDeleteCategoryBudget,
  handleSaveCategoryBudget,
  newBudgetCategory,
  newBudgetLimit,
  savedCategoryBudgets,
  setNewBudgetCategory,
  setNewBudgetLimit,
  setShowAddCategoryBudget,
  showAddCategoryBudget,
}) {
  return (
    <div
      id="category-budget-section"
      style={{
        marginTop: 16,
        border: '1px solid #ddd',
        borderRadius: 12,
        padding: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Category Budgets</h2>
        <button
          type="button"
          onClick={() => setShowAddCategoryBudget((prev) => !prev)}
          disabled={availableBudgetCategories.length === 0}
        >
          {showAddCategoryBudget ? 'Close' : 'Add'}
        </button>
      </div>

      <div style={{ marginTop: 12, display: 'grid', gap: 12 }}>
        {savedCategoryBudgets.length === 0 ? (
          <div style={{ border: '1px solid #eee', borderRadius: 10, padding: 12 }}>
            No category budgets added yet.
          </div>
        ) : (
          savedCategoryBudgets.map((item) => (
            <div
              key={item.category}
              style={{
                border: '1px solid #eee',
                borderRadius: 10,
                padding: 12,
                display: 'grid',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 18 }}>{item.category}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      padding: '6px 14px',
                      borderRadius: 999,
                      fontWeight: 700,
                      background: item.over_budget ? '#fee2e2' : '#dcfce7',
                      color: item.over_budget ? '#b91c1c' : '#166534',
                    }}
                  >
                    {item.over_budget ? 'Over' : 'OK'}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategoryBudget(item.category)}
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div style={{ fontSize: 14, opacity: 0.8, display: 'grid', gap: 4 }}>
                <div>
                  Spent ${Number(item.spent_this_month).toFixed(2)} / ${Number(item.monthly_limit).toFixed(2)}
                </div>
                <div style={{ fontWeight: 600, color: item.over_budget ? '#b91c1c' : '#166534' }}>
                  {item.over_budget
                    ? `Over by $${Math.abs(Number(item.remaining ?? 0)).toFixed(2)}`
                    : `Remaining $${Number(item.remaining ?? 0).toFixed(2)}`}
                </div>
              </div>

              <div
                style={{
                  height: 14,
                  borderRadius: 999,
                  background: '#e5e7eb',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(
                      (Number(item.spent_this_month) / Number(item.monthly_limit || 1)) * 100,
                      100
                    )}%`,
                    background: item.over_budget ? '#ef4444' : '#22c55e',
                  }}
                />
              </div>
            </div>
          ))
        )}

        {showAddCategoryBudget ? (
          <form
            onSubmit={handleSaveCategoryBudget}
            style={{
              border: '1px solid #eee',
              borderRadius: 10,
              padding: 12,
              display: 'grid',
              gap: 12,
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 12,
              }}
            >
              <label style={{ display: 'grid', gap: 6 }}>
                <span>Category</span>
                <select value={newBudgetCategory} onChange={(e) => setNewBudgetCategory(e.target.value)}>
                  <option value="">Select</option>
                  {availableBudgetCategories.map((categoryName) => (
                    <option key={categoryName} value={categoryName}>
                      {categoryName}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: 6 }}>
                <span>Monthly Limit</span>
                <input
                  value={newBudgetLimit}
                  onChange={(e) => setNewBudgetLimit(e.target.value)}
                  inputMode="decimal"
                  placeholder="Enter monthly limit"
                />
              </label>
            </div>

            <div>
              <button type="submit">Save</button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  )
}

export default CategoryBudgetsSection