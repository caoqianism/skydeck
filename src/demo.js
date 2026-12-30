// Entirely synthetic traffic. All distances on the local chart are in km.
const demoData = (() => {
  const started = performance.now();
  const fleet = [
    ['CSN5715', 'B738', 'B-5742', 'YIW', 'TFU', -17, -9, 294, 5624, 539, 980, 1520],
    ['CES6730', 'A320', 'B-1821', 'HUZ', 'PVG', 23, -19, 38, 8130, 812, 0, 1040],
    ['CCA1702', 'C919', 'B-919A', 'PEK', 'HGH', 12, 17, 136, 6900, 685, -740, 1150],
    ['CSN3429', 'A321', 'B-6938', 'KWE', 'YIW', -26, 14, 45, 2240, 316, -540, 1270],
    ['CXA8256', 'B738', 'B-5512', 'XMN', 'NKG', -5, 33, 74, 7800, 716, 0, 920],
    ['CHH7236', 'B789', 'B-7839', 'HAK', 'SHA', -21, -32, 49, 10850, 883, 0, 1670],
    ['CSC8866', 'A359', 'B-3098', 'NGB', 'CTU', 53, 24, 230, 9280, 892, 0, 1710],
    ['DKH1197', 'A320', 'B-6993', 'SHA', 'CAN', -62, 38, 211, 7160, 722, 400, 1200],
    ['CCA1567', 'B77W', 'B-2018', 'PEK', 'SZX', 38, -65, 152, 9850, 857, 0, 1950],
  ];
  function live() {
    const elapsed = (performance.now() - started) / 1000;
    const ac = fleet.map(([cs, typ, reg, org, dst, x, y, hdg, alt, spd, vs, route_km], i) => {
      const delta = (spd / 3600) * (elapsed % 160),
        angle = (hdg * Math.PI) / 180;
      const dx = x + delta * Math.sin(angle),
        dy = y - delta * Math.cos(angle);
      if (station.code !== 'YIW') {
        if (org === 'YIW') org = station.code;
        if (dst === 'YIW') dst = station.code;
      }
      const flown_km = Math.round(route_km * (i === 0 ? 0.08 : 0.4 + i * 0.05) + delta),
        rem_km = route_km - flown_km;
      return {
        cs,
        id: cs,
        hex: 'de00' + String(i + 10),
        icao: cs.slice(0, 3),
        reg,
        org,
        dst,
        typ,
        alt,
        spd,
        hdg,
        vs,
        dx,
        dy,
        lat: destination(dx, dy)[1],
        lon: destination(dx, dy)[0],
        route_km,
        flown_km,
        rem_km,
        pct: Math.round((100 * flown_km) / route_km),
        eta_ts: Date.now() / 1000 + (rem_km / spd) * 3600,
        country: 'China',
      };
    });
    return { ac, wx: { code: 0, temp: 18, wdir: 315, wind: 4 } };
  }
  // Schematic, deliberately irregular contour regions. No survey or device data.
  const point = (x, y) => destination(x, y);
  function chart() {
    const counties = [];
    const edge = (i, j) => {
      const p = (i * Math.PI) / 4 + j * 0.22,
        r = [19, 50, 103, 170][j] * (1 + 0.21 * Math.sin(3 * p + j));
      return [Math.cos(p) * r, Math.sin(p) * r];
    };
    function path(a, b) {
      return Array.from({ length: 41 }, (_, k) => {
        const t = k / 40,
          d = Math.sin(t * Math.PI) * (1.4 * Math.sin(k * 0.35 + a[0]) + 0.36 * Math.sin(k * 1.9 + a[1]));
        return point(a[0] * (1 - t) + b[0] * t + d, a[1] * (1 - t) + b[1] * t - d);
      });
    }
    const arc = (i, j) => path(edge(i, j), edge(i + 1, j));
    const side = (i, j) => path(edge(i, j), edge(i, j + 1));
    counties.push({ n: '义乌', c: point(0, 0), p: [Array.from({ length: 8 }, (_, i) => arc(i, 0)).flat()] });
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 8; i++)
        counties.push({
          n: 'Sector',
          c: point(i * 17 + j, 0),
          p: [[...arc(i, j), ...side(i + 1, j), ...arc(i, j + 1).reverse(), ...side(i, j).reverse()]],
        });
    return { counties };
  }
  const routes = [
    [station.code, station.latitude, station.longitude, 'TFU', 30, 104, 1520],
    ['PVG', 31, 121, 'LHR', 51, -0.5, 9200],
    ['HGH', 30, 120, 'SIN', 1, 104, 3650],
    ['CAN', 23, 113, 'SYD', -34, 151, 7530],
    ['PEK', 40, 116, 'DXB', 25, 55, 5850],
    ['NRT', 36, 140, 'SFO', 38, -122, 8240],
  ].map(([org, olat, olon, dst, dlat, dlon, km]) => ({ org, olat, olon, dst, dlat, dlon, km }));
  return (path) => {
    const now = Math.floor(Date.now() / 1000);
    switch (path.split('?')[0]) {
      case '/radar/admin_zj.json':
        return chart();
      case '/radar/world_land.json':
        return { rings: landRings };
      case '/radar/api/live':
        return live();
      case '/radar/api/rid':
        return { drones: [], log_count: 4 };
      case '/radar/api/rain':
        return { path: 'demo' };
      case '/radar/api/world':
        return { routes, cities_count: 12, routes_count: routes.length };
      case '/radar/api/stations':
        return {
          stations: ['CSS', 'ISS'].map((id, i) => ({
            id,
            cur: { elev: -31 - i * 16, dist: 7800 + 1700 * i },
            next_pass: { peak_ts: now + 1580 + i * 9800, max_elev: 33 + i * 24, visible: !i },
          })),
        };
      case '/radar/api/history':
        return {
          trails: fleet.map((f) => [
            point(f[5] - 42, f[6] + 36),
            point(f[5], f[6]),
            point(f[5] + 42, f[6] - 36),
          ]),
          summary: {
            total_seen: 326,
            overhead_cnt: 42,
            closest: { cs: 'CSN3429', rt: 'KWE → YIW', dist: 0.8 },
            farthest: { cs: 'CES551', rt: 'PVG → LHR', route_km: 9200 },
            highest: { cs: 'CHH7236', rt: 'HAK → SHA', alt: 10850 },
            fastest: { cs: 'CSC8866', rt: 'NGB → CTU', spd: 892 },
            top_airlines: [
              ['China Southern', 71],
              ['China Eastern', 54],
              ['Air China', 47],
              ['XiamenAir', 26],
              ['Juneyao Air', 23],
              ['Sichuan Airlines', 18],
            ],
          },
        };
      case '/radar/api/drones/log':
        return {
          total: 4,
          unique: 4,
          closest_m: 185,
          items: Array.from({ length: 4 }, (_, i) => ({
            id: 'DEMO-0' + (4 - i),
            count: 38 + i * 7,
            source: 'Sample',
            first_ts: now - 2200 * (i + 1),
            last_ts: now - 2200 * (i + 1) + 58,
            min_dist: 185 + i * 130,
            max_alt: 70 + i * 4,
            max_spd: 26 - i,
            max_rssi: -60 - i * 4,
          })),
        };
      case '/radar/api/airframe':
        return { country: 'China' };
      default:
        return {};
    }
  };
})();
