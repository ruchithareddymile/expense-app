function TransactionForm({
  type,
  amount,
  category,
  note,
  saving,
  isFormValid,
  onTypeChange,
  onAmountChange,
  onCategoryChange,
  onNoteChange,
  onSubmit,
}) {
  return (
    <form
      onSubmit={onSubmit}
      style={{ display: "grid", gap: 12, marginTop: 16 }}
    >
      <label style={{ display: "grid", gap: 6 }}>
        Type
        <select value={type} onChange={(e) => onTypeChange(e.target.value)}>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </label>

      <label style={{ display: "grid", gap: 6 }}>
        Amount
        <input
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          inputMode="decimal"
          placeholder="e.g., 25.50"
        />
      </label>

      <label style={{ display: "grid", gap: 6 }}>
        Category
        <input
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
          placeholder="e.g., Groceries"
        />
      </label>

      <label style={{ display: "grid", gap: 6 }}>
        Note (optional)
        <input
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="e.g., Walmart"
        />
      </label>

      <button type="submit" disabled={!isFormValid || saving}>
        {saving ? "Saving…" : "Save transaction"}
      </button>
    </form>
  );
}

export default TransactionForm;
