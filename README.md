# Quotes and stock

A quotation and stock app for building-material shops (tiles, electrical, hardware). It runs in the browser on a phone or laptop, with no login and no server.

**Live app:** https://charanpeddi10-png.github.io/quote-stock-app/

## What it does

- Makes a GST quotation with per-item discounts, delivery and round-off
- Turns a floor area into full tile boxes, with extra for cutting
- Opens WhatsApp with the quotation written out, or prints it to PDF
- Takes stock out once when an order is confirmed, and puts it back if that is undone
- Warns when an item is running low or a quote needs more than the shop has
- Backs up and restores everything as one file

The items and rates in the app are samples. Replace them with real ones.

## Run it

```
npm install
npm run dev
npm test
npm run build
```

## How the code is organised

- `src/lib.js` holds the rules: totals, GST, stock movement, WhatsApp text. It has no React in it, so it can be tested alone.
- `src/lib.test.js` tests those rules.
- `src/App.jsx` holds the screens.

Money is stored in paise as whole numbers, because decimals like 0.1 + 0.2 do not add up exactly in JavaScript.

## Limits

Data stays in one browser on one device, so two phones do not share stock yet. That needs a login and a database.

Built with React, Vite and AI coding tools.
