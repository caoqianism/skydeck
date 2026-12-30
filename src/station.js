// The selected observation point stays in this browser in demo and receiver modes.
const STATION_KEY = 'skydeck.station.1';
const supportedFeed = settings.mode;
const presetStations = [
  ['Yiwu', 'YIW', 29.3, 120.1, 100, 'Asia/Shanghai'],
  ['Tokyo', 'TYO', 35.68, 139.76, 35, 'Asia/Tokyo'],
  ['Hong Kong', 'HKG', 22.32, 114.17, 15, 'Asia/Hong_Kong'],
  ['Beijing', 'BJS', 39.9, 116.41, 45, 'Asia/Shanghai'],
  ['Singapore', 'SIN', 1.29, 103.85, 15, 'Asia/Singapore'],
  ['Sydney', 'SYD', -33.87, 151.21, 30, 'Australia/Sydney'],
  ['Dubai', 'DXB', 25.2, 55.27, 10, 'Asia/Dubai'],
  ['Paris', 'PAR', 48.86, 2.35, 35, 'Europe/Paris'],
  ['London', 'LON', 51.51, -0.13, 20, 'Europe/London'],
  ['Nairobi', 'NBO', -1.29, 36.82, 1795, 'Africa/Nairobi'],
  ['New York', 'NYC', 40.71, -74.01, 10, 'America/New_York'],
  ['Los Angeles', 'LAX', 34.05, -118.24, 90, 'America/Los_Angeles'],
  ['São Paulo', 'SAO', -23.55, -46.63, 760, 'America/Sao_Paulo'],
];
const originalStation = {
  name: 'Yiwu',
  code: 'YIW',
  latitude: settings.latitude,
  longitude: settings.longitude,
  elevation: settings.elevation,
  zone: 'Asia/Shanghai',
  bearing: 341.5,
  width: 37,
  mode: supportedFeed,
};
function validStation(p) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: p.zone });
    return (
      typeof p.zone === 'string' &&
      p.zone &&
      typeof p.name === 'string' &&
      p.name.trim().length > 0 &&
      p.name.length <= 24 &&
      !/[<>&"$`]/.test(p.name) &&
      /^[A-Z0-9]{2,4}$/.test(p.code) &&
      [p.latitude, p.longitude, p.elevation, p.bearing, p.width].every(Number.isFinite) &&
      Math.abs(p.latitude) <= 90 &&
      Math.abs(p.longitude) <= 180 &&
      p.elevation >= -500 &&
      p.elevation <= 9000 &&
      p.bearing >= 0 &&
      p.bearing < 360 &&
      p.width >= 10 &&
      p.width <= 180 &&
      ['demo', supportedFeed].includes(p.mode)
    );
  } catch {
    return false;
  }
}
let profile = null;
try {
  const saved = JSON.parse(localStorage.getItem(STATION_KEY));
  if (validStation(saved)) profile = saved;
} catch {}
const station = profile || originalStation;
const RECEIVER = station.mode === 'receiver';
const CUSTOM = station.mode === 'live';
const stationTitle = station.name.toUpperCase() + ' AIRSPACE';
const heading = (angle) => ((angle % 360) + 360) % 360;
const earthRadius = 6371.0088;
// Azimuthal equidistant projection, with east +x and south +y. Works across the date line.
function stationXY(lon, lat) {
  const r = Math.PI / 180,
    p = station.latitude * r,
    q = lat * r,
    d = (lon - station.longitude) * r;
  const x = Math.cos(q) * Math.sin(d),
    y = Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d);
  const s = Math.hypot(x, y),
    a = Math.atan2(s, Math.sin(p) * Math.sin(q) + Math.cos(p) * Math.cos(q) * Math.cos(d));
  const k = s ? (earthRadius * a) / s : 0;
  return [k * x, -k * y];
}
function destination(x, y, lon = station.longitude, lat = station.latitude) {
  const p = (lat * Math.PI) / 180,
    d = Math.hypot(x, y) / earthRadius,
    b = Math.atan2(x, -y);
  const q = Math.asin(
    Math.max(-1, Math.min(1, Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b))),
  );
  const dl = Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(q));
  return [heading(lon + (dl * 180) / Math.PI + 180) - 180, (q * 180) / Math.PI];
}
function windowFraction(brg) {
  return heading(brg - station.bearing + station.width / 2) / station.width;
}
function initStation() {
  const el = (id) => document.getElementById(id),
    form = el('station-form'),
    field = (name) => form.elements.namedItem(name);
  const panel = el('station-dialog');
  el('station-brand').textContent = station.name.length < 11 ? stationTitle : station.code + ' AIRSPACE';
  el('wx-bar').textContent = station.code + '　WX';
  document.title = 'SkyDeck · ' + station.name;
  el('station-title').textContent = station.code + '　/　SKYDECK';
  for (const [i, row] of presetStations.entries()) field('city').add(new Option(row[0], String(i)));
  const zones = Intl.supportedValuesOf?.('timeZone') || [];
  for (const zone of new Set([
    'UTC',
    ...presetStations.map((row) => row[5]),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...zones,
  ])) {
    el('zones').append(new Option(zone, zone));
  }
  if (supportedFeed !== 'demo')
    field('mode').add(
      new Option(supportedFeed === 'receiver' ? 'ADS-B receiver' : 'Live server', supportedFeed),
    );
  function sourceNote() {
    const demo = field('mode').value === 'demo';
    el('source-note').textContent = demo
      ? supportedFeed === 'demo'
        ? 'Simulated flights. Connect readsb on your own server for live traffic.'
        : 'Simulated flights. No receiver data will be used.'
      : supportedFeed === 'receiver'
        ? 'Nearby ADS-B positions from your own readsb feed.'
        : 'This station will send its coordinates to your live server.';
  }
  function updateDial() {
    const b = Number(field('bearing').value),
      w = Number(field('width').value);
    const edge = (a) => [100 + 76 * Math.sin((a * Math.PI) / 180), 100 - 76 * Math.cos((a * Math.PI) / 180)];
    el('sector').setAttribute(
      'd',
      'M100 100 L' + edge(b - w / 2).join(' ') + ' A76 76 0 0 1 ' + edge(b + w / 2).join(' ') + ' Z',
    );
    el('needle').setAttribute('transform', 'rotate(' + b + ' 100 100)');
    el('bearing-out').textContent =
      b + '° ' + ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(b / 45) % 8];
    el('width-out').textContent = w + '°';
  }
  function populate(p) {
    for (const key of Object.keys(originalStation)) field(key).value = p[key];
    field('city').value = String(
      presetStations.findIndex(
        ([name, , lat, lon]) => name === p.name && lat === p.latitude && lon === p.longitude,
      ),
    );
    updateDial();
    sourceNote();
  }
  function open() {
    el('config').close();
    populate(station);
    el('setup-error').textContent = '';
    panel.showModal();
  }
  el('configure').onclick = open;
  field('mode').onchange = sourceNote;
  field('city').onchange = () => {
    const row = presetStations[Number(field('city').value)];
    if (row)
      ['name', 'code', 'latitude', 'longitude', 'elevation', 'zone'].forEach(
        (k, i) => (field(k).value = row[i]),
      );
    else field('name').focus();
  };
  for (const key of ['name', 'latitude', 'longitude', 'code', 'elevation', 'zone'])
    field(key).oninput = () => (field('city').value = '-1');
  field('bearing').oninput = field('width').oninput = updateDial;
  el('compass').onclick = (e) => {
    const rect = el('compass').getBoundingClientRect();
    field('bearing').value =
      Math.round(
        heading(
          (Math.atan2(e.clientX - rect.left - rect.width / 2, rect.top + rect.height / 2 - e.clientY) * 180) /
            Math.PI,
        ),
      ) % 360;
    updateDial();
  };
  el('locate').onclick = () => {
    const msg = el('setup-error');
    msg.textContent = 'Requesting device location…';
    const fail = () =>
      (msg.textContent = 'Location unavailable. Use HTTPS or localhost, or enter coordinates below.');
    if (!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!panel.open) return;
        field('latitude').value = coords.latitude.toFixed(4);
        field('longitude').value = coords.longitude.toFixed(4);
        field('zone').value = Intl.DateTimeFormat().resolvedOptions().timeZone;
        field('name').value = 'Home';
        field('code').value = 'HOME';
        field('city').value = '-1';
        field('elevation').value = Math.round(coords.altitude ?? 0);
        msg.textContent = 'Check local elevation and time zone before saving.';
      },
      fail,
      { timeout: 10000 },
    );
  };
  function save(p) {
    if (!validStation(p)) {
      el('setup-error').textContent = 'Check your coordinates, station code and time zone.';
      return;
    }
    try {
      localStorage.setItem(STATION_KEY, JSON.stringify(p));
    } catch {
      el('setup-error').textContent = 'Storage blocked. Allow site storage to save settings.';
      return;
    }
    if (JSON.stringify(p) === JSON.stringify(station)) {
      panel.close();
      return;
    }
    location.reload();
  }
  el('start-demo').onclick = () => save({ ...originalStation, mode: 'demo' });
  form.onsubmit = (e) => {
    e.preventDefault();
    const p = { ...originalStation };
    for (const key of Object.keys(p))
      p[key] = typeof p[key] === 'number' ? Number(field(key).value) : field(key).value.trim();
    p.code = p.code.toUpperCase();
    save(p);
  };
  if (!CUSTOM) {
    el('btn-ch-vhhh').textContent = 'SETUP';
    el('btn-ch-vhhh').title = 'Radio & station setup';
    el('voice').textContent = 'TOWER';
    el('comms-lbl').textContent = 'VOICE & RADIO';
    if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
  }
  if (RECEIVER) {
    el('rid-pill').textContent = 'RID · N/A';
    el('btn-rid').disabled = true;
    el('btn-rid').classList.remove('on-g');
  }
  if (!profile && supportedFeed !== 'live') open();
}
