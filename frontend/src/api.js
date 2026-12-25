import { API_BASE } from './constants'
import { clearSession, getSession } from './auth'

// Same as fetch, but sends the login ticket. If the server says the ticket is no
// longer good, the saved login is cleared and the app shows the login screen.
async function apiFetch(url, options = {}) {
  const session = getSession()
  const headers = { ...(options.headers || {}) }
  if (session) headers.Authorization = `Bearer ${session.token}`

  const res = await fetch(url, { ...options, headers })

  if (res.status === 401 && session) {
    clearSession()
    window.dispatchEvent(new Event('session-expired'))
  }
  return res
}

// Sign up or log in. These two are the only calls that do not need a ticket.
async function sendCredentials(path, email, password) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

  if (!res.ok) {
    let message = 'Something went wrong. Please try again.'
    try {
      const body = await res.json()
      if (typeof body.detail === 'string') {
        message = body.detail
      } else if (Array.isArray(body.detail)) {
        // the server lists what is wrong with the form, like a password that is too short
        message = 'Please use an email address and a password with 8 to 72 characters.'
      }
    } catch {
      // keep the general message
    }
    throw new Error(message)
  }

  return res.json()
}

// Makes a throwaway account filled with sample data, so anyone can try the app.
export async function startDemo() {
  const res = await fetch(`${API_BASE}/auth/demo`, { method: 'POST' })

  if (!res.ok) {
    let message = 'The demo could not start. Please try again.'
    try {
      const body = await res.json()
      if (typeof body.detail === 'string') message = body.detail
    } catch {
      // keep the general message
    }
    throw new Error(message)
  }

  return res.json()
}

export function signUp(email, password) {
  return sendCredentials('/auth/register', email, password)
}

export function logIn(email, password) {
  return sendCredentials('/auth/login', email, password)
}

// Receipts used to open from a plain link, but a link cannot carry the login ticket.
// So the file is fetched with the ticket first and then shown from the browser's memory.
export async function openReceipt(transactionId, fileName, { download = false } = {}) {
  // a tab opened right after the click is not blocked as a popup, so open it before fetching
  const tab = download ? null : window.open('', '_blank')

  try {
    const path = download ? 'receipt' : 'receipt/preview'
    const res = await apiFetch(`${API_BASE}/transactions/${transactionId}/${path}`)
    if (!res.ok) throw new Error(`Receipt failed (${res.status})`)

    const url = URL.createObjectURL(await res.blob())

    if (download) {
      const link = document.createElement('a')
      link.href = url
      link.download = fileName || 'receipt'
      link.click()
    } else {
      tab.location.href = url
    }

    // the file is only needed for a moment in the download case, and a few minutes in the tab
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000)
  } catch (e) {
    if (tab) tab.close()
    throw e
  }
}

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
  const res = await apiFetch(`${API_BASE}/summary?time_filter=${timeFilter}`)
  if (!res.ok) {
    throw new Error(`GET /summary failed (${res.status})`)
  }
  return res.json()
}

export async function fetchTransactions(timeFilter) {
  const res = await apiFetch(`${API_BASE}/transactions?time_filter=${timeFilter}`)
  if (!res.ok) {
    throw new Error(`GET /transactions failed (${res.status})`)
  }
  return res.json()
}

export async function fetchBudget() {
  const res = await apiFetch(`${API_BASE}/budget`)
  if (!res.ok) {
    throw new Error(`GET /budget failed (${res.status})`)
  }
  return res.json()
}

export async function fetchBudgetStatus() {
  const res = await apiFetch(`${API_BASE}/budget/status`)
  if (!res.ok) {
    throw new Error(`GET /budget/status failed (${res.status})`)
  }
  return res.json()
}

export async function fetchCategoryBudgets() {
  const res = await apiFetch(`${API_BASE}/category-budgets`)
  if (!res.ok) {
    throw new Error(`GET /category-budgets failed (${res.status})`)
  }
  return res.json()
}

export async function createTransaction(payload) {
  const res = await apiFetch(`${API_BASE}/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  return parseJsonResponse(res, 'POST /transactions failed')
}

export async function deleteTransaction(transactionId) {
  const res = await apiFetch(`${API_BASE}/transactions/${transactionId}`, {
    method: 'DELETE',
  })

  return parseEmptyOrJsonResponse(res, 'DELETE /transactions failed')
}

// Asks the backend to turn a photo (like an iPhone HEIC) into a JPEG. Nothing is saved.
export async function convertReceiptImage(file, maxSide) {
  const formData = new FormData()
  formData.append('file', file)

  const res = await apiFetch(`${API_BASE}/receipts/convert?max_side=${maxSide}`, {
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
  const res = await apiFetch(
    `${API_BASE}/categories/suggest?note=${encodeURIComponent(note)}`
  )
  return parseJsonResponse(res, 'GET /categories/suggest failed')
}

export async function uploadReceipt(transactionId, file) {
  const formData = new FormData()
  formData.append('file', file)

  const res = await apiFetch(`${API_BASE}/transactions/${transactionId}/receipt`, {
    method: 'POST',
    body: formData,
  })

  return parseJsonResponse(res, 'POST /transactions/{transaction_id}/receipt failed')
}

export async function saveBudget(payload) {
  const res = await apiFetch(`${API_BASE}/budget`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  return parseEmptyOrJsonResponse(res, 'POST /budget failed')
}

export async function saveCategoryBudget(payload) {
  const res = await apiFetch(`${API_BASE}/category-budgets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  return parseEmptyOrJsonResponse(res, 'POST /category-budgets failed')
}

export async function deleteCategoryBudget(categoryName) {
  const res = await apiFetch(
    `${API_BASE}/category-budgets/${encodeURIComponent(categoryName)}`,
    {
      method: 'DELETE',
    }
  )

  return parseEmptyOrJsonResponse(res, 'DELETE /category-budgets failed')
}
// Asks a plain-English question about the logged in user's own transactions.
export async function askMoney(question) {
  const res = await apiFetch(`${API_BASE}/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  })

  if (!res.ok) {
    throw new Error('I could not answer that right now. Please try again.')
  }

  return res.json()
}

// Numbers for the Insights page. period is one of: this_month, last_month,
// last_3_months, this_year, all_time.
export async function fetchStats(period) {
  const res = await apiFetch(`${API_BASE}/stats?period=${encodeURIComponent(period)}`)

  if (!res.ok) {
    throw new Error('Could not load your stats. Please try again.')
  }

  return res.json()
}
