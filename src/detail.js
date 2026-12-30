function drawMiniPFD(a, t) {
  const pc = document.getElementById('pfd-c');
  if (!pc || !a) return;
  const rect = pc.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.max(150, Math.round(rect.width)),
    H = Math.max(150, Math.round(rect.height));
  if (pc.width !== Math.round(W * dpr) || pc.height !== Math.round(H * dpr)) {
    pc.width = Math.round(W * dpr);
    pc.height = Math.round(H * dpr);
  }
  const c = pc.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = W / 2,
    cy = H / 2;
  const pitchDeg = Math.max(-14, Math.min(14, (a.vs || 0) / 170)) + Math.sin(t * 1.4) * 0.4;
  const rollRad = (Math.sin(t * 0.7) * 2.5 * Math.PI) / 180;
  const pxPerDeg = 3.2;

  c.save();
  c.translate(cx, cy);
  c.rotate(-rollRad);
  c.translate(0, pitchDeg * pxPerDeg);
  // Sky & Ground
  c.fillStyle = state.nightAmber ? '#362312' : '#318f9e';
  c.fillRect(-W, -H * 1.5, W * 2, H * 1.5);
  c.fillStyle = state.nightAmber ? '#1f1007' : '#a2542d';
  c.fillRect(-W, 0, W * 2, H * 1.5);
  c.strokeStyle = '#ffffff';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(-W, 0);
  c.lineTo(W, 0);
  c.stroke();
  // Pitch ladder
  c.strokeStyle = 'rgba(255,255,255,0.78)';
  c.lineWidth = 1.1;
  c.font = '9px monospace';
  c.fillStyle = '#fff';
  for (const deg of [-10, -5, 5, 10]) {
    const y = -deg * pxPerDeg,
      hw = Math.abs(deg) === 10 ? 22 : 13;
    c.beginPath();
    c.moveTo(-hw, y);
    c.lineTo(hw, y);
    c.stroke();
    if (Math.abs(deg) === 10) c.fillText(String(Math.abs(deg)), hw + 4, y + 3);
  }
  c.restore();

  // Fixed Aircraft Reference Symbol
  c.strokeStyle = '#ffdc9e';
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(cx - 28, cy);
  c.lineTo(cx - 10, cy);
  c.lineTo(cx - 10, cy + 5);
  c.moveTo(cx + 28, cy);
  c.lineTo(cx + 10, cy);
  c.lineTo(cx + 10, cy + 5);
  c.stroke();
  c.fillStyle = '#ffdc9e';
  c.fillRect(cx - 2, cy - 2, 4, 4);

  // Left Speed Tape & Right Alt Tape
  const kt = a.spd == null ? '—' : Math.round((a.spd || 0) / 1.852);
  const ft = Math.round((a.alt || 0) * 3.28084);
  c.fillStyle = 'rgba(5,9,7,0.78)';
  c.fillRect(0, 22, 36, H - 44);
  c.fillRect(W - 44, 22, 44, H - 44);
  c.fillRect(0, 0, W, 22);
  c.fillStyle = '#abe7ce';
  c.font = 'bold 10px monospace';
  c.fillText(`${kt}`, 6, cy + 4);
  c.fillText(`${ft}`, W - 40, cy + 4);
  c.fillStyle = '#ffdc9e';
  c.textAlign = 'center';
  c.fillText(`HDG ${String(a.hdg ?? '---').padStart(3, '0')}°`, cx, 14);
  c.fillStyle = 'rgba(220,235,220,0.7)';
  c.font = '9px monospace';
  c.fillText(`PITCH ${pitchDeg >= 0 ? '+' : ''}${pitchDeg.toFixed(1)}°`, cx, H - 7);
  c.textAlign = 'left';
}

// ---- Detailed Flight Sheet (Airframe Dossier + Mini PFD) ----
function fmtDur(mins) {
  if (!mins || mins <= 0) return '--';
  const h = Math.floor(mins / 60),
    m = mins % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}
function fmtEta(ts) {
  if (!ts) return '--:--';
  return yiwu.format(new Date(ts * 1000)).slice(0, 5);
}
function openFlightDetail(a) {
  if (!a) return;
  state.detailAc = a;
  const key = `${a.reg}|${a.hex}|${a.icao}|${a.typ}`;
  const phMeta = state.photoCache[key];
  const imgUrl = safePhoto(phMeta?.url);
  const dirCn = pointNames[Math.round(a.brg / 45) & 7];
  const altFt = Math.round(a.alt * 3.28084);
  const spdKt = a.spd == null ? '—' : Math.round(a.spd / 1.852);
  const r = classifyRarity(a);
  const progHtml =
    a.route_km > 0
      ? `
        <div class="fprog show" style="cursor:default;padding:10px 12px">
          <div class="fprog-meta"><span>Flown <b>${(a.flown_km ?? 0).toLocaleString()} km</b> (${a.pct}%)</span><span>Remaining <b>${(a.rem_km ?? 0).toLocaleString()} km</b> · ~${fmtDur(a.rem_min)} · ETA <b>${fmtEta(a.eta_ts)}</b></span></div>
          <div class="fprog-bar" style="height:6px;margin:6px 0"><div class="fprog-fill" style="width:${a.pct}%"></div><span class="fprog-plane" style="left:${a.pct}%;font-size:16px">✈</span></div>
          <div class="fprog-meta"><span>Route ${a.route_km.toLocaleString()} km</span><span>Ground speed estimate</span></div>
        </div>`
      : '';
  document.getElementById('det-body').innerHTML = `
        <div class="m-hdr">
          <div class="airline-wrap">
            <div class="logo-box">${renderLogoHtml(a.icao, true)}</div>
            <div>
              <div class="cs-row"><span class="cs-plate">${a.cs}</span><span class="r-pill ${r}">${r}</span><span class="al-name">${a.flag || ''} ${a.al || a.icao}</span></div>
              <div style="font-size:13px;color:inherit;margin-top:2px">${a.typ_full || a.typ} · REG ${a.reg || '--'} ${a.country ? '(' + a.country + ')' : ''}</div>
            </div>
          </div>
          <button class="mkey on-a" onclick="closeDetail()">CLOSE ×</button>
        </div>
        <div class="det-visual">
          <div class="det-photo">
            ${imgUrl ? `<img src="${imgUrl}" />` : `<span style="font-size:44px;opacity:0.35">✈</span>`}
            ${phMeta && phMeta.credit ? `<div class="photo-credit">${phMeta.credit}</div>` : ''}
          </div>
          <div class="pfd-wrap"><canvas id="pfd-c"></canvas></div>
        </div>
        <div class="dossier-bar" id="det-dossier">
          <span>${a.flag || '✈'} REGION <b>${a.country || 'Unknown'}</b></span>
          <span>Aircraft records</span>
        </div>
        <div class="det-route">
          <div><div class="det-iata">${a.org || '---'}</div><div class="det-city">${a.org_cn || 'Unknown'}</div></div>
          <div class="det-mid">✈</div>
          <div><div class="det-iata">${a.dst || '---'}</div><div class="det-city">${a.dst_cn || 'Unknown'}</div></div>
        </div>
        ${progHtml}
        <div class="det-grid">
          <div class="gauge"><div class="g-k">ALT</div><div class="g-v" style="color:var(--phos)">${a.alt}m</div><div class="g-k">${altFt.toLocaleString()} ft</div></div>
          <div class="gauge"><div class="g-k">SPEED</div><div class="g-v">${a.spd ?? '—'} km/h</div><div class="g-k">${spdKt} kt</div></div>
          <div class="gauge"><div class="g-k">VERTICAL SPEED</div><div class="g-v">${a.vs > 0 ? '+' : ''}${a.vs ?? '—'}</div><div class="g-k">ft/min</div></div>
          <div class="gauge"><div class="g-k">HEADING</div><div class="g-v">${a.hdg ?? '—'}°</div><div class="g-k">${detectPhase(a)}</div></div>
          <div class="gauge"><div class="g-k">DISTANCE</div><div class="g-v" style="color:var(--amber)">${a.dist.toFixed(1)}km</div><div class="g-k">${dirCn} ${Math.round(a.brg)}°</div></div>
          <div class="gauge"><div class="g-k">ELEVATION</div><div class="g-v" style="color:var(--amber)">${a.elev}°</div><div class="g-k">Bearing ${dirCn}</div></div>
          <div class="gauge"><div class="g-k">ICAO24 HEX</div><div class="g-v" style="font-size:14px">${(a.hex || '--').toUpperCase()}</div><div class="g-k">Squawk ${a.sq || '--'}</div></div>
          <div class="gauge"><div class="g-k">POSITION</div><div class="g-v" style="font-size:12px">${Math.abs(a.lat).toFixed(2)}${a.lat < 0 ? 'S' : 'N'}</div><div class="g-k">${Math.abs(a.lon).toFixed(2)}${a.lon < 0 ? 'W' : 'E'}</div></div>
        </div>
      `;
  document.getElementById('det-modal').classList.add('show');
  drawMiniPFD(a, performance.now() / 1000);
  if (a.hex) {
    const cached = state.airframeCache[a.hex];
    const applyAf = (af) => {
      const el = document.getElementById('det-dossier');
      if (!el || !state.detailAc || state.detailAc.hex !== a.hex) return;
      const parts = [
        `<span>${af.flag || a.flag || '✈'} REGION <b>${en(af.country) || a.country || 'Unknown'}</b></span>`,
        af.manufacturer ? `<span>Maker <b>${en(af.manufacturer)}</b></span>` : '',
        af.sub_type ? `<span>Variant <b>${en(af.sub_type)}</b></span>` : '',
        af.owner ? `<span>Owner <b>${en(af.owner)}</b></span>` : '',
      ].filter(Boolean);
      el.innerHTML = parts.join('');
    };
    if (cached) applyAf(cached);
    else
      request(`/radar/api/airframe?hex=${encodeURIComponent(a.hex)}&reg=${encodeURIComponent(a.reg || '')}`)
        .then((r) => r.json())
        .then((af) => {
          state.airframeCache[a.hex] = af;
          applyAf(af);
        })
        .catch(() => {});
  }
}
function closeDetail() {
  state.detailAc = null;
  document.getElementById('det-modal').classList.remove('show');
}
function openCurrentDetail() {
  const { active } = pickActive(getLiveAc());
  if (active) openFlightDetail(active);
}
