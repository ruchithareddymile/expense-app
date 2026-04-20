import { useEffect, useMemo, useState } from "react";
import "./App.css";
import { createTransaction, fetchTransactions } from "./api";
import TransactionForm from "./components/TransactionForm";
import TransactionList from "./components/TransactionList";

function App() {
  const [type, setType] = useState("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isFormValid = useMemo(() => {
    const amt = Number(amount);
    return Number.isFinite(amt) && amt > 0 && category.trim().length > 0;
  }, [amount, category]);

  async function loadTransactions() {
    setLoading(true);
    setError("");

    try {
      const transactionItems = await fetchTransactions();
      setItems(transactionItems);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTransactions();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isFormValid || saving) return;

    setSaving(true);
    setError("");

    try {
      const payload = {
        amount: Number(amount),
        category: category.trim(),
        type,
        note: note.trim() ? note.trim() : null,
      };

      await createTransaction(payload);

      // Clear the form and refresh the list from the database
      setAmount("");
      setCategory("");
      setNote("");
      await loadTransactions();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save transaction");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: 24 }}>
      <h1 style={{ marginBottom: 8 }}>Expense Tracker</h1>
      <p style={{ marginTop: 0, opacity: 0.8 }}>Track income and expenses</p>

      <TransactionForm
        type={type}
        amount={amount}
        category={category}
        note={note}
        saving={saving}
        isFormValid={isFormValid}
        onTypeChange={setType}
        onAmountChange={setAmount}
        onCategoryChange={setCategory}
        onNoteChange={setNote}
        onSubmit={handleSubmit}
      />

      {error ? (
        <div
          style={{
            marginTop: 12,
            padding: 12,
            border: "1px solid #ddd",
            borderRadius: 8,
          }}
        >
          {error}
        </div>
      ) : null}

      <TransactionList
        items={items}
        loading={loading}
        onRefresh={loadTransactions}
      />
    </div>
  );
}

export default App;
