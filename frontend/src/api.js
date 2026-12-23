import { API_BASE } from './constants'

async function parseJsonResponse(res, errorPrefix) {
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`${errorPrefix} (${res.status}): ${text}`)
  }

  return res.json()
}

async function parseEmptyOrJsonResponse(res, errorPrefix) {
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`${errorPrefix} (${res.status}): ${text}`)
  }

  const contentType = res.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    return res.json()
  }

  return null
}

export async function fetchSummary(timeFilter) {
  const res = await fetch(`${API_BASE}/summary?time_filter=${timeFilter}`)
  if (!res.ok) {
    throw new Error(`GET /summary failed (${res.status})`)
  }
  return res.json()
}

export async function fetchTransactions(timeFilter) {
  const res = await fetch(`${API_BASE}/transactions?time_filter=${timeFilter}`)
  if (!res.ok) {
    throw new Error(`GET /transactions failed (${res.status})`)
  }
  return res.json()
}

export async function fetchBudget() {
  const res = await fetch(`${API_BASE}/budget`)
  if (!res.ok) {
    throw new Error(`GET /budget failed (${res.status})`)
  }
  return res.json()
}

export async function fetchBudgetStatus() {
  const res = await fetch(`${API_BASE}/budget/status`)
  if (!res.ok) {
    throw new Error(`GET /budget/status failed (${res.status})`)
  }
  return res.json()
}

export async function fetchCategoryBudgets() {
  const res = await fetch(`${API_BASE}/category-budgets`)
  if (!res.ok) {
    throw new Error(`GET /category-budgets failed (${res.status})`)
  }
  return res.json()
}

export async function createTransaction(payload) {
  const res = await fetch(`${API_BASE}/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  return parseJsonResponse(res, 'POST /transactions failed')
}

export async function deleteTransaction(transactionId) {
  const res = await fetch(`${API_BASE}/transactions/${transactionId}`, {
    method: 'DELETE',
  })

  return parseEmptyOrJsonResponse(res, 'DELETE /transactions failed')
}

// Asks the backend to turn a photo (like an iPhone HEIC) into a JPEG. Nothing is saved.
export async function convertReceiptImage(file, maxSide) {
  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${API_BASE}/receipts/convert?max_side=${maxSide}`, {
    method: 'POST',
    body: formData,
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`POST /receipts/convert failed (${res.status}): ${text}`)
  }

  return res.blob()
}

// Asks the backend which category fits a store name. category is null when it is not sure.
export async function fetchCategorySuggestion(note) {
  const res = await fetch(
    `${API_BASE}/categories/suggest?note=${encodeURIComponent(note)}`
  )
  return parseJsonResponse(res, 'GET /categories/suggest failed')
}

export async function uploadReceipt(transactionId, file) {
  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${API_BASE}/transactions/${transactionId}/receipt`, {
    method: 'POST',
    body: formData,
  })

  return parseJsonResponse(res, 'POST /transactions/{transaction_id}/receipt failed')
}

export async function saveBudget(payload) {
  const res = await fetch(`${API_BASE}/budget`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  return parseEmptyOrJsonResponse(res, 'POST /budget failed')
}

export async function saveCategoryBudget(payload) {
  const res = await fetch(`${API_BASE}/category-budgets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  return parseEmptyOrJsonResponse(res, 'POST /category-budgets failed')
}

export async function deleteCategoryBudget(categoryName) {
  const res = await fetch(
    `${API_BASE}/category-budgets/${encodeURIComponent(categoryName)}`,
    {
      method: 'DELETE',
    }
  )

  return parseEmptyOrJsonResponse(res, 'DELETE /category-budgets failed')
}