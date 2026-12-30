(function() {
  const WORLD = window.ATLAS_WORLD;
  const WORLD_BY_ID = new Map();
  for (let i = 0; i < WORLD.length; i++) {
    WORLD_BY_ID.set(WORLD[i].id, WORLD[i]);
  }

  // Compute area rank (largest first)
  const areaOrder = WORLD.slice().sort((a, b) => (b.a || 0) - (a.a || 0));
  const areaRankMap = new Map();
  areaOrder.forEach((f, idx) => areaRankMap.set(f.id, idx + 1));

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const tooltip = document.getElementById('tooltip');
  const coordsPill = document.getElementById('coordsPill');

  const DEG = Math.PI / 180;
  const RAD = 180 / Math.PI;

  const CONTINENT_COLORS = {
    'Africa': { fill: '#2f8f5b', stroke: '#74e8a6' },
    'Europe': { fill: '#3f7fb8', stroke: '#9cd0ff' },
    'Asia': { fill: '#5b8a4b', stroke: '#b2e39a' },
    'North America': { fill: '#3d8b74', stroke: '#8ef0ce' },
    'South America': { fill: '#2d7d52', stroke: '#70e0a0' },
    'Oceania': { fill: '#3d8c96', stroke: '#8cebf7' },
    'Antarctica': { fill: '#c8d9eb', stroke: '#eef6ff' },
    'Seven seas (open ocean)': { fill: '#4784a1', stroke: '#9ad4f0' }
  };

  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, 2);

  const state = {
    lon: 46.8,
    lat: -18.9,
    targetLon: null,
    targetLat: null,
    zoom: 1.0,
    targetZoom: 1.0,
    minZoom: 0.42,
    maxZoom: 4.8,
    velLon: 0,
    velLat: 0,
    autoRotate: true,
    showGrid: true,
    showMoon: true,
    showLight: true,
    showLabels: true,
    dragging: false,
    pointerMoved: false,
    lastX: 0,
    lastY: 0,
    hoverCountry: null,
    selectedCountry: null,
    moonAngle: 0.25,
    time: 0
  };

  function llToVec(lon, lat) {
    const la = lat * DEG;
    const lo = lon * DEG;
    const cl = Math.cos(la);
    return [cl * Math.sin(lo), Math.sin(la), cl * Math.cos(lo)];
  }

  for (let i = 0; i < WORLD.length; i++) {
    const f = WORLD[i];
    f.rv = llToVec(f.x, f.y);
    f.polys3d = f.g.map(flat => {
      const pts = [];
      for (let j = 0; j < flat.length; j += 2) {
        pts.push(llToVec(flat[j], flat[j + 1]));
      }
      return pts;
    });
  }

  // Stars
  const stars = [];
  const starPalette = ['#ffffff', '#dbeafe', '#fef3c7', '#e0f2fe', '#fce7f3', '#bae6fd'];
  for (let i = 0; i < 680; i++) {
    const u = Math.random() * 2 - 1;
    const theta = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    stars.push({
      x: r * Math.cos(theta),
      y: u,
      z: r * Math.sin(theta),
      size: Math.pow(Math.random(), 2.6) * 2.1 + 0.45,
      alpha: 0.35 + Math.random() * 0.65,
      twinkleSpeed: 0.8 + Math.random() * 2.4,
      phase: Math.random() * Math.PI * 2,
      color: starPalette[Math.floor(Math.random() * starPalette.length)]
    });
  }

  // Milky Way band
  const milkyWay = [];
  for (let i = 0; i < 340; i++) {
    const lon = Math.random() * Math.PI * 2;
    const spread = (Math.random() + Math.random() - 1) * 0.28;
    const tilt = 0.62;
    const x0 = Math.cos(lon) * Math.cos(spread);
    const y0 = Math.sin(spread);
    const z0 = Math.sin(lon) * Math.cos(spread);
    const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt);
    const z = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);
    milkyWay.push({
      x: x0, y, z,
      size: 0.7 + Math.random() * 1.4,
      alpha: 0.14 + Math.random() * 0.36,
      color: Math.random() > 0.5 ? '#c7d2fe' : '#bae6fd'
    });
  }

  const nebulae = [
    { x: -0.72, y: 0.42, z: -0.55, r: 220, c1: 'rgba(56, 189, 248, 0.11)', c2: 'rgba(56, 189, 248, 0)' },
    { x: 0.68, y: -0.35, z: -0.64, r: 260, c1: 'rgba(139, 92, 246, 0.12)', c2: 'rgba(139, 92, 246, 0)' },
    { x: 0.15, y: 0.62, z: 0.77, r: 200, c1: 'rgba(14, 165, 233, 0.09)', c2: 'rgba(14, 165, 233, 0)' },
    { x: -0.38, y: -0.58, z: 0.71, r: 230, c1: 'rgba(99, 102, 241, 0.1)', c2: 'rgba(99, 102, 241, 0)' }
  ];

  const meteors = [];
  function spawnMeteor() {
    meteors.push({
      x: Math.random() * W * 0.9,
      y: Math.random() * H * 0.55,
      vx: 260 + Math.random() * 240,
      vy: 110 + Math.random() * 140,
      life: 0,
      maxLife: 0.55 + Math.random() * 0.45
    });
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function baseRadius() {
    return Math.min(W, H) * 0.34;
  }

  let cLon = 1, sLon = 0, cLat = 1, sLat = 0;
  function updateTrig() {
    const lo = state.lon * DEG;
    const la = state.lat * DEG;
    cLon = Math.cos(lo);
    sLon = Math.sin(lo);
    cLat = Math.cos(la);
    sLat = Math.sin(la);
  }

  function rotVec(vx, vy, vz) {
    const x1 = vx * cLon - vz * sLon;
    const z1 = vx * sLon + vz * cLon;
    const y2 = vy * cLat - z1 * sLat;
    const z2 = vy * sLat + z1 * cLat;
    return [x1, y2, z2];
  }

  function projectRingToCanvas(ring, cx, cy, R) {
    const out = [];
    let anyVisible = false;
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const p = ring[i];
      const v = rotVec(p[0], p[1], p[2]);
      if (v[2] >= 0) anyVisible = true;
      out.push(v);
    }
    if (!anyVisible) return null;

    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i++) {
      const a = out[i];
      const b = out[(i + 1) % n];
      const va = a[2] >= 0;
      const vb = b[2] >= 0;
      if (va) {
        const sx = cx + a[0] * R;
        const sy = cy - a[1] * R;
        if (!started) { ctx.moveTo(sx, sy); started = true; }
        else ctx.lineTo(sx, sy);
        if (!vb) {
          const t = a[2] / (a[2] - b[2]);
          let ix = a[0] + (b[0] - a[0]) * t;
          let iy = a[1] + (b[1] - a[1]) * t;
          const len = Math.hypot(ix, iy) || 1;
          ix /= len; iy /= len;
          ctx.lineTo(cx + ix * R, cy - iy * R);
        }
      } else if (vb) {
        const t = a[2] / (a[2] - b[2]);
        let ix = a[0] + (b[0] - a[0]) * t;
        let iy = a[1] + (b[1] - a[1]) * t;
        const len = Math.hypot(ix, iy) || 1;
        ix /= len; iy /= len;
        if (!started) { ctx.moveTo(cx + ix * R, cy - iy * R); started = true; }
        else ctx.lineTo(cx + ix * R, cy - iy * R);
      }
    }
    if (started) ctx.closePath();
    return started;
  }

  // French formatting helpers
  function fmtInt(n) {
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  function fmtPop(p) {
    if (!p || p <= 0) return 'Non renseignée';
    if (p >= 1e9) return (p / 1e9).toFixed(2).replace('.', ',') + ' Md hab.';
    if (p >= 1e6) return (p / 1e6).toFixed(2).replace('.', ',') + ' M hab.';
    return fmtInt(p) + ' hab.';
  }
  function fmtArea(a) {
    if (!a || a <= 0) return 'Non calculée';
    return fmtInt(a) + ' km²';
  }
  function fmtGdp(g) {
    if (!g || g <= 0) return 'Non renseigné';
    if (g >= 1e6) return (g / 1e6).toFixed(2).replace('.', ',') + ' Bn USD';
    if (g >= 1e3) return (g / 1e3).toFixed(1).replace('.', ',') + ' Md USD';
    return fmtInt(g) + ' M USD';
  }
  function fmtCoordSingle(val, pos, neg) {
    return Math.abs(val).toFixed(1).replace('.', ',') + '°' + (val >= 0 ? pos : neg);
  }
  function formatCoord(lat, lon) {
    return fmtCoordSingle(lat, 'N', 'S') + ' · ' + fmtCoordSingle(lon, 'E', 'O');
  }
  function getHemisphere(lat, lon) {
    const ns = lat >= 0 ? 'Nord' : 'Sud';
    const eo = lon >= 0 ? 'Est' : 'Ouest';
    return ns + ' / ' + eo;
  }
  function getClimateZone(lat) {
    const a = Math.abs(lat);
    if (a < 10) return 'Équatoriale';
    if (a < 23.5) return 'Tropicale';
    if (a < 35) return 'Subtropicale / Aride';
    if (a < 58) return 'Tempérée';
    if (a < 66.5) return 'Subpolaire';
    return 'Polaire';
  }
  function getSolarTimezone(lon) {
    const h = Math.round(lon / 15);
    if (h === 0) return 'UTC+0';
    return h > 0 ? 'UTC+' + h : 'UTC' + h;
  }

  function openBottomSheet(country) {
    state.selectedCountry = country;
    if (!country) {
      document.body.classList.remove('sheet-open');
      return;
    }

    document.getElementById('bsIso').textContent = country.i || 'Sans code';
    document.getElementById('bsContinent').textContent = country.c;
    document.getElementById('bsTitle').textContent = country.n;
    document.getElementById('bsSub').textContent = country.sub;

    document.getElementById('bsCapital').textContent = country.cap;
    document.getElementById('bsArea').textContent = fmtArea(country.a);
    const rank = areaRankMap.get(country.id);
    document.getElementById('bsAreaRank').textContent = rank ? (rank + (rank === 1 ? 'er' : 'e') + ' sur ' + WORLD.length + ' (NE)') : 'Calcul géométrique';
    document.getElementById('bsPop').textContent = fmtPop(country.p);

    const dens = (country.p > 0 && country.a > 0) ? (country.p / country.a) : 0;
    document.getElementById('bsDensity').textContent = dens > 0 ? (dens >= 10 ? fmtInt(dens) : dens.toFixed(1).replace('.', ',')) + ' hab./km²' : 'N/D';

    document.getElementById('bsLang').textContent = country.lang;
    document.getElementById('bsCurr').textContent = country.curr;
    document.getElementById('bsGdp').textContent = fmtGdp(country.gdp);

    if (country.gdp > 0 && country.p > 0) {
      const perCap = (country.gdp * 1e6) / country.p;
      document.getElementById('bsGdpCap').textContent = fmtInt(perCap) + ' USD / hab.';
    } else {
      document.getElementById('bsGdpCap').textContent = 'Non renseigné';
    }

    document.getElementById('bsCoords').textContent = formatCoord(country.y, country.x);
    document.getElementById('bsHemi').textContent = getHemisphere(country.y, country.x);
    document.getElementById('bsClimate').textContent = getClimateZone(country.y);
    document.getElementById('bsTz').textContent = getSolarTimezone(country.x);

    const [minx, miny, maxx, maxy] = country.bb;
    document.getElementById('bsLatRange').textContent = fmtCoordSingle(miny, 'N', 'S') + ' – ' + fmtCoordSingle(maxy, 'N', 'S');
    document.getElementById('bsLonRange').textContent = fmtCoordSingle(minx, 'E', 'O') + ' – ' + fmtCoordSingle(maxx, 'E', 'O');

    
    const set = (id, v) => { document.getElementById(id).textContent = v; };
    const total = WORLD.reduce((t, c) => t + (c.p > 0 ? c.p : 0), 0);
    const popRank = WORLD.filter(c => c.p > country.p).length + 1;
    set('bsPopRank', country.p > 0 ? popRank + (popRank === 1 ? 'er' : 'e') + ' sur ' + WORLD.length : 'N/D');
    set('bsShare', country.p > 0 ? (country.p / total * 100).toFixed(2).replace('.', ',') + ' %' : 'N/D');
    const r = Math.PI / 180, dLa = (country.y + 18.9) * r, dLo = (country.x - 47.5) * r;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(-18.9 * r) * Math.cos(country.y * r) * Math.sin(dLo / 2) ** 2;
    set('bsDist', country.n === 'Madagascar' ? 'Pays de référence' : fmtInt(12742 * Math.asin(Math.sqrt(h))) + ' km');
    const d = new Date(Date.now() + Math.round(country.x / 15) * 3600000);
    set('bsNow', String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'));
    // Neighbors
    const nbContainer = document.getElementById('bsNeighbors');
    nbContainer.innerHTML = '';
    const nbList = (country.nb || []).map(id => WORLD_BY_ID.get(id)).filter(Boolean);
    nbList.sort((a, b) => a.n.localeCompare(b.n, 'fr'));
    if (!nbList.length) {
      nbContainer.innerHTML = '<span class="neighbor-empty">Territoire insulaire ou aucune frontière terrestre détectée.</span>';
    } else {
      nbList.forEach(nb => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'neighbor-chip';
        btn.textContent = nb.n;
        btn.addEventListener('click', () => {
          state.autoRotate = false;
          document.getElementById('btnAutoRotate').classList.remove('active');
          flyTo(nb.x, nb.y, Math.max(1.65, state.zoom));
          openBottomSheet(nb);
        });
        nbContainer.appendChild(btn);
      });
    }

    document.body.classList.add('sheet-open');
  }

  function screenToLonLat(px, py) {
    const cx = W / 2;
    const cy = H / 2;
    const R = baseRadius() * state.zoom;
    const x = (px - cx) / R;
    const y = (cy - py) / R;
    const r2 = x * x + y * y;
    if (r2 > 1) return null;
    const z = Math.sqrt(1 - r2);
    const y1 = y * cLat + z * sLat;
    const z1 = -y * sLat + z * cLat;
    const vx = x * cLon + z1 * sLon;
    const vz = -x * sLon + z1 * cLon;
    const lat = Math.asin(Math.max(-1, Math.min(1, y1))) * RAD;
    const lon = Math.atan2(vx, vz) * RAD;
    return [lon, lat];
  }

  function pointInRing(lon, lat, flat) {
    let inside = false;
    const n = flat.length;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const xi = flat[i], yi = flat[i + 1];
      const xj = flat[j], yj = flat[j + 1];
      if (Math.abs(xi - xj) > 180) continue;
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function findCountryAt(px, py) {
    const ll = screenToLonLat(px, py);
    if (!ll) return null;
    const [lon, lat] = ll;
    for (let i = 0; i < WORLD.length; i++) {
      const f = WORLD[i];
      const rv = rotVec(f.rv[0], f.rv[1], f.rv[2]);
      if (rv[2] < -0.35) continue;
      for (let k = 0; k < f.g.length; k++) {
        if (pointInRing(lon, lat, f.g[k])) return f;
      }
    }
    return null;
  }

  function drawUniverse(cx, cy, t) {
    const bg = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.08, cx, cy, Math.max(W, H) * 0.85);
    bg.addColorStop(0, '#07142b');
    bg.addColorStop(0.45, '#030816');
    bg.addColorStop(1, '#010206');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const spaceR = Math.max(W, H) * 0.78;

    for (let i = 0; i < nebulae.length; i++) {
      const nb = nebulae[i];
      const v = rotVec(nb.x, nb.y, nb.z);
      if (v[2] < -0.4) continue;
      const nx = cx + v[0] * spaceR * 0.65;
      const ny = cy - v[1] * spaceR * 0.65;
      const grad = ctx.createRadialGradient(nx, ny, 0, nx, ny, nb.r);
      grad.addColorStop(0, nb.c1);
      grad.addColorStop(1, nb.c2);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(nx, ny, nb.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < milkyWay.length; i++) {
      const m = milkyWay[i];
      const v = rotVec(m.x, m.y, m.z);
      if (v[2] <= 0) continue;
      const sx = cx + v[0] * spaceR;
      const sy = cy - v[1] * spaceR;
      if (sx < -4 || sx > W + 4 || sy < -4 || sy > H + 4) continue;
      ctx.globalAlpha = m.alpha * (0.6 + 0.4 * v[2]);
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(sx, sy, m.size, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      const v = rotVec(st.x, st.y, st.z);
      if (v[2] <= 0) continue;
      const sx = cx + v[0] * spaceR;
      const sy = cy - v[1] * spaceR;
      if (sx < -4 || sx > W + 4 || sy < -4 || sy > H + 4) continue;
      const tw = 0.74 + 0.26 * Math.sin(t * st.twinkleSpeed + st.phase);
      ctx.globalAlpha = Math.min(1, st.alpha * tw * 1.15);
      ctx.fillStyle = st.color;
      ctx.beginPath();
      ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const sunX = W * 0.14;
    const sunY = H * 0.16;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 130);
    sunGlow.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
    sunGlow.addColorStop(0.08, 'rgba(253, 224, 130, 0.65)');
    sunGlow.addColorStop(0.28, 'rgba(56, 189, 248, 0.12)');
    sunGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 6, 0, Math.PI * 2);
    ctx.fill();

    for (let i = meteors.length - 1; i >= 0; i--) {
      const mt = meteors[i];
      const p = mt.life / mt.maxLife;
      const alpha = (1 - p) * 0.85;
      const tx = mt.x - mt.vx * 0.16;
      const ty = mt.y - mt.vy * 0.16;
      const mg = ctx.createLinearGradient(tx, ty, mt.x, mt.y);
      mg.addColorStop(0, 'rgba(255,255,255,0)');
      mg.addColorStop(1, `rgba(210,240,255,${alpha.toFixed(3)})`);
      ctx.strokeStyle = mg;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(mt.x, mt.y);
      ctx.stroke();
    }
  }

  function drawMoonOrbit(cx, cy, R, frontHalf) {
    if (!state.showMoon) return;
    const orbitRx = R * 1.78;
    const orbitRy = R * 0.36;
    const tilt = -0.22;
    const ct = Math.cos(tilt), st = Math.sin(tilt);

    ctx.save();
    ctx.strokeStyle = frontHalf ? 'rgba(148, 210, 255, 0.22)' : 'rgba(148, 210, 255, 0.11)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    const start = frontHalf ? 0 : Math.PI;
    const end = frontHalf ? Math.PI : Math.PI * 2;
    for (let a = start; a <= end + 0.05; a += 0.08) {
      const lx = Math.cos(a) * orbitRx;
      const ly = Math.sin(a) * orbitRy;
      const sx = cx + lx * ct - ly * st;
      const sy = cy + lx * st + ly * ct;
      if (a === start) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.restore();

    const a = state.moonAngle % (Math.PI * 2);
    const isFront = Math.sin(a) >= 0;
    if (isFront !== frontHalf) return;

    const lx = Math.cos(a) * orbitRx;
    const ly = Math.sin(a) * orbitRy;
    const mx = cx + lx * ct - ly * st;
    const my = cy + lx * st + ly * ct;
    const mr = Math.max(5, Math.min(20, R * 0.095));

    const mg = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 2.2);
    mg.addColorStop(0, 'rgba(203, 213, 225, 0.26)');
    mg.addColorStop(1, 'rgba(203, 213, 225, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 2.2, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createRadialGradient(mx - mr * 0.35, my - mr * 0.35, mr * 0.1, mx, my, mr);
    body.addColorStop(0, '#f1f5f9');
    body.addColorStop(0.55, '#cbd5e1');
    body.addColorStop(1, '#475569');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(51, 65, 85, 0.25)';
    ctx.beginPath(); ctx.arc(mx - mr * 0.25, my - mr * 0.1, mr * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + mr * 0.28, my + mr * 0.2, mr * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + mr * 0.08, my - mr * 0.38, mr * 0.1, 0, Math.PI * 2); ctx.fill();
  }

  function drawGraticule(cx, cy, R) {
    if (!state.showGrid) return;
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
    ctx.lineWidth = 0.7;

    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let pen = false;
      for (let lon = -180; lon <= 180; lon += 4) {
        const vec = llToVec(lon, lat);
        const v = rotVec(vec[0], vec[1], vec[2]);
        if (v[2] >= 0) {
          const sx = cx + v[0] * R;
          const sy = cy - v[1] * R;
          if (!pen) { ctx.moveTo(sx, sy); pen = true; }
          else ctx.lineTo(sx, sy);
        } else {
          pen = false;
        }
      }
      ctx.stroke();
    }
    for (let lon = -180; lon < 180; lon += 30) {
      ctx.beginPath();
      let pen = false;
      for (let lat = -90; lat <= 90; lat += 4) {
        const vec = llToVec(lon, lat);
        const v = rotVec(vec[0], vec[1], vec[2]);
        if (v[2] >= 0) {
          const sx = cx + v[0] * R;
          const sy = cy - v[1] * R;
          if (!pen) { ctx.moveTo(sx, sy); pen = true; }
          else ctx.lineTo(sx, sy);
        } else {
          pen = false;
        }
      }
      ctx.stroke();
    }
  }

  function drawGlobe(cx, cy, R) {
    const atmo = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.24);
    atmo.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
    atmo.addColorStop(0.35, 'rgba(14, 165, 233, 0.16)');
    atmo.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = atmo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    const ocean = ctx.createRadialGradient(
      cx - R * 0.34, cy - R * 0.32, R * 0.08,
      cx, cy, R * 1.15
    );
    ocean.addColorStop(0, '#145a96');
    ocean.addColorStop(0.45, '#0b3460');
    ocean.addColorStop(0.85, '#061a36');
    ocean.addColorStop(1, '#041124');
    ctx.fillStyle = ocean;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    drawGraticule(cx, cy, R);

    for (let i = 0; i < WORLD.length; i++) {
      const f = WORLD[i];
      const isHover = state.hoverCountry === f;
      const isSel = state.selectedCountry === f;
      const isMdg = f.en === 'Madagascar';
      const palette = CONTINENT_COLORS[f.ck] || { fill: '#3d8b74', stroke: '#8ef0ce' };

      if (isSel) {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#f0f9ff';
        ctx.lineWidth = 1.8;
      } else if (isHover) {
        ctx.fillStyle = '#22d3ee';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.25;
      } else if (isMdg) {
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#a7f3d0';
        ctx.lineWidth = 1.2;
      } else {
        ctx.fillStyle = palette.fill;
        ctx.strokeStyle = 'rgba(190, 230, 255, 0.34)';
        ctx.lineWidth = state.zoom > 1.8 ? 0.95 : 0.6;
      }

      for (let k = 0; k < f.polys3d.length; k++) {
        if (projectRingToCanvas(f.polys3d[k], cx, cy, R)) {
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    if (state.showLight) {
      const shadow = ctx.createRadialGradient(
        cx - R * 0.42, cy - R * 0.38, R * 0.25,
        cx + R * 0.25, cy + R * 0.22, R * 1.48
      );
      shadow.addColorStop(0, 'rgba(255, 250, 230, 0.09)');
      shadow.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      shadow.addColorStop(0.82, 'rgba(2, 6, 20, 0.48)');
      shadow.addColorStop(1, 'rgba(1, 3, 12, 0.78)');
      ctx.fillStyle = shadow;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }

    const rim = ctx.createRadialGradient(cx, cy, R * 0.84, cx, cy, R);
    rim.addColorStop(0, 'rgba(56, 189, 248, 0)');
    rim.addColorStop(0.82, 'rgba(56, 189, 248, 0.16)');
    rim.addColorStop(1, 'rgba(186, 230, 253, 0.55)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    if (state.showLabels) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelCandidates = [];
      for (let i = 0; i < WORLD.length; i++) {
        const f = WORLD[i];
        const isBig = f.p >= 38000000 || f.en === 'Madagascar' || f.en === 'Australia' || f.en === 'Greenland' || f.en === 'Algeria' || f.en === 'Sudan' || f.en === 'South Africa';
        const showThis = f === state.selectedCountry || f === state.hoverCountry ||
          f.en === 'Madagascar' || (state.zoom >= 1.75 && f.p >= 12000000) ||
          (state.zoom >= 2.65) || (state.zoom >= 0.75 && isBig);
        if (!showThis) continue;

        const v = rotVec(f.rv[0], f.rv[1], f.rv[2]);
        if (v[2] < 0.24) continue;

        const prio = (f === state.selectedCountry ? 1e12 : 0) +
                     (f === state.hoverCountry ? 5e11 : 0) +
                     (f.en === 'Madagascar' ? 2e11 : 0) +
                     (f.en === 'Australia' || f.en === 'Greenland' ? 1.5e8 : 0) +
                     (f.p || 0);
        labelCandidates.push({ f, v, prio });
      }
      labelCandidates.sort((a, b) => b.prio - a.prio);

      const placed = [];
      for (let i = 0; i < labelCandidates.length; i++) {
        const { f, v } = labelCandidates[i];
        const sx = cx + v[0] * R;
        const sy = cy - v[1] * R;
        const isSpecial = f.en === 'Madagascar' || f === state.selectedCountry;
        ctx.font = (isSpecial ? '700 ' : '500 ') + (state.zoom > 1.8 ? '11.5px ' : '10.5px ') +
          'system-ui, -apple-system, sans-serif';
        const tw = ctx.measureText(f.n).width + 10;
        const th = 16;
        const box = { x1: sx - tw / 2, x2: sx + tw / 2, y1: sy - th / 2, y2: sy + th / 2 };

        let hit = false;
        if (!isSpecial) {
          for (let j = 0; j < placed.length; j++) {
            const b = placed[j];
            if (!(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2)) {
              hit = true;
              break;
            }
          }
        }
        if (hit) continue;
        placed.push(box);

        ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
        ctx.fillText(f.n, sx + 1, sy + 1);
        ctx.fillStyle = isSpecial ? '#fef08a' : '#eaf3ff';
        ctx.fillText(f.n, sx, sy);

        if (f.en === 'Madagascar') {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(sx, sy + 9, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  let lastTime = performance.now();
  let meteorTimer = 2.5;

  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    state.time += dt;

    meteorTimer -= dt;
    if (meteorTimer <= 0) {
      spawnMeteor();
      meteorTimer = 4 + Math.random() * 7;
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life += dt;
      if (m.life >= m.maxLife) meteors.splice(i, 1);
    }

    state.moonAngle += dt * 0.14;

    if (state.targetLon !== null && state.targetLat !== null) {
      let dLon = state.targetLon - state.lon;
      while (dLon > 180) dLon -= 360;
      while (dLon < -180) dLon += 360;
      const dLat = state.targetLat - state.lat;
      const lerp = 1 - Math.exp(-dt * 5.2);
      state.lon += dLon * lerp;
      state.lat += dLat * lerp;
      if (Math.abs(dLon) < 0.08 && Math.abs(dLat) < 0.08) {
        state.lon = state.targetLon;
        state.lat = state.targetLat;
        state.targetLon = null;
        state.targetLat = null;
      }
    } else if (!state.dragging) {
      state.lon += state.velLon * dt * 60;
      state.lat += state.velLat * dt * 60;
      state.velLon *= Math.pow(0.92, dt * 60);
      state.velLat *= Math.pow(0.92, dt * 60);
      if (Math.abs(state.velLon) < 0.002) state.velLon = 0;
      if (Math.abs(state.velLat) < 0.002) state.velLat = 0;

      if (state.autoRotate && state.velLon === 0 && state.velLat === 0) {
        state.lon += dt * 4.5;
      }
    }

    state.lat = Math.max(-85, Math.min(85, state.lat));
    state.lon = ((state.lon + 540) % 360) - 180;
    state.zoom += (state.targetZoom - state.zoom) * (1 - Math.exp(-dt * 8.5));

    updateTrig();

    const cx = W / 2;
    const cy = H / 2;
    const R = baseRadius() * state.zoom;

    drawUniverse(cx, cy, state.time);
    drawMoonOrbit(cx, cy, R, false);
    drawGlobe(cx, cy, R);
    drawMoonOrbit(cx, cy, R, true);

    coordsPill.textContent = formatCoord(state.lat, state.lon) + ' · ' + state.zoom.toFixed(1).replace('.', ',') + 'x';

    requestAnimationFrame(tick);
  }

  let activePointers = new Map();
  let lastPinchDist = null;

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      state.dragging = true;
      state.pointerMoved = false;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.targetLon = null;
      state.targetLat = null;
      state.velLon = 0;
      state.velLat = 0;
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist && dist > 0) {
        const factor = dist / lastPinchDist;
        state.targetZoom = Math.max(state.minZoom, Math.min(state.maxZoom, state.targetZoom * factor));
      }
      lastPinchDist = dist;
      return;
    }

    if (state.dragging) {
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      if (Math.hypot(dx, dy) > 2) state.pointerMoved = true;
      const sens = 0.24 / Math.max(0.75, state.zoom * 0.72);
      state.lon -= dx * sens;
      state.lat += dy * sens;
      state.velLon = -dx * sens;
      state.velLat = dy * sens;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      tooltip.style.display = 'none';
      return;
    }

    const found = findCountryAt(e.clientX, e.clientY);
    state.hoverCountry = found;
    if (found) {
      canvas.style.cursor = 'pointer';
      tooltip.style.display = 'block';
      tooltip.style.left = Math.min(W - 180, e.clientX + 14) + 'px';
      tooltip.style.top = Math.max(10, e.clientY - 42) + 'px';
      tooltip.innerHTML = found.n + '<small>Capitale : ' + found.cap + '</small>';
    } else {
      canvas.style.cursor = 'grab';
      tooltip.style.display = 'none';
    }
  });

  function onPointerUp(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = null;
    if (activePointers.size === 0) {
      if (state.dragging && !state.pointerMoved) {
        const clicked = findCountryAt(e.clientX, e.clientY);
        if (clicked) {
          openBottomSheet(clicked);
        } else {
          openBottomSheet(null);
        }
      }
      state.dragging = false;
    }
  }
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', () => {
    tooltip.style.display = 'none';
    state.hoverCountry = null;
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    state.targetZoom = Math.max(state.minZoom, Math.min(state.maxZoom, state.targetZoom * factor));
  }, { passive: false });

  // Buttons & Bottom Sheet Controls
  document.getElementById('btnZoomIn').addEventListener('click', () => {
    state.targetZoom = Math.min(state.maxZoom, state.targetZoom * 1.32);
  });
  document.getElementById('btnZoomOut').addEventListener('click', () => {
    state.targetZoom = Math.max(state.minZoom, state.targetZoom * 0.75);
  });
  const btnAuto = document.getElementById('btnAutoRotate');
  btnAuto.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    btnAuto.classList.toggle('active', state.autoRotate);
  });
  document.getElementById('btnReset').addEventListener('click', () => {
    flyTo(46.8, -18.9, 1.0);
    openBottomSheet(null);
  });

  document.getElementById('bsClose').addEventListener('click', () => openBottomSheet(null));
  document.getElementById('bsHandle').addEventListener('click', () => openBottomSheet(null));
  document.getElementById('sheetBackdrop').addEventListener('click', () => openBottomSheet(null));
  document.getElementById('bsCenter').addEventListener('click', () => {
    if (state.selectedCountry) {
      state.autoRotate = false;
      btnAuto.classList.remove('active');
      flyTo(state.selectedCountry.x, state.selectedCountry.y, Math.max(1.9, state.zoom));
    }
  });

  function bindToggle(id, prop) {
    const el = document.getElementById(id);
    el.addEventListener('click', () => {
      state[prop] = !state[prop];
      el.classList.toggle('active', state[prop]);
    });
  }
  bindToggle('togGrid', 'showGrid');
  bindToggle('togMoon', 'showMoon');
  bindToggle('togLight', 'showLight');
  bindToggle('togLabels', 'showLabels');

  function flyTo(lon, lat, zoom) {
    state.targetLon = lon;
    state.targetLat = lat;
    if (zoom) state.targetZoom = Math.max(state.minZoom, Math.min(state.maxZoom, zoom));
    state.velLon = 0;
    state.velLat = 0;
  }

  const regionChips = Array.from(document.querySelectorAll('#regionButtons .chip'));
  regionChips.forEach(chip => {
    chip.addEventListener('click', () => {
      regionChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      const lat = parseFloat(chip.dataset.lat);
      const lon = parseFloat(chip.dataset.lon);
      const z = parseFloat(chip.dataset.zoom);
      if (chip.textContent.trim() === 'Univers') {
        state.autoRotate = true;
        btnAuto.classList.add('active');
      }
      flyTo(lon, lat, z);
    });
  });

  // Search box (searches country name, French/English, capital, continent, ISO)
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');
  const searchResults = document.getElementById('searchResults');

  function normalizeText(str) {
    return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function renderSearch(q) {
    const term = normalizeText(q.trim());
    searchClear.style.display = term ? 'block' : 'none';
    if (!term) {
      searchResults.style.display = 'none';
      searchResults.innerHTML = '';
      return;
    }
    const matches = WORLD.filter(f =>
      normalizeText(f.n).includes(term) ||
      normalizeText(f.cap).includes(term) ||
      normalizeText(f.c).includes(term) ||
      normalizeText(f.en).includes(term) ||
      (f.i && f.i.toLowerCase() === term)
    ).slice(0, 12);

    if (!matches.length) {
      searchResults.innerHTML = '<div class="search-item" style="color:#93b0d4;cursor:default;">Aucun pays trouvé</div>';
      searchResults.style.display = 'block';
      return;
    }
    searchResults.innerHTML = matches.map((m, idx) =>
      `<div class="search-item" data-idx="${idx}"><span class="main">${m.n}</span><span class="sub">${m.cap} &bull; ${m.c}</span></div>`
    ).join('');
    searchResults.style.display = 'block';
    searchResults.querySelectorAll('.search-item').forEach(el => {
      el.addEventListener('click', () => {
        const m = matches[parseInt(el.dataset.idx, 10)];
        if (m) {
          state.autoRotate = false;
          btnAuto.classList.remove('active');
          flyTo(m.x, m.y, Math.max(1.85, state.zoom));
          openBottomSheet(m);
          searchResults.style.display = 'none';
          searchInput.value = m.n;
        }
      });
    });
  }

  searchInput.addEventListener('input', () => renderSearch(searchInput.value));
  searchInput.addEventListener('focus', () => { if (searchInput.value.trim()) renderSearch(searchInput.value); });
  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    renderSearch('');
    searchInput.focus();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) searchResults.style.display = 'none';
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      openBottomSheet(null);
      return;
    }
    if (document.activeElement === searchInput) return;
    if (e.key === '+' || e.key === '=') state.targetZoom = Math.min(state.maxZoom, state.targetZoom * 1.25);
    else if (e.key === '-' || e.key === '_') state.targetZoom = Math.max(state.minZoom, state.targetZoom * 0.8);
    else if (e.key === ' ') {
      e.preventDefault();
      state.autoRotate = !state.autoRotate;
      btnAuto.classList.toggle('active', state.autoRotate);
    } else if (e.key === 'ArrowLeft') { state.targetLon = null; state.lon -= 10; }
    else if (e.key === 'ArrowRight') { state.targetLon = null; state.lon += 10; }
    else if (e.key === 'ArrowUp') { state.targetLat = null; state.lat = Math.min(85, state.lat + 8); }
    else if (e.key === 'ArrowDown') { state.targetLat = null; state.lat = Math.max(-85, state.lat - 8); }
  });

  let loopStarted = false;
  function startApp() {
    if (loopStarted) return;
    loopStarted = true;
    resize();
    lastTime = performance.now();
    requestAnimationFrame(tick);
  }
  window.addEventListener('load', startApp);
  if (document.readyState === 'complete') startApp();
})();
