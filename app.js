'use strict';

const places = PLACES_DATA.places;
const categories = PLACES_DATA.categories;
const cities = PLACES_DATA.cities;

const CATEGORY_COLORS = {
  itinerary:    '#f5f0e6',
  venue:        '#ff2222',
  lodging:      '#ffd700',
  museum:       '#4499ff',
  folklore:     '#cc44ff',
  occult:       '#aa00ee',
  food:         '#44cc44',
  bar:          '#ff8800',
  records:      '#ff44aa',
  books:        '#00cccc',
  neighborhood: '#88bbff',
  history:      '#cc8844',
  activity:     '#88ff44',
  logistics:    '#888888',
};

const state = {
  view: 'list',
  filterCategory: '',
  filterCity: '',
  search: '',
  mapFilterCategory: '',
  activeId: null,
};

let mapInstance = null;
let mapMarkers = {};

// DOM refs
const $ = id => document.getElementById(id);
const listView          = $('list-view');
const mapView           = $('map-view');
const cardGrid          = $('card-grid');
const detailPanel       = $('detail-panel');
const detailContent     = $('detail-content');
const detailOverlay     = $('detail-overlay');
const searchInput       = $('search');
const filterCategoryEl  = $('filter-category');
const filterCityEl      = $('filter-city');
const mapFilterCatEl    = $('map-filter-category');
const resultCount       = $('result-count');
const mapPinCount       = $('map-pin-count');
const btnList           = $('btn-list');
const btnMap            = $('btn-map');
const btnSurprise       = $('btn-surprise');
const btnClear          = $('btn-clear');
const detailClose       = $('detail-close');
const legendItemsEl     = $('legend-items');

// ── Filtering ──────────────────────────────────────────────────────────

function filtered(catOverride) {
  const cat = catOverride !== undefined ? catOverride : state.filterCategory;
  return places.filter(p => {
    if (cat && p.category !== cat) return false;
    if (state.filterCity && p.city !== state.filterCity) return false;
    if (state.search) {
      const q = state.search.toLowerCase();
      const hay = [p.name, p.description, p.why || '', ...(p.tags || [])].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function mapFiltered() {
  return filtered(state.mapFilterCategory).filter(p => p.lat != null && p.lng != null);
}

// ── Status helpers ─────────────────────────────────────────────────────

function statusClass(status) {
  const s = (status || '').toLowerCase();
  if (/unverified|possibly closed/.test(s)) return 'bad';
  if (/needs.*(verif|follow|address|hours)|verify before|seasonal hours/.test(s)) return 'warn';
  if (/not visitable|informational only|historical.*only/.test(s)) return 'info';
  return '';
}

function statusFlag(status) {
  const sc = statusClass(status);
  if (sc === 'bad')  return '<span class="status-flag flag-bad" title="Unverified">⚠</span>';
  if (sc === 'warn') return '<span class="status-flag flag-warn" title="Verify before relying on this">!</span>';
  if (sc === 'info') return '<span class="status-flag flag-info" title="Informational only">◦</span>';
  return '';
}

// ── Escape ─────────────────────────────────────────────────────────────

function esc(s) {
  return (s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Grouping helpers ───────────────────────────────────────────────────

function locationBucket(p) {
  if (p.category === 'itinerary') return 'plan';
  return p.city === 'Salem' ? 'salem' : 'boston';
}

const LOCATION_ORDER = ['plan', 'boston', 'salem'];
const LOCATION_LABELS = { plan: 'Trip Plan', boston: 'Boston Area', salem: 'Salem' };

// ── List rendering ─────────────────────────────────────────────────────

function renderList() {
  const items = filtered();
  resultCount.textContent = `${items.length} / ${places.length} places`;

  if (!items.length) {
    cardGrid.innerHTML = '<div class="empty-state">No places match the current filters.</div>';
    return;
  }

  // Build location → category → places structure
  const groups = {};
  items.forEach(p => {
    const loc = locationBucket(p);
    if (!groups[loc]) groups[loc] = {};
    if (!groups[loc][p.category]) groups[loc][p.category] = [];
    groups[loc][p.category].push(p);
  });

  let html = '';

  LOCATION_ORDER.forEach(loc => {
    if (!groups[loc]) return;
    const locCats = groups[loc];
    const count = Object.values(locCats).reduce((s, arr) => s + arr.length, 0);

    html += `<section class="location-group">
<div class="location-header">
  <span class="location-label">${LOCATION_LABELS[loc]}</span>
  <span class="location-count">${count} place${count !== 1 ? 's' : ''}</span>
</div>`;

    categories.forEach(cat => {
      if (!locCats[cat] || !locCats[cat].length) return;
      const color = CATEGORY_COLORS[cat] || '#666';

      html += `<div class="category-group">
<div class="category-header" style="--cat-color:${color}">
  <span class="cat-diamond" style="background:${color}"></span>
  <span class="category-header-label">${cat.toUpperCase()}</span>
</div>`;

      locCats[cat].forEach(p => {
        const sc = statusClass(p.status);
        const cardClass = sc ? `status-${sc}` : '';
        const tags = (p.tags || []).map(t => `<span class="tag">#${esc(t)}</span>`).join('');

        html += `<div class="place-card ${cardClass}" data-id="${p.id}" role="button" tabindex="0" style="--cat-color:${color}">
  <div class="card-row-top">
    <div class="card-name">${esc(p.name)}</div>
    ${statusFlag(p.status)}
  </div>
  <div class="card-city">${esc(p.city)}</div>
  <div class="card-desc">${esc(p.description)}</div>
  <div class="card-tags">${tags}</div>
</div>`;
      });

      html += '</div>'; // .category-group
    });

    html += '</section>'; // .location-group
  });

  cardGrid.innerHTML = html;

  cardGrid.querySelectorAll('.place-card').forEach(el => {
    el.addEventListener('click', () => showDetail(el.dataset.id));
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showDetail(el.dataset.id); }
    });
  });
}

// ── Detail panel ───────────────────────────────────────────────────────

function showDetail(id) {
  const p = places.find(x => x.id === id);
  if (!p) return;
  state.activeId = id;

  const color = CATEGORY_COLORS[p.category] || '#666';
  const sc = statusClass(p.status);
  const hasCoords = p.lat != null && p.lng != null;

  const field = (label, val) => val
    ? `<div><span class="field-label">${label}</span><span class="field-val">${esc(val)}</span></div>`
    : '';

  const linkField = (label, url, display) => url
    ? `<div><span class="field-label">${label}</span><a class="field-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(display || url.replace(/^https?:\/\//, ''))}</a></div>`
    : '';

  // Fall back to Google Maps for places without a website
  const skipMaps = p.category === 'logistics' || p.category === 'itinerary'
    || /not visitable|informational only|historical.*only/i.test(p.status || '')
    || /private residence|circulates show-by-show|not publicized|^N\/A|^Applies to/i.test(p.address || '');
  const mapsQ = encodeURIComponent(
    p.lat != null ? `${p.name} ${p.address}` : `${p.name} ${p.city}`
  );
  const externalUrl  = p.website || (!skipMaps ? `https://www.google.com/maps/search/?api=1&query=${mapsQ}` : null);
  const externalLabel = p.website ? 'WEBSITE' : 'GOOGLE MAPS';
  const externalDisplay = p.website ? null : 'Search on Google Maps →';

  let bannerHtml = '';
  if (sc === 'bad' || sc === 'warn') {
    bannerHtml = `<div class="status-banner is-${sc}">⚠ ${esc(p.status)}</div>`;
  }

  detailContent.innerHTML = `
<div class="detail-cat-row">
  <span class="cat-tag" style="--cat-color:${color};font-family:'Bebas Neue',sans-serif;font-size:0.75rem;letter-spacing:1.5px;padding:3px 10px">${p.category.toUpperCase()}</span>
</div>
<div class="detail-name">${esc(p.name)}</div>
<div class="detail-city">${esc(p.city)}</div>
${bannerHtml}
<div class="detail-fields">
  ${field('ADDRESS', p.address)}
  ${field('HOURS', p.hours)}
  ${field('PRICE', p.price)}
  ${linkField(externalLabel, externalUrl, externalDisplay)}
</div>
<div class="detail-section">
  <div class="section-label">WHAT IT IS</div>
  <p>${esc(p.description)}</p>
</div>
${p.why ? `<div class="detail-section why-section">
  <div class="section-label">WHY</div>
  <p>${esc(p.why)}</p>
</div>` : ''}
<div class="detail-tags">${(p.tags || []).map(t => `<span class="tag">#${esc(t)}</span>`).join(' ')}</div>
${hasCoords
  ? `<button class="show-map-btn" id="show-map-btn">SHOW ON MAP ⟶</button>`
  : `<div class="no-coords">No confirmed coordinates — not plotted on map</div>`}
`;

  if (hasCoords) {
    $('show-map-btn').addEventListener('click', () => showOnMap(id));
  }

  detailPanel.classList.add('open');
  detailOverlay.classList.add('active');
}

function hideDetail() {
  state.activeId = null;
  detailPanel.classList.remove('open');
  detailOverlay.classList.remove('active');
}

// ── Map ────────────────────────────────────────────────────────────────

function initMap() {
  if (mapInstance) return;

  mapInstance = L.map('map', {
    center: [42.410, -71.015],
    zoom: 11,
    zoomControl: false,
  });

  L.control.zoom({ position: 'topright' }).addTo(mapInstance);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 19,
  }).addTo(mapInstance);

  buildLegend();
  plotMapMarkers();
}

function pinIcon(color) {
  return L.divIcon({
    className: 'custom-pin',
    html: `<div style="
      width:13px;height:13px;
      background:${color};
      border:2px solid #0c0c0c;
      transform:rotate(45deg);
      box-shadow:1px 1px 0 rgba(0,0,0,0.9),0 0 0 1px ${color}55;
    "></div>`,
    iconSize: [17, 17],
    iconAnchor: [8, 8],
  });
}

function plotMapMarkers() {
  if (!mapInstance) return;
  Object.values(mapMarkers).forEach(m => mapInstance.removeLayer(m));
  mapMarkers = {};

  const items = mapFiltered();
  mapPinCount.textContent = `${items.length} pins`;

  items.forEach(p => {
    const color = CATEGORY_COLORS[p.category] || '#888';
    const marker = L.marker([p.lat, p.lng], { icon: pinIcon(color), title: p.name })
      .addTo(mapInstance)
      .on('click', () => showDetail(p.id));
    mapMarkers[p.id] = marker;
  });
}

function buildLegend() {
  legendItemsEl.innerHTML = categories.map(cat => {
    const color = CATEGORY_COLORS[cat] || '#888';
    return `<div class="legend-item">
  <div class="legend-diamond" style="background:${color}"></div>
  <span class="legend-label">${cat}</span>
</div>`;
  }).join('');
}

function showOnMap(id) {
  const p = places.find(x => x.id === id);
  if (!p || p.lat == null) return;
  hideDetail();
  switchView('map');
  setTimeout(() => {
    mapInstance.flyTo([p.lat, p.lng], 16, { animate: true, duration: 0.5 });
    setTimeout(() => showDetail(id), 550);
  }, 100);
}

// ── View switching ─────────────────────────────────────────────────────

function switchView(v) {
  state.view = v;
  if (v === 'list') {
    listView.classList.remove('hidden');
    mapView.classList.add('hidden');
    btnList.classList.add('active');
    btnMap.classList.remove('active');
  } else {
    listView.classList.add('hidden');
    mapView.classList.remove('hidden');
    btnList.classList.remove('active');
    btnMap.classList.add('active');
    initMap();
    setTimeout(() => {
      mapInstance.invalidateSize();
      plotMapMarkers();
    }, 60);
  }
}

// ── Surprise me ────────────────────────────────────────────────────────

function surpriseMe() {
  const items = filtered();
  if (!items.length) return;
  showDetail(items[Math.floor(Math.random() * items.length)].id);
}

// ── Populate selects ───────────────────────────────────────────────────

function populateSelects() {
  categories.forEach(cat => {
    const label = cat.toUpperCase();
    filterCategoryEl.insertAdjacentHTML('beforeend', `<option value="${cat}">${label}</option>`);
    mapFilterCatEl.insertAdjacentHTML('beforeend', `<option value="${cat}">${label}</option>`);
  });
  cities.forEach(city => {
    filterCityEl.insertAdjacentHTML('beforeend', `<option value="${esc(city)}">${esc(city)}</option>`);
  });
}

// ── Events ─────────────────────────────────────────────────────────────

btnList.addEventListener('click', () => switchView('list'));
btnMap.addEventListener('click', () => switchView('map'));
btnSurprise.addEventListener('click', surpriseMe);
detailClose.addEventListener('click', hideDetail);
detailOverlay.addEventListener('click', hideDetail);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.activeId) hideDetail(); });

searchInput.addEventListener('input', e => {
  state.search = e.target.value;
  renderList();
  if (state.view === 'map') plotMapMarkers();
});

filterCategoryEl.addEventListener('change', e => {
  state.filterCategory = e.target.value;
  renderList();
  if (state.view === 'map') plotMapMarkers();
});

filterCityEl.addEventListener('change', e => {
  state.filterCity = e.target.value;
  renderList();
  if (state.view === 'map') plotMapMarkers();
});

mapFilterCatEl.addEventListener('change', e => {
  state.mapFilterCategory = e.target.value;
  plotMapMarkers();
});

btnClear.addEventListener('click', () => {
  state.filterCategory = '';
  state.filterCity = '';
  state.search = '';
  searchInput.value = '';
  filterCategoryEl.value = '';
  filterCityEl.value = '';
  renderList();
  if (state.view === 'map') plotMapMarkers();
});

// ── Init ───────────────────────────────────────────────────────────────
populateSelects();
renderList();
