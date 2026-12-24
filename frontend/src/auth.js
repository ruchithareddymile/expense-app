// Keeps the login ticket (token) in the browser so a refresh does not log you out.
const SESSION_KEY = 'whered-it-go-session'

export function getSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY))
    return saved && saved.token && saved.email ? saved : null
  } catch {
    return null
  }
}

export function saveSession(session) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // if the browser blocks storage, the login just lasts until the page is closed
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // nothing to clear
  }
}
