// Finds the amount, date and store name in the text that was read from a receipt photo.
// The text is never perfect (the reader can mix up characters), so every function returns
// null when it is not sure, and the form lets the user fix whatever was found.

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}

function pad(n) {
  return String(n).padStart(2, '0')
}

function toIsoDate(year, month, day) {
  const fullYear = year < 100 ? year + 2000 : year
  const d = new Date(fullYear, month - 1, day)
  const isRealDate =
    d.getFullYear() === fullYear && d.getMonth() === month - 1 && d.getDate() === day
  return isRealDate ? `${fullYear}-${pad(month)}-${pad(day)}` : null
}

export function findDate(text, today = new Date()) {
  const todayIso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  const found = []

  // 2026-12-18
  for (const m of text.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) {
    found.push({ index: m.index, iso: toIsoDate(Number(m[1]), Number(m[2]), Number(m[3])) })
  }

  // 12/18/2026, 12-18-26, 12.18.2026 (month first, like US receipts)
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) {
    const first = Number(m[1])
    const second = Number(m[2])
    const year = Number(m[3])
    // if the first number can't be a month, the receipt puts the day first
    const iso = first > 12 ? toIsoDate(year, second, first) : toIsoDate(year, first, second)
    found.push({ index: m.index, iso })
  }

  // Dec 18, 2026 or December 18th 2026
  for (const m of text.matchAll(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi
  )) {
    const month = MONTHS[m[1].toLowerCase()]
    found.push({ index: m.index, iso: toIsoDate(Number(m[3]), month, Number(m[2])) })
  }

  // the first real date on the receipt that is not in the future
  found.sort((a, b) => a.index - b.index)
  const match = found.find((f) => f.iso && f.iso <= todayIso)
  return match ? match.iso : null
}

// numbers like 24.10, 1,234.56 or 24,10 (the reader sometimes turns a dot into a comma).
// A % right after the number means it is a tax rate, not money.
function moneyValues(line) {
  const values = []
  for (const m of line.matchAll(/(?:^|[^\d])(\d{1,3}(?:,\d{3})+|\d+)[.,](\d{2})(?![\d%])/g)) {
    values.push(Number(`${m[1].replace(/,/g, '')}.${m[2]}`))
  }
  return values
}

const TOTAL_WORD = /\b(grand\s*total|total\s*due|amount\s*due|balance\s*due|t[o0]tal)\b/i
// lines that have the word total but are not the amount to pay
const NOT_THE_TOTAL = /sub\s*-?\s*total|tax|savings|saved|discount|items?|qty|quantity|points|tip|gratuity|tender/i

export function findAmount(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!TOTAL_WORD.test(line) || NOT_THE_TOTAL.test(line)) continue

    let values = moneyValues(line)
    // sometimes the amount ends up on the next line
    if (values.length === 0 && lines[i + 1] && !TOTAL_WORD.test(lines[i + 1])) {
      values = moneyValues(lines[i + 1])
    }
    if (values.length > 0) {
      // the last number on a total line is the amount (the first can be a count)
      return values[values.length - 1]
    }
  }

  return null
}

// lines near the top that are not the store name
const NOT_A_NAME = /receipt|invoice|welcome|thank|survey|www\.|http|@|\?|\.com|\btel\b|phone|store\s*(#|no)|order\s*#|cashier|server|table|guest|\bdate\b|\btime\b|\bvat\b|suggest|contact|please|question|comment|feedback/i

function tidyName(line) {
  let name = line.replace(/[^A-Za-z0-9&'.,\- ]/g, ' ').replace(/\s+/g, ' ').trim()
  // WALMART SUPERCENTER -> Walmart Supercenter
  if (name === name.toUpperCase()) {
    name = name.toLowerCase().replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase())
  }
  return name.slice(0, 40)
}

// A real name is made of real words. The reader often turns a fancy logo into
// things like "& RA prothers", where most of the pieces are not words.
function looksLikeWords(line) {
  const pieces = line.split(/\s+/).filter(Boolean)
  const words = pieces.filter((piece) => (piece.match(/[A-Za-z]/g) || []).length >= 3)
  return pieces.length > 0 && words.length / pieces.length >= 0.6
}

// Most receipts end with "Thanks for shopping at <store>". That line is printed in plain
// letters, so it is read much better than the logo at the top.
const THANKS_LINE = /thank(?:s|\s*you)\s+for\s+(?:shopping|visiting|dining|choosing|eating|stopping)\s*(?:at|with|in)?\s*(.*)$/i

function merchantFromThanksLine(lines) {
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(THANKS_LINE)
    if (!match) continue

    let name = match[1].trim()
    // the store name can be on the next line: "THANKS FOR SHOPPING" / "AT PATEL BROTHERS"
    if (!name && lines[i + 1]) name = lines[i + 1].replace(/^(at|with|in)\s+/i, '')
    name = name.replace(/[!.\s]+$/, '')

    if ((name.match(/[A-Za-z]/g) || []).length >= 3 && looksLikeWords(name)) {
      return tidyName(name)
    }
  }
  return null
}

export function findMerchant(text) {
  const allLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

  const fromThanks = merchantFromThanksLine(allLines)
  if (fromThanks) return fromThanks

  for (const line of allLines.slice(0, 8)) {
    const letters = (line.match(/[A-Za-z]/g) || []).length
    const characters = line.replace(/\s/g, '').length

    if (letters < 3) continue
    if (letters / characters < 0.6) continue // mostly numbers or symbols
    if (/^\d/.test(line)) continue // starts like an address: 123 Main St
    if (NOT_A_NAME.test(line)) continue
    if (!looksLikeWords(line)) continue

    return tidyName(line)
  }

  return null
}

export function parseReceipt(text, today = new Date()) {
  return {
    amount: findAmount(text),
    date: findDate(text, today),
    merchant: findMerchant(text),
  }
}
