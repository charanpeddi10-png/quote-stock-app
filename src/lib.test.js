import test from 'node:test'
import assert from 'node:assert/strict'
import { boxesForArea, lineTotal, quoteTotal, setStatus, saveQuote, shortages, whatsappNumber, whatsappText, money, isBackup, sample } from './lib.js'

const line = (o = {}) => ({ itemId: 'a', name: 'Tile', unit: 'box', qty: 10, rate: 100, discount: 0, gst: 18, ...o })
const state = () => ({ nextNo: 5, shop: { name: 'Shop' }, items: [{ id: 'a', name: 'Tile', unit: 'box', stock: 50 }, { id: 'b', name: 'Wire', unit: 'coil', stock: 5 }], quotes: [{ id: 'q', no: 4, status: 'Draft', lines: [line({ qty: 10 }), line({ qty: 5 })] }] })

test('area becomes full boxes with wastage', () => {
  assert.equal(boxesForArea(200, 5, 15.5), 14) // 210 / 15.5 = 13.5
  assert.equal(boxesForArea(155, 0, 15.5), 10) // exact fit does not add a box
  assert.equal(boxesForArea(100, 10, 11), 10)
  assert.equal(boxesForArea(200, 5, 0), 0)
})
test('discount comes off before GST', () => {
  assert.deepEqual(lineTotal(line({ discount: 10 })), { gross: 100000, discount: 10000, taxable: 90000, gst: 16200, total: 106200 })
})
test('bad input never gives a negative or NaN amount', () => {
  assert.equal(lineTotal(line({ qty: -3 })).total, 0)
  assert.equal(lineTotal(line({ qty: 'abc' })).total, 0)
  assert.equal(lineTotal(line({ discount: 150 })).total, 0)
})
test('GST split always adds up, total is whole rupees', () => {
  const q = { delivery: 250, lines: [line({ qty: 3, rate: 33.33 }), line({ gst: 5, qty: 1, rate: 99.99 })] }
  const t = quoteTotal(q)
  assert.equal(t.cgst + t.sgst, t.gst)
  assert.equal(t.total % 100, 0)
  assert.equal(t.taxable + t.gst + t.delivery + t.roundOff, t.total)
  const other = quoteTotal({ ...q, otherState: true })
  assert.equal(other.igst, t.gst); assert.equal(other.cgst, 0); assert.equal(other.total, t.total)
})
test('confirming takes stock once, undoing returns it', () => {
  const a = setStatus(state(), 'q', 'Confirmed')
  assert.equal(a.items[0].stock, 35)
  assert.equal(a.items[1].stock, 5)
  assert.equal(setStatus(a, 'q', 'Confirmed').items[0].stock, 35)
  assert.equal(setStatus(a, 'q', 'Sent').items[0].stock, 50)
})
test('new quotes get the next number, confirmed ones are locked', () => {
  const s = saveQuote(state(), { id: 'n', status: 'Draft', lines: [] })
  assert.equal(s.quotes[0].no, 5); assert.equal(s.nextNo, 6)
  const c = setStatus(state(), 'q', 'Confirmed')
  assert.equal(saveQuote(c, { ...c.quotes[0], lines: [] }), c)
})
test('shortage adds up repeated lines', () => {
  const s = state(); s.items[0].stock = 12
  assert.deepEqual(shortages(s.items, s.quotes[0]), [{ name: 'Tile', unit: 'box', need: 15, have: 12 }])
})
test('WhatsApp number formats', () => {
  for (const p of ['9876543210', '+91 98765 43210', '098765 43210']) assert.equal(whatsappNumber(p), '919876543210')
  for (const p of ['', '12345', '1234567890', '98765432101']) assert.equal(whatsappNumber(p), '')
  assert.equal(whatsappNumber('9198765432'), '919198765432') // a mobile that itself starts with 91
})
test('WhatsApp message carries the right total', () => {
  const m = whatsappText({ name: 'Shop', validDays: 7 }, { no: 3, customer: 'Ravi', lines: [line()] })
  assert.match(m, /\*Total: ₹1,180\*/); assert.match(m, /Quotation 3 for Ravi/)
})
test('Indian number format', () => { assert.equal(money(12345678900), '₹12,34,56,789'); assert.equal(money(-28), '-₹0.28') })
test('backup check', () => { assert.ok(isBackup(sample)); assert.ok(!isBackup({})); assert.ok(!isBackup(null)) })
