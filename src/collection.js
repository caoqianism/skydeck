// ---- Orbital Stations (CSS Tiangong + ISS) ----
async function fetchStations() {
  try {
    const r = await request(`/radar/api/stations?lat=${HOME_LAT}&lon=${HOME_LON}`);
    const d = await r.json();
    state.stations = d.stations || [];
    renderOrbBar();
  } catch (e) {}
}
function fmtPassTime(ts) {
  return yiwu.format(new Date(ts * 1000)).slice(0, 5);
}
function renderOrbBar() {
  for (const st of state.stations) {
    const el = document.getElementById(st.id === 'CSS' ? 'orb-css' : 'orb-iss');
    if (!el) continue;
    el.textContent = st.cur.elev >= 5 ? 'NOW' : st.next_pass ? fmtPassTime(st.next_pass.peak_ts) : '--:--';
  }
}
// ---- Skycards Rarity & Collection ----
const SSR_TYPES = new Set([
  'C919',
  'C909',
  'ARJ21',
  'A388',
  'A380',
  'B744',
  'B748',
  'B74F',
  'A124',
  'AN12',
  'G650',
  'GLF5',
  'GLF6',
  'GLEX',
  'CL60',
  'FA7X',
  'C56X',
  'E55P',
]);
const SR_TYPES = new Set([
  'A359',
  'A35K',
  'A332',
  'A333',
  'A339',
  'B772',
  'B77W',
  'B77L',
  'B77F',
  'B788',
  'B789',
  'B78X',
  'B763',
  'B76F',
  'A346',
]);
function classifyRarity(a) {
  const t = (a.typ || '').toUpperCase();
  if (a.sp === 'EMG' || SSR_TYPES.has(t)) return 'SSR';
  if (a.sp === 'CARGO' || SR_TYPES.has(t)) return 'SR';
  return 'R';
}
function showCapToast(msg) {
  const el = document.getElementById('cap-toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(el._t);
  el._t = setTimeout(() => {
    el.style.display = 'none';
  }, 6000);
}
function recordSkycards(live) {
  let changed = false;
  const knownTypes = new Set(
    Object.values(state.cards)
      .map((c) => c.typ)
      .filter(Boolean),
  );
  for (const a of live) {
    if (a.dist > 90) continue;
    const key = (a.reg || a.cs || '').toUpperCase();
    if (!key) continue;
    const rarity = classifyRarity(a);
    const existing = state.cards[key];
    const cachedPhoto = state.photoCache[`${a.reg}|${a.hex}|${a.icao}|${a.typ}`];
    if (!existing) {
      const isNewTyp = readyCards && a.typ && !knownTypes.has(a.typ);
      state.cards[key] = {
        key,
        cs: a.cs,
        reg: a.reg || a.cs,
        icao: a.icao,
        al: a.al || a.icao,
        typ: a.typ || 'JET',
        rt: a.rt || '',
        rarity,
        photo: (cachedPhoto && cachedPhoto.url) || '',
        firstTs: Date.now(),
        count: 1,
      };
      changed = true;
      if (rarity === 'SSR') {
        if (readyCards) showCapToast(`★ SSR ADDED · ${a.al || a.icao} ${a.typ} (${a.reg || a.cs})`);
        if (readyCards) playCaptureChime();
        if (state.ttsOn)
          speakTower(
            !CUSTOM
              ? `Rare aircraft. ${a.cs}. ${a.typ}.`
              : `发现稀有目标，${a.al || ''} ${a.typ}，注册号 ${a.reg || a.cs} 已收入空域图鉴。`,
          );
      } else if (isNewTyp) {
        knownTypes.add(a.typ);
        showCapToast(`✦ NEW TYPE · ${a.typ} (${a.al || a.icao})`);
      }
    } else if (!existing.photo && cachedPhoto && cachedPhoto.url) {
      existing.photo = cachedPhoto.url;
      changed = true;
    }
  }
  if (changed) {
    try {
      const entries = Object.values(state.cards)
        .sort((x, y) => y.firstTs - x.firstTs)
        .slice(0, 240);
      const trimmed = {};
      entries.forEach((e) => {
        trimmed[e.key] = e;
      });
      state.cards = trimmed;
      localStorage.setItem(cardsKey, JSON.stringify(trimmed));
    } catch (e) {}
  }
  if (live.length) readyCards = true;
  const all = Object.values(state.cards);
  document.getElementById('card-cnt').textContent = all.length;
  $('btn-cards').title = all.length + ' aircraft collected';
}
function openCards() {
  state.cardDrillType = null;
  state.cardPage = 1;
  document.getElementById('cards-modal').classList.add('show');
  renderCardsModal();
}
function closeCards() {
  document.getElementById('cards-modal').classList.remove('show');
}
function setCardMode(m) {
  state.cardMode = m;
  state.cardDrillType = null;
  state.cardPage = 1;
  document.getElementById('btn-cm-grp').classList.toggle('on-g', m === 'GROUP');
  document.getElementById('btn-cm-all').classList.toggle('on-g', m === 'ALL');
  renderCardsModal();
}
function setCardFilter(f, btn) {
  state.cardFilter = f;
  state.cardDrillType = null;
  state.cardPage = 1;
  document.querySelectorAll('#m-tabs button[data-rf]').forEach((b) => b.classList.remove('on-g'));
  if (btn) btn.classList.add('on-g');
  renderCardsModal();
}
window.drillCardType = function (typ) {
  state.cardDrillType = typ;
  state.cardPage = 1;
  renderCardsModal();
};
window.turnCardPage = function (delta) {
  state.cardPage = Math.max(1, state.cardPage + delta);
  renderCardsModal();
};
function renderCardsModal() {
  const w = { SSR: 3, SR: 2, R: 1 };
  const all = Object.values(state.cards).sort(
    (a, b) => w[b.rarity] - w[a.rarity] || (b.photo ? 1 : 0) - (a.photo ? 1 : 0) || b.firstTs - a.firstTs,
  );
  const typesCnt = new Set(all.map((c) => c.typ)).size;
  const alsCnt = new Set(all.map((c) => c.icao)).size;
  const ssrCnt = all.filter((c) => c.rarity === 'SSR').length;
  document.getElementById('m-stats').innerHTML =
    `<b>${all.length}</b> aircraft · <b>${typesCnt}</b> types · <b>${alsCnt}</b> airlines · SSR <b>${ssrCnt}</b>`;

  const filtered = state.cardFilter === 'ALL' ? all : all.filter((c) => c.rarity === state.cardFilter);
  const grid = document.getElementById('card-grid');
  grid.scrollTop = 0;
  const pager = document.getElementById('m-pager');

  // Mode 1: Grouped by Aircraft Model (Clean, spacious, zero clutter)
  if (state.cardMode === 'GROUP' && !state.cardDrillType) {
    const byType = Object.create(null);
    for (const c of filtered) {
      const t = c.typ || 'JET';
      if (!byType[t]) byType[t] = { typ: t, rarity: c.rarity, items: [], icaos: new Set(), photo: '' };
      const g = byType[t];
      g.items.push(c);
      if (w[c.rarity] > w[g.rarity]) g.rarity = c.rarity;
      if (c.icao) g.icaos.add(c.icao);
      if (!g.photo && c.photo) g.photo = c.photo;
    }
    const groups = Object.values(byType).sort(
      (a, b) => w[b.rarity] - w[a.rarity] || b.items.length - a.items.length,
    );
    const pageSize = 9;
    const totalPages = Math.max(1, Math.ceil(groups.length / pageSize));
    state.cardPage = Math.min(state.cardPage, totalPages);
    const slice = groups.slice((state.cardPage - 1) * pageSize, state.cardPage * pageSize);

    grid.innerHTML = slice.length
      ? slice
          .map((g) => {
            const latest = g.items[0];
            const dt = new Date(latest.firstTs);
            const tsStr = dayStamp.format(dt) + ' ' + yiwu.format(dt).slice(0, 5);
            const imgHtml = g.photo ? `<img src="${g.photo}" loading="lazy" />` : aircraftPlate(g.typ);
            const logos = Array.from(g.icaos)
              .slice(0, 4)
              .map((ic) => `<div class="mini-logo">${renderLogoHtml(ic, false)}</div>`)
              .join('');
            const extra =
              g.icaos.size > 4
                ? `<span style="font-size:10px;color:var(--mut)">+${g.icaos.size - 4}</span>`
                : '';
            return `<div class="scard ${g.rarity}" tabindex="0" role="button" data-type="${g.typ}" onclick="drillCardType(this.dataset.type)" title="View all aircraft of this type">
            <div class="scard-img">${imgHtml}<span class="scard-r">${g.rarity} · ${g.typ}</span><span class="scard-cnt">× ${g.items.length}</span></div>
            <div class="scard-body">
              <div class="scard-top">
                <span class="scard-cs">${g.typ}</span>
                <div class="scard-logos">${logos}${extra}</div>
              </div>
              <div class="scard-meta">Latest · ${latest.al} ${latest.reg} · ${latest.rt || latest.cs}</div>
              <div class="scard-foot"><span>${g.icaos.size} ${g.icaos.size === 1 ? 'airline' : 'airlines'} · Details ↗</span><span>${tsStr}</span></div>
            </div>
          </div>`;
          })
          .join('')
      : `<div style="color:var(--mut);padding:24px;font-size:13px">No matches yet. Aircraft are added automatically.</div>`;

    pager.innerHTML = `<span>Select a type to view aircraft</span>
          <div class="btn-grp">
            <button class="mkey" onclick="turnCardPage(-1)" ${state.cardPage <= 1 ? 'disabled style="opacity:0.4"' : ''}>◀ PREV</button>
            <span style="padding:0 6px;line-height:30px">Page ${state.cardPage} / ${totalPages}</span>
            <button class="mkey" onclick="turnCardPage(1)" ${state.cardPage >= totalPages ? 'disabled style="opacity:0.4"' : ''}>NEXT ▶</button>
          </div>`;
    return;
  }

  // Mode 2: Individual Aircraft List (either Drilled-in Type or All Mode, strictly paginated 9/page)
  const list = state.cardDrillType
    ? filtered.filter((c) => (c.typ || 'JET') === state.cardDrillType)
    : filtered;
  const pageSize = 9;
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  state.cardPage = Math.min(state.cardPage, totalPages);
  const slice = list.slice((state.cardPage - 1) * pageSize, state.cardPage * pageSize);

  grid.innerHTML = slice.length
    ? slice
        .map((c) => {
          const dt = new Date(c.firstTs);
          const tsStr = dayStamp.format(dt) + ' ' + yiwu.format(dt).slice(0, 5);
          const imgHtml = c.photo ? `<img src="${c.photo}" loading="lazy" />` : aircraftPlate(c.typ);
          return `<div class="scard ${c.rarity}" style="cursor:default">
          <div class="scard-img">${imgHtml}<span class="scard-r">${c.rarity} · ${c.typ}</span></div>
          <div class="scard-body">
            <div class="scard-top">
              <div class="scard-logos"><div class="mini-logo">${renderLogoHtml(c.icao, false)}</div><span class="scard-cs">${c.reg}</span></div>
            </div>
            <div class="scard-meta">${en(c.al) || c.icao} · ${en(c.rt) || c.cs}</div>
            <div class="scard-foot"><span>${c.cs}</span><span>${tsStr}</span></div>
          </div>
        </div>`;
        })
        .join('')
    : `<div style="color:var(--mut);padding:24px;font-size:13px">No matching aircraft.</div>`;

  const backBtn = state.cardDrillType
    ? `<button class="mkey on-a" onclick="drillCardType(null)">↩ ALL TYPES</button>`
    : '';
  pager.innerHTML = `<div class="btn-grp">${backBtn}<span style="line-height:30px">${state.cardDrillType ? state.cardDrillType + ' · ' + list.length + ' aircraft' : 'Aircraft · ' + list.length + ' total, ' + pageSize + ' per page'}</span></div>
        <div class="btn-grp">
          <button class="mkey" onclick="turnCardPage(-1)" ${state.cardPage <= 1 ? 'disabled style="opacity:0.4"' : ''}>◀ PREV</button>
          <span style="padding:0 6px;line-height:30px">Page ${state.cardPage} / ${totalPages}</span>
          <button class="mkey" onclick="turnCardPage(1)" ${state.cardPage >= totalPages ? 'disabled style="opacity:0.4"' : ''}>NEXT ▶</button>
        </div>`;
}

// ---- Split-Flap Board ----
function toggleSplitFlap() {
  state.splitFlapOn = !state.splitFlapOn;
  document.getElementById('sf-wrap').classList.toggle('show', state.splitFlapOn);
  document.getElementById('main-grid').style.display = state.splitFlapOn ? 'none' : 'grid';
  document.getElementById('btn-sf').classList.toggle('on-a', state.splitFlapOn);
  if (state.splitFlapOn) {
    state.lastSfSnap = {};
    renderSplitFlap(getLiveAc(), true);
  } else {
    setTimeout(resizeAll, 30);
  }
}
function renderSplitFlap(live, forceAnim) {
  if (!state.splitFlapOn) return;
  const rows = live.slice(0, 9);
  let flips = 0;
  const html = rows
    .map((a, idx) => {
      const ph =
        a.dist <= OVERHEAD_KM
          ? 'OVERHEAD'
          : a.etaMin
            ? `${Math.max(1, Math.round(a.etaMin))} MIN`
            : detectPhase(a);
      const r = classifyRarity(a);
      const sig = `${a.cs}|${a.rt}|${ph}`;
      const changed = forceAnim || state.lastSfSnap[idx] !== sig;
      if (changed) {
        state.lastSfSnap[idx] = sig;
        flips++;
      }
      const fl = changed ? 'flip' : '';
      const stCls = a.dist <= OVERHEAD_KM || ph === 'FINAL' || ph === 'DEPARTURE' ? 'amber' : 'phos';
      return `<div class="sf-row" tabindex="0" role="button" data-id="${a.id}" onclick="jumpFromFlap(this.dataset.id)">
          <div class="logo-box" style="width:38px;height:38px">${renderLogoHtml(a.icao, false)}</div>
          <div class="flap amber ${fl}">${a.cs}</div>
          <div class="flap ${fl}" style="justify-content:flex-start;padding-left:12px">${a.rt || a.al + ' ' + a.typ}</div>
          <div class="flap ${fl}">${a.typ || '--'}</div>
          <div class="flap phos ${fl}">${a.alt}m</div>
          <div class="flap ${fl}">${a.dist.toFixed(1)} km</div>
          <div class="flap ${stCls} ${fl}">${ph}${r !== 'R' ? '·' + r : ''}</div>
        </div>`;
    })
    .join('');
  document.getElementById('sf-rows').innerHTML = html || '<div class="empty">Awaiting traffic</div>';
  document.getElementById('sf-sub').textContent = `${live.length} flights · Select a flight to track`;
  if (flips > 0) playFlapSound(flips);
}
window.jumpFromFlap = function (id) {
  state.selectedId = id;
  state.manualLockUntil = performance.now() + 45000;
  if (state.splitFlapOn) toggleSplitFlap();
  updateUI();
};

// A schematic plan view keeps locally collected cards legible without photographs.
function aircraftPlate(type) {
  const wide = /^(B7[478]|A3[358])/.test(type);
  const four = /^(A38|B74)/.test(type);
  const engines = (four ? [20, 34] : [22])
    .map((y) => `<rect x="-10" y="${y}" width="15" height="6" rx="2" fill="#e95022"/>`)
    .join('');
  const wing = `<path d="M-15 4L18 48L26 49L6 5Z M39 3L52 21L57 21L51 3Z"/>${engines}`;
  return `<svg class="plate" viewBox="-90 -60 180 120" aria-hidden="true">
 <g stroke="#063e3c" stroke-width="1.2" fill="#fff3d9" transform="rotate(-12) scale(${wide ? 1.14 : 0.96} 1)">
 ${wing}<g transform="scale(1 -1)">${wing}</g>
 <path d="M-67 0Q-65 -6 -50 -7L28 -7Q45 -7 62 0Q45 7 28 7H-50Q-65 6 -67 0Z"/>
 <path d="M-57 -4Q-60 0 -57 4L-54 4V-4Z M32 0L58 -2V2Z" fill="#023c3c"/>
 <path d="M-47 0H31" stroke-dasharray="2 2"/>
 </g></svg>`;
}
document.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.sf-row,.scard[role]')) {
    event.preventDefault();
    event.target.click();
  }
});
