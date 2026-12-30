// Local ADS-B bridge. Keep station settings and short-term history in the browser.
const observedPlanes = new Map();
function receiverPlanes(rows) {
  return rows
    .map((row) => {
      const [dx, dy] = stationXY(row.lon, row.lat);
      return { ...row, dx, dy, dist: Math.hypot(dx, dy) };
    })
    .filter((a) => a.dist <= 90)
    .sort((a, b) => a.dist - b.dist);
}
function recordReceiver(planes) {
  for (const p of planes) {
    const old = observedPlanes.get(p.id);
    if (!old) observedPlanes.set(p.id, { ...p });
    else {
      old.dist = Math.min(old.dist, p.dist);
      old.alt = Math.max(old.alt, p.alt);
      if (p.spd != null) old.spd = Math.max(old.spd ?? 0, p.spd);
    }
  }
  while (observedPlanes.size > 4096) observedPlanes.delete(observedPlanes.keys().next().value);
  if (state.histOn) state.histTrails = Object.values(state.trails);
}
function receiverExtra(path) {
  if (path === '/radar/api/history') {
    const seen = Array.from(observedPlanes.values());
    const counts = new Map();
    for (const p of seen) if (p.al) counts.set(p.al, (counts.get(p.al) || 0) + 1);
    return {
      trails: Object.values(state.trails),
      summary: {
        total_seen: seen.length,
        overhead_cnt: seen.filter((p) => p.dist <= 5).length,
        closest: seen.sort((a, b) => a.dist - b.dist)[0],
        highest: seen.sort((a, b) => b.alt - a.alt)[0],
        fastest: seen.filter((p) => p.spd != null).sort((a, b) => b.spd - a.spd)[0],
        top_airlines: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6),
      },
    };
  }
  if (path === '/radar/api/world') return { cities_count: 0, routes_count: 0, routes: [] };
  return {};
}
