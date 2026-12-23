import { describe, expect, it } from 'vitest'
import { findAmount, findDate, findMerchant, parseReceipt } from './receiptParser'

const today = new Date(2026, 11, 23) // Dec 23, 2026

const storeReceipt = `WALMART
Save money. Live better.
123 MAIN ST MANCHESTER NH
ST# 1234 OP# 009 TE# 03
GREAT VALUE MILK    3.48
BANANAS             1.12
SUBTOTAL           24.10
TAX 1  0.00%        0.00
TOTAL              24.10
CASH TEND          40.00
CHANGE DUE         15.90
12/18/26 14:32:10`

describe('parseReceipt', () => {
  it('reads a normal store receipt', () => {
    expect(parseReceipt(storeReceipt, today)).toEqual({
      amount: 24.1,
      date: '2026-12-18',
      merchant: 'Walmart',
    })
  })

  it('uses the total before the tip on a restaurant receipt', () => {
    const text = `Joe's Diner
45 Elm Street
Server: Amy   Table 12
Chicken Sandwich   14.50
Iced Tea            3.25
Subtotal           17.75
Tax                 1.07
Total              18.82
Tip                 3.50
Total With Tip     22.32`
    expect(findAmount(text)).toBe(18.82)
    expect(findMerchant(text)).toBe("Joe's Diner")
  })

  it('does not read gallons or price per gallon as money', () => {
    const text = `SHELL
Pump 04  Regular
Gallons 9.532
Price/Gal $3.399
Fuel Total $32.40
Date 12-20-2026`
    expect(parseReceipt(text, today)).toEqual({
      amount: 32.4,
      date: '2026-12-20',
      merchant: 'Shell',
    })
  })

  it('returns nothing for empty text', () => {
    expect(parseReceipt('', today)).toEqual({ amount: null, date: null, merchant: null })
  })
})

describe('findAmount', () => {
  it('ignores subtotal, tax rates and savings lines', () => {
    const text = `Subtotal 20.00
Tax 7.5% 1.50
Total Savings 2.00
Total 21.50`
    expect(findAmount(text)).toBe(21.5)
  })

  it('reads a comma as the decimal point', () => {
    expect(findAmount('Total 18,82')).toBe(18.82)
  })

  it('reads amounts with thousands separators', () => {
    expect(findAmount('TOTAL $1,234.56')).toBe(1234.56)
  })

  it('takes the amount from the next line when it was split', () => {
    expect(findAmount('TOTAL\n$18.82\nCASH 20.00')).toBe(18.82)
  })

  it('returns null when there is no total line', () => {
    expect(findAmount('Latte 4.50\nMuffin 3.25\nVISA 7.75')).toBeNull()
  })

  it('accepts a zero instead of the letter o in TOTAL', () => {
    expect(findAmount('T0TAL 9.99')).toBe(9.99)
  })
})

describe('findDate', () => {
  it('reads month first dates', () => {
    expect(findDate('Date 12/18/2026', today)).toBe('2026-12-18')
    expect(findDate('12-18-26', today)).toBe('2026-12-18')
  })

  it('reads day first dates when the first number is over 12', () => {
    expect(findDate('18/12/2026', today)).toBe('2026-12-18')
  })

  it('reads year first and written out dates', () => {
    expect(findDate('2026-12-18 14:32', today)).toBe('2026-12-18')
    expect(findDate('Dec 18, 2026', today)).toBe('2026-12-18')
    expect(findDate('December 18th 2026', today)).toBe('2026-12-18')
  })

  it('skips dates in the future and dates that do not exist', () => {
    expect(findDate('12/18/2027', today)).toBeNull()
    expect(findDate('02/31/2026', today)).toBeNull()
  })

  it('takes the first valid date on the receipt', () => {
    expect(findDate('Printed 12/22/2026\nReturn by 01/05/2027', today)).toBe('2026-12-22')
  })
})

describe('findMerchant', () => {
  it('skips receipt headings and addresses', () => {
    const text = `*** RECEIPT ***
123 Main Street
Whole Foods Market`
    expect(findMerchant(text)).toBe('Whole Foods Market')
  })

  it('turns all capital letters into normal capitals', () => {
    expect(findMerchant("MCDONALD'S\n12 Elm St")).toBe("Mcdonald's")
  })

  it('returns null when nothing looks like a name', () => {
    expect(findMerchant('12.50\n(603) 555-0101')).toBeNull()
  })

  it('uses the thanks for shopping line when the logo is read badly', () => {
    // text as the reader returned it for a real grocery receipt
    const text = `& RA prothers
292 Daniel Webste ighway
7 603-888-8009
4% ANY SUGGESTIONG?
TOTAL $41.59
RETURN POLICY:
THANKS FOR SHOPPING
AT PATEL BROTHERS`
    expect(findMerchant(text)).toBe('Patel Brothers')
  })

  it('reads the store from a thanks line on one row', () => {
    expect(findMerchant('Thank you for visiting Blue Door Cafe!')).toBe('Blue Door Cafe')
  })

  it('skips a header that is mostly not words', () => {
    expect(findMerchant('& RA prothers\nHL) Bro\n12.50')).toBeNull()
  })

  it('skips lines that ask for feedback', () => {
    expect(findMerchant('ANY SUGGESTIONS\nPLEASE CONTACT: us\nCorner Cafe')).toBe('Corner Cafe')
  })
})
