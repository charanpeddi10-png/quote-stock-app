// All business rules live here, with no React, so they can be tested on their own.
// Money is kept in paise (whole numbers) to avoid decimal rounding errors.

export const toPaise = (rupees) => Math.round((Number(rupees) || 0) * 100)

export const money = (paise) =>
  (paise < 0 ? '-₹' : '₹') + (Math.abs(paise) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: paise % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  })

const num = (v) => Math.max(0, Number(v) || 0)

// Tiles sell by the box. Turn a floor area into full boxes, with extra for cutting waste.
export function boxesForArea(area, wastagePercent, areaPerBox) {
  if (!num(area) || !num(areaPerBox)) return 0
  const needed = (num(area) * (100 + num(wastagePercent))) / 100 / num(areaPerBox)
  return Math.ceil(Number(needed.toFixed(6)))
}

export function lineTotal(line) {
  const gross = Math.round(num(line.qty) * toPaise(num(line.rate)))
  const discount = Math.round((gross * Math.min(100, num(line.discount))) / 100)
  const taxable = gross - discount
  const gst = Math.round((taxable * num(line.gst)) / 100)
  return { gross, discount, taxable, gst, total: taxable + gst }
}

export function quoteTotal(quote) {
  const sum = { gross: 0, discount: 0, taxable: 0, gst: 0 }
  for (const line of quote.lines) {
    const t = lineTotal(line)
    for (const key in sum) sum[key] += t[key]
  }
  const delivery = toPaise(num(quote.delivery))
  const exact = sum.taxable + sum.gst + delivery
  const total = Math.round(exact / 100) * 100
  // Same state: half CGST, half SGST. Other state: all IGST.
  const cgst = quote.otherState ? 0 : Math.floor(sum.gst / 2)
  const sgst = quote.otherState ? 0 : sum.gst - cgst
  return { ...sum, delivery, cgst, sgst, igst: quote.otherState ? sum.gst : 0, roundOff: total - exact, total }
}

export const isLow = (item) => num(item.stock) <= num(item.lowAt)

// How much of each item the quote needs, adding up repeated lines.
function needs(quote) {
  const map = new Map()
  for (const l of quote.lines) map.set(l.itemId, (map.get(l.itemId) || 0) + num(l.qty))
  return map
}

export function shortages(items, quote) {
  const need = needs(quote)
  return items
    .filter((i) => (need.get(i.id) || 0) > num(i.stock))
    .map((i) => ({ name: i.name, unit: i.unit, need: need.get(i.id), have: num(i.stock) }))
}

const round3 = (n) => Math.round(n * 1000) / 1000

const moveStock = (items, quote, direction) => {
  const need = needs(quote)
  return items.map((i) =>
    need.has(i.id) ? { ...i, stock: round3((Number(i.stock) || 0) + direction * need.get(i.id)) } : i)
}

// Stock goes down once when an order is confirmed, and comes back if that is undone.
export function setStatus(state, quoteId, status) {
  const quote = state.quotes.find((q) => q.id === quoteId)
  if (!quote || quote.status === status) return state
  let items = state.items
  if (status === 'Confirmed') items = moveStock(items, quote, -1)
  if (quote.status === 'Confirmed') items = moveStock(items, quote, 1)
  return { ...state, items, quotes: state.quotes.map((q) => (q.id === quoteId ? { ...q, status } : q)) }
}

export function saveQuote(state, quote) {
  const old = state.quotes.find((q) => q.id === quote.id)
  if (old?.status === 'Confirmed') return state // confirmed orders are locked
  if (old) return { ...state, quotes: state.quotes.map((q) => (q.id === quote.id ? quote : q)) }
  return { ...state, nextNo: state.nextNo + 1, quotes: [{ ...quote, no: state.nextNo }, ...state.quotes] }
}

// 10-digit Indian mobile, with or without +91 or a leading 0. Returns '' if it is not one.
export function whatsappNumber(phone) {
  const digits = String(phone).replace(/\D/g, '').replace(/^(?:91(?=\d{10}$)|0(?=\d{10}$))/, '')
  return /^[6-9]\d{9}$/.test(digits) ? '91' + digits : ''
}

export function whatsappText(shop, quote) {
  const t = quoteTotal(quote)
  const lines = quote.lines.map((l, i) =>
    `${i + 1}. ${l.name}\n    ${l.qty} ${l.unit} x ${money(toPaise(l.rate))}` +
    `${num(l.discount) ? ` less ${num(l.discount)}%` : ''} = ${money(lineTotal(l).taxable)}`)
  return [
    `*${shop.name}*`,
    `Quotation ${quote.no}${quote.customer ? ` for ${quote.customer}` : ''}`,
    '', ...lines, '',
    `GST: ${money(t.gst)}`,
    t.delivery ? `Delivery: ${money(t.delivery)}` : null,
    `*Total: ${money(t.total)}*`,
    shop.validDays ? `\nPrices valid for ${shop.validDays} days.` : null,
    shop.phone ? `Call: ${shop.phone}` : null,
  ].filter((x) => x !== null).join('\n')
}

export function isBackup(d) {
  return !!d && !!d.shop && typeof d.nextNo === 'number' && Array.isArray(d.items) && Array.isArray(d.quotes)
    && d.items.every((i) => i && i.id && typeof i.name === 'string')
    && d.quotes.every((q) => q && q.id && Array.isArray(q.lines))
}

export const sample = {
  nextNo: 1,
  shop: { name: 'Sample Tiles & Electricals', address: 'Your address here', phone: '', gstin: '', validDays: 7, wastage: 5, terms: 'Goods once sold are not taken back. Unloading is not included.' },
  // Sample rates for the demo only. Replace them with the shop's own prices.
  items: [
    { id: 'i1', name: 'Vitrified floor tile 600 x 600, ivory', unit: 'box', rate: 720, gst: 18, stock: 140, lowAt: 30, areaPerBox: 15.5 },
    { id: 'i2', name: 'Wall tile 300 x 450, white gloss', unit: 'box', rate: 310, gst: 18, stock: 18, lowAt: 25, areaPerBox: 8.7 },
    { id: 'i3', name: 'Tile adhesive 20 kg', unit: 'bag', rate: 360, gst: 18, stock: 64, lowAt: 20, areaPerBox: 0 },
    { id: 'i4', name: 'Copper wire 1.5 sq mm, 90 m', unit: 'coil', rate: 1650, gst: 18, stock: 42, lowAt: 10, areaPerBox: 0 },
    { id: 'i5', name: 'Modular switch 6A', unit: 'pc', rate: 48, gst: 18, stock: 380, lowAt: 100, areaPerBox: 0 },
    { id: 'i6', name: 'MCB 32A double pole', unit: 'pc', rate: 540, gst: 18, stock: 6, lowAt: 12, areaPerBox: 0 },
  ],
  quotes: [],
}
