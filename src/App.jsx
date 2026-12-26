import { useEffect, useMemo, useRef, useState } from 'react'
import * as lib from './lib.js'

const { money, toPaise } = lib
const KEY = 'quote-stock-v1'
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const niceDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const newQuote = () => ({ id: uid(), date: new Date().toISOString(), customer: '', phone: '', delivery: '', otherState: false, status: 'Draft', lines: [] })

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (lib.isBackup(saved)) return saved
  } catch { /* nothing saved yet, or storage is blocked */ }
  return lib.sample
}

export default function App() {
  const [data, setData] = useState(load)
  const [tab, setTab] = useState('quote')
  const [quote, setQuote] = useState(newQuote)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(data)) }
    catch { setNotice('This browser could not save your changes. Download a backup from Shop.') }
  }, [data])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(t)
  }, [notice])

  const lowCount = data.items.filter(lib.isLow).length
  const open = (q) => { setQuote(q); setTab('quote'); window.scrollTo(0, 0) }
  const tabs = [['quote', 'Quote'], ['orders', 'Saved'], ['stock', 'Stock', lowCount], ['shop', 'Shop']]

  return (
    <div className="app">
      <header className="top">
        <strong className="shopname">{data.shop.name || 'Your shop'}</strong>
        <nav aria-label="Main">
          {tabs.map(([id, label, count]) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
              {label}{count ? <span className="count" title={`${count} items low`}>{count}</span> : null}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {tab === 'quote' && <QuoteTab {...{ data, setData, quote, setQuote, setNotice }} />}
        {tab === 'orders' && <SavedTab {...{ data, setData, open, setNotice }} current={quote} startNew={() => open(newQuote())} />}
        {tab === 'stock' && <StockTab {...{ data, setData, setNotice }} />}
        {tab === 'shop' && <ShopTab {...{ data, setData, setNotice }} reset={() => setQuote(newQuote())} />}
      </main>
      <div className="notice" role="status">{notice && <span>{notice}</span>}</div>
    </div>
  )
}

function Field({ label, className = '', ...input }) {
  return <label className={`field ${className}`}><span>{label}</span><input {...input} /></label>
}

/* ---------- Quote ---------- */

function QuoteTab({ data, setData, quote, setQuote, setNotice }) {
  const { shop, items } = data
  const saved = data.quotes.find((q) => q.id === quote.id)
  const locked = saved?.status === 'Confirmed'
  const set = (patch) => setQuote((q) => ({ ...q, ...patch }))
  const setLine = (id, patch) => setQuote((q) => ({ ...q, lines: q.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) }))
  const total = lib.quoteTotal(quote)
  const short = locked ? [] : lib.shortages(items, quote)
  const badPhone = quote.phone.trim() !== '' && !lib.whatsappNumber(quote.phone)

  const addItem = (item) => set({
    lines: [...quote.lines, { id: uid(), itemId: item.id, name: item.name, unit: item.unit, rate: item.rate, gst: item.gst, areaPerBox: item.areaPerBox, qty: 1, discount: '', area: '' }],
  })

  // Returns the saved quote with its number, or null when there is nothing to save.
  const save = (sending) => {
    if (!quote.lines.some((l) => Number(l.qty) > 0)) { setNotice('Add at least one item with a quantity.'); return null }
    if (locked) return saved
    const next = lib.saveQuote(data, { ...quote, status: sending && (saved?.status ?? 'Draft') === 'Draft' ? 'Sent' : saved?.status || 'Draft' })
    const done = next.quotes.find((q) => q.id === quote.id)
    setData(next); setQuote(done)
    return done
  }
  const share = () => {
    const q = save(true)
    if (!q) return
    const to = lib.whatsappNumber(q.phone)
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(lib.whatsappText(shop, q))}`, '_blank', 'noopener')
  }
  const print = () => { if (save()) setTimeout(() => window.print(), 60) }

  return (
    <div className="quote">
      <section className="edit" aria-label="Make a quote">
        <div className="titlerow">
          <h1>{saved ? `Quote ${saved.no}` : 'New quote'}</h1>
          {(saved || quote.lines.length > 0) && <button className="plain" onClick={() => {
            if (!saved && quote.lines.length && !confirm('Clear this quote? It has not been saved.')) return
            setQuote(newQuote())
          }}>Start new</button>}
        </div>
        {locked && <p className="note">This order is confirmed and its stock is taken out. To change it, move it back to Sent in Saved.</p>}
        <fieldset disabled={locked}>
          <div className="pair">
            <Field label="Customer" value={quote.customer} autoComplete="off" onChange={(e) => set({ customer: e.target.value })} />
            <Field label="WhatsApp number" type="tel" inputMode="tel" value={quote.phone} autoComplete="off" aria-invalid={badPhone} onChange={(e) => set({ phone: e.target.value })} />
          </div>
          {badPhone && <p className="error">Enter a 10-digit mobile number, or leave it empty and pick the chat in WhatsApp.</p>}
          <ItemPicker items={items} onPick={addItem} browse={!quote.lines.length} />
          {quote.lines.map((l) => <Line key={l.id} line={l} wastage={shop.wastage} change={(p) => setLine(l.id, p)} remove={() => set({ lines: quote.lines.filter((x) => x.id !== l.id) })} />)}
          {quote.lines.length > 0 && (
            <div className="pair extras">
              <Field label="Delivery ₹" type="number" min="0" inputMode="decimal" value={quote.delivery} onChange={(e) => set({ delivery: e.target.value })} />
              <label className="check"><input type="checkbox" checked={quote.otherState} onChange={(e) => set({ otherState: e.target.checked })} /> Customer is in another state (IGST)</label>
            </div>
          )}
        </fieldset>
        {short.map((s) => <p className="error" key={s.name}>Only {s.have} {s.unit} of {s.name} in stock. This quote needs {s.need}.</p>)}
      </section>

      <Paper shop={shop} quote={quote} total={total} />

      <div className="totalbar">
        <div className="sum"><span>Total with GST</span><strong>{money(total.total)}</strong></div>
        <div className="actions">
          {!locked && <button onClick={() => { const q = save(); if (q) setNotice(`Quote ${q.no} saved.`) }}>Save</button>}
          <button onClick={print}>Print or PDF</button>
          <button className="go" onClick={share}>Send on WhatsApp</button>
        </div>
      </div>
    </div>
  )
}

function ItemPicker({ items, onPick, browse }) {
  const [text, setText] = useState('')
  const input = useRef(null)
  const found = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean)
    return items.filter((i) => words.every((w) => i.name.toLowerCase().includes(w))).slice(0, 6)
  }, [items, text])
  const show = browse || text.trim() !== '' // once a quote has items, the list opens only while searching
  const pick = (item) => { onPick(item); setText(''); input.current?.focus() }
  return (
    <div className="picker">
      <label className="field"><span>Add an item</span>
        <input ref={input} type="search" placeholder="Type tile, wire, switch" value={text} autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && text && found[0]) { e.preventDefault(); pick(found[0]) } }} />
      </label>
      {show && found.length > 0 && <ul>
        {found.map((i) => (
          <li key={i.id}><button type="button" onClick={() => pick(i)}>
            <span>{i.name}</span><span className="num">{money(toPaise(i.rate))} per {i.unit}</span>
          </button></li>
        ))}
      </ul>}
      {show && !found.length && <p className="note">{items.length ? 'No item matches. Check the spelling or add it in Stock.' : 'Your stock list is empty. Add items in Stock first.'}</p>}
    </div>
  )
}

function Line({ line, wastage, change, remove }) {
  return (
    <div className="line">
      <div className="titlerow"><h2>{line.name}</h2><button type="button" className="plain" onClick={remove} aria-label={`Remove ${line.name}`}>Remove</button></div>
      <div className="fields">
        {line.areaPerBox > 0 && <Field label="Floor area sq ft" className="area" type="number" min="0" inputMode="decimal" value={line.area}
          onChange={(e) => { const area = e.target.value; const qty = lib.boxesForArea(area, wastage, line.areaPerBox); change(qty ? { area, qty } : { area }) }} />}
        <Field label={`Quantity (${line.unit})`} type="number" min="0" step="any" inputMode="decimal" value={line.qty} onChange={(e) => change({ qty: e.target.value, area: '' })} />
        <Field label="Rate ₹" type="number" min="0" step="any" inputMode="decimal" value={line.rate} onChange={(e) => change({ rate: e.target.value })} />
        <Field label="Discount %" type="number" min="0" max="100" step="any" inputMode="decimal" value={line.discount} onChange={(e) => change({ discount: e.target.value })} />
      </div>
      {line.area ? <p className="note">{line.area} sq ft with {Number(wastage) || 0}% extra for cutting, at {line.areaPerBox} sq ft per {line.unit}.</p> : null}
    </div>
  )
}

function Paper({ shop, quote, total }) {
  return (
    <article className="paper" aria-label="Quotation preview">
      <div className="paperhead">
        <div><h2>{shop.name}</h2>{shop.address && <p>{shop.address}</p>}{shop.phone && <p>Phone {shop.phone}</p>}{shop.gstin && <p>GSTIN {shop.gstin}</p>}</div>
        <div className="right"><p className="doc">Quotation {quote.no ?? ''}</p><p>{niceDate(quote.date)}</p></div>
      </div>
      {(quote.customer || quote.phone) && <p className="for">For {[quote.customer, quote.phone].filter(Boolean).join(', ')}</p>}
      {quote.lines.length ? (
        <table>
          <thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
          <tbody>{quote.lines.map((l) => (
            <tr key={l.id}><td>{l.name}<small>GST {Number(l.gst) || 0}%{Number(l.discount) > 0 ? `, ${Math.min(100, Number(l.discount))}% off` : ''}</small></td>
              <td>{Number(l.qty) || 0} {l.unit}</td><td>{money(toPaise(l.rate))}</td><td>{money(lib.lineTotal(l).taxable)}</td></tr>
          ))}</tbody>
          <tfoot>
            <Row label="Before GST" value={total.taxable} />
            {quote.otherState ? <Row label="IGST" value={total.igst} /> : <><Row label="CGST" value={total.cgst} /><Row label="SGST" value={total.sgst} /></>}
            {total.delivery > 0 && <Row label="Delivery" value={total.delivery} />}
            {total.roundOff !== 0 && <Row label="Round off" value={total.roundOff} />}
            <Row label="Total" value={total.total} className="grand" />
          </tfoot>
        </table>
      ) : <p className="empty">Pick an item and the quotation fills in here.</p>}
      <p className="terms">{shop.validDays ? `Prices valid for ${shop.validDays} days. ` : ''}{shop.terms}</p>
    </article>
  )
}
const Row = ({ label, value, className }) => <tr className={className}><th colSpan="3" scope="row">{label}</th><td>{money(value)}</td></tr>

/* ---------- Saved quotes ---------- */

function SavedTab({ data, setData, open, startNew, setNotice, current }) {
  const [text, setText] = useState('')
  const shown = data.quotes.filter((q) => `${q.no} ${q.customer} ${q.phone}`.toLowerCase().includes(text.trim().toLowerCase()))
  const waiting = data.quotes.filter((q) => q.status === 'Sent').reduce((s, q) => s + lib.quoteTotal(q).total, 0)

  const change = (q, status) => {
    const short = status === 'Confirmed' ? lib.shortages(data.items, q) : []
    if (short.length && !confirm(`Not enough stock:\n${short.map((s) => `${s.name}: need ${s.need}, have ${s.have}`).join('\n')}\n\nConfirm anyway?`)) return
    setData(lib.setStatus(data, q.id, status))
    if (status === 'Confirmed') setNotice(`Quote ${q.no} confirmed. Stock is updated.`)
    else if (q.status === 'Confirmed') setNotice(`Quote ${q.no} reopened. Stock is put back.`)
  }
  const remove = (q) => {
    if (!confirm(`Delete quote ${q.no}? This cannot be undone.`)) return
    setData({ ...data, quotes: data.quotes.filter((x) => x.id !== q.id) })
    if (current.id === q.id) startNew()
  }
  if (!data.quotes.length) return <section className="page"><h1>Saved quotes</h1><p className="note">Quotes you save or send show up here.</p><button className="go" onClick={startNew}>Make a quote</button></section>
  return (
    <section className="page">
      <h1>Saved quotes</h1>
      {waiting > 0 && <p>{money(waiting)} in sent quotes is waiting for an answer.</p>}
      <Field label="Find by name, phone or number" type="search" value={text} onChange={(e) => setText(e.target.value)} />
      <ul className="rows">
        {shown.map((q) => (
          <li key={q.id}>
            <div className="main"><strong>{q.customer || 'No name'}</strong><small>Quote {q.no}, {niceDate(q.date)}</small></div>
            <span className="num big">{money(lib.quoteTotal(q).total)}</span>
            <select value={q.status} aria-label={`Status of quote ${q.no}`} data-status={q.status} onChange={(e) => change(q, e.target.value)}>
              {['Draft', 'Sent', 'Confirmed', 'Lost'].map((s) => <option key={s}>{s}</option>)}
            </select>
            <div className="actions"><button onClick={() => open(q)}>Open</button>{q.status !== 'Confirmed' && <button className="plain" onClick={() => remove(q)}>Delete</button>}</div>
          </li>
        ))}
      </ul>
      {!shown.length && <p className="note">No quote matches that search.</p>}
    </section>
  )
}

/* ---------- Stock ---------- */

const blank = { name: '', unit: 'box', rate: '', gst: 18, stock: '', lowAt: '', areaPerBox: '' }

function StockTab({ data, setData, setNotice }) {
  const [editing, setEditing] = useState(null)
  const [lowOnly, setLowOnly] = useState(false)
  const low = data.items.filter(lib.isLow)
  const items = lowOnly ? low : data.items
  const submit = (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const item = { id: editing.id || uid(), name: f.name.trim(), unit: f.unit.trim(), rate: +f.rate, gst: +f.gst, stock: +f.stock, lowAt: +f.lowAt, areaPerBox: +f.areaPerBox }
    if (!item.name || !item.unit) return setNotice('Enter the item name and unit.')
    setData({ ...data, items: editing.id ? data.items.map((i) => (i.id === item.id ? item : i)) : [...data.items, item] })
    setEditing(null); setNotice(`${item.name} saved.`)
  }
  const receive = (item) => {
    const n = Number(prompt(`How many ${item.unit} of ${item.name} came in?`))
    if (!(n > 0)) return
    setData({ ...data, items: data.items.map((i) => (i.id === item.id ? { ...i, stock: i.stock + n } : i)) })
    setNotice(`Added ${n} ${item.unit}.`)
  }
  if (editing) return (
    <section className="page">
      <h1>{editing.id ? 'Edit item' : 'Add item'}</h1>
      <form onSubmit={submit} className="form">
        <Field label="Item name" className="wide" name="name" required autoFocus defaultValue={editing.name} />
        <Field label="Sold by (box, bag, pc)" name="unit" required defaultValue={editing.unit} />
        <Field label="Rate before GST ₹" name="rate" type="number" min="0" step="any" required defaultValue={editing.rate} />
        <Field label="GST %" name="gst" type="number" min="0" max="100" step="any" required defaultValue={editing.gst} />
        <Field label="In stock now" name="stock" type="number" step="any" required defaultValue={editing.stock} />
        <Field label="Warn me at" name="lowAt" type="number" min="0" step="any" defaultValue={editing.lowAt} />
        <Field label="Tiles only: sq ft per box" name="areaPerBox" type="number" min="0" step="any" defaultValue={editing.areaPerBox || ''} />
        <div className="actions wide"><button className="go">Save item</button><button type="button" onClick={() => setEditing(null)}>Cancel</button>
          {editing.id && <button type="button" className="plain" onClick={() => { if (confirm(`Delete ${editing.name}? Old quotes keep their copy.`)) { setData({ ...data, items: data.items.filter((i) => i.id !== editing.id) }); setEditing(null) } }}>Delete item</button>}</div>
      </form>
    </section>
  )
  return (
    <section className="page">
      <div className="titlerow"><h1>Stock</h1><button className="go" onClick={() => setEditing(blank)}>Add item</button></div>
      {low.length > 0 && <label className="check"><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Show only the {low.length} running low</label>}
      <ul className="rows stock">
        {items.map((i) => (
          <li key={i.id}>
            <div className="main"><strong>{i.name}</strong><small>{money(toPaise(i.rate))} per {i.unit}, GST {i.gst}%</small></div>
            <span className={`num big ${lib.isLow(i) ? 'lowstock' : ''}`}>{i.stock} {i.unit}{lib.isLow(i) && <small>Low, reorder at {i.lowAt}</small>}</span>
            <div className="actions"><button onClick={() => receive(i)}>Stock in</button><button className="plain" onClick={() => setEditing(i)}>Edit</button></div>
          </li>
        ))}
      </ul>
      {!items.length && <p className="note">{lowOnly ? 'Nothing is running low.' : 'Add the items you sell to start quoting.'}</p>}
    </section>
  )
}

/* ---------- Shop ---------- */

function ShopTab({ data, setData, setNotice, reset }) {
  const file = useRef(null)
  const field = (label, key, extra) => <Field label={label} value={data.shop[key] ?? ''} onChange={(e) => setData({ ...data, shop: { ...data.shop, [key]: e.target.value } })} {...extra} />
  const backup = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `shop-backup-${new Date().toISOString().slice(0, 10)}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const restore = async (e) => {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    let d
    try { d = JSON.parse(await f.text()) } catch { /* handled by the check below */ }
    if (!lib.isBackup(d)) return setNotice('That file is not a backup from this app.')
    if (confirm(`Replace everything here with ${d.items.length} items and ${d.quotes.length} quotes from the backup?`)) { setData(d); reset(); setNotice('Backup restored.') }
  }
  return (
    <section className="page">
      <h1>Shop details</h1>
      <p className="note">These print on every quotation. Changes save as you type.</p>
      <div className="form">
        {field('Shop name', 'name', { className: 'wide' })}
        {field('Address', 'address', { className: 'wide' })}
        {field('Phone', 'phone', { type: 'tel' })}
        {field('GSTIN', 'gstin')}
        {field('Quote valid for (days)', 'validDays', { type: 'number', min: 0 })}
        {field('Extra tiles for cutting %', 'wastage', { type: 'number', min: 0 })}
        {field('Terms', 'terms', { className: 'wide' })}
      </div>
      <h2>Backup</h2>
      <p>Everything is stored only in this browser. Clearing browser data erases it, so download a backup often.</p>
      <div className="actions"><button onClick={backup}>Download backup</button><button onClick={() => file.current.click()}>Restore backup</button></div>
      <input ref={file} type="file" accept=".json" hidden onChange={restore} />
    </section>
  )
}
