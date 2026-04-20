const API_BASE = "http://127.0.0.1:8000";

export async function fetchTransactions() {
  const res = await fetch(`${API_BASE}/transactions`);
  if (!res.ok) {
    throw new Error(`GET /transactions failed (${res.status})`);
  }

  const data = await res.json();
  return Array.isArray(data.items) ? data.items : [];
}

export async function createTransaction(payload) {
  const res = await fetch(`${API_BASE}/transactions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`POST /transactions failed (${res.status}): ${text}`);
  }

  return res.json();
}
