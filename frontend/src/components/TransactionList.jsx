function TransactionList({ items, loading, onRefresh }) {
  return (
    <>
      <div
        style={{
          marginTop: 24,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <h2 style={{ margin: 0 }}>Transactions</h2>
        <button type="button" onClick={onRefresh} disabled={loading}>
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      <div
        style={{
          marginTop: 12,
          border: "1px solid #ddd",
          borderRadius: 8,
          padding: 12,
          maxHeight: 320,
          overflowY: "auto",
        }}
      >
        {items.length === 0 && !loading ? (
          <div>No transactions yet.</div>
        ) : null}

        {items.map((t) => (
          <div
            key={t.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              padding: "10px 6px",
              borderBottom: "1px solid #eee",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 600,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {t.category}
              </div>
              <div style={{ fontSize: 12, opacity: 0.75 }}>
                {t.type} • {t.created_at}
                {t.note ? ` • ${t.note}` : ""}
              </div>
            </div>

            <div style={{ fontWeight: 600, whiteSpace: "nowrap" }}>
              {Number(t.amount).toFixed(2)}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export default TransactionList;
