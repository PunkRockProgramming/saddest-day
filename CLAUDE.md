# CLAUDE.md

## What this is

Saddest Day 2026 — Boston trip planning site. Static HTML/CSS/JS, no build step. Shared with Matt, Sean, and Jaron for browsing/planning a trip around the Saddest Day hardcore festival (Dec 11–14, 2026, at Roadrunner in Brighton).

Three files:

- `index.html` — markup + all inline CSS (Grimoire-style dark theme with punk/zine aesthetic)
- `data.js` — `const PLACES_DATA = {...}` — full trip data, single source of truth
- `app.js` — all application logic

## Running it

Open `index.html` directly in a browser. No server, no install.

## Deployment

Push to a GitHub repo, enable GitHub Pages. No build step needed — `index.html` is at the root.

## Data model (`data.js`)

`PLACES_DATA.places` is a flat array of place objects:

```js
{
  id: string,               // kebab-case, unique
  name: string,
  category: string,         // one of PLACES_DATA.categories
  city: string,             // one of PLACES_DATA.cities
  address: string,
  lat: number | null,       // null = no confirmed coords, won't appear on map
  lng: number | null,
  hours: string,
  price: string,
  description: string,
  why: string,
  tags: string[],
  status: string,           // free-form; "UNVERIFIED" / "needs..." triggers visual warning
}
```

`PLACES_DATA.categories` and `PLACES_DATA.cities` are the canonical filter lists — derived from these, not from the places array.

To add a place: append to `places`, using an existing category/city or add the new value to the top-level arrays.

## Status flagging

`app.js:statusClass()` inspects the `status` field with regexes:
- Contains "unverified" or "possibly closed" → red ⚠ warning
- Contains "needs…verify/follow/address/hours" → gold ! caution
- Contains "not visitable/informational only/historical only" → muted ◦ info

Status banners appear in the detail panel. Status-flagged cards get a colored left border.

## Design

DIY punk/zine aesthetic: `Bebas Neue` (headers), `Special Elite` (body), `Courier Prime` (mono/labels). Dark background (#0c0c0c), off-white text (#f0e8d4), red accent (#cc1111).

Map uses CartoDB dark tiles via Leaflet — no API key needed.
