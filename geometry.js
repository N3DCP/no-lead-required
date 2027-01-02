// --- School geometry on the same grid as Graph and Plot points ---
// A geometry figure is still a graph: it saves, prints, emails, and sits on a PDF
// the same way. The extra fields live on graph.geo so restore can keep them.
// Tools stay on the figure, like Plot points, so the worksheet and toolbar stay as they are.

const GEO_TOOLS = [
  ['point', 'Point', 'Place and name a point'],
  ['segment', 'Segment', 'Draw a segment between two points'],
  ['line', 'Line', 'Draw a line through two points'],
  ['ray', 'Ray', 'Draw a ray from the first point through the second'],
  ['circle', 'Circle', 'Draw a circle from a center and a point on the circle'],
  ['angle', 'Angle', 'Mark an angle. Choose a point on one side, the vertex, then a point on the other side'],
  ['triangle', 'Triangle', 'Draw a triangle from three points'],
  ['measure', 'Measure', 'Show a length from two points, or an angle in degrees from three points'],
  ['trig', 'Trig', 'Show sine, cosine, and tangent. Choose three points of a right triangle, or a point on one side, the vertex, then a point on the other side'],
  ['name', 'Name', 'Rename the selected point'],
  ['label', 'Label', 'Add a short label to the selected point']
];
const GEO_NEED = { point: 0, segment: 2, line: 2, ray: 2, circle: 2, angle: 3, triangle: 3, measure: 0, trig: 3, name: 1, label: 1 };

let drawing = null;          // { fig, x, y, tool, picks } while a geometry figure is being drawn

const isGeo = g => !!(g && (g.kind === 'geometry' || (g.geo && typeof g.geo === 'object')));
const geoNameOk = n => typeof n === 'string' && /^[A-Za-z][A-Za-z0-9]{0,7}$/.test(n);
const geoLen = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const geoNice = n => {
  const t = tidyNum(n);
  return Number.isInteger(t) ? String(t) : String(+t.toFixed(2));
};

function emptyGeo() {
  return { points: [], segs: [], lines: [], rays: [], circles: [], angles: [], tris: [], marks: [], labels: [] };
}

// Keep only geometry a student could have drawn, so a damaged save cannot break the figure
function cleanGeo(raw) {
  const geo = emptyGeo();
  if (!raw || typeof raw !== 'object') return geo;
  const seen = new Set();
  (Array.isArray(raw.points) ? raw.points : []).forEach(p => {
    if (!p || !geoNameOk(p.n) || seen.has(p.n)) return;
    const x = Number(p.x), y = Number(p.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    seen.add(p.n);
    geo.points.push({ n: p.n, x: tidyNum(x), y: tidyNum(y) });
  });
  const has = n => seen.has(n);
  const pair = (list, a, b) => Array.isArray(list) ? list.filter(s => s && has(s.a) && has(s.b) && s.a !== s.b).map(s => ({ a: s.a, b: s.b })) : [];
  geo.segs = pair(raw.segs, 'a', 'b');
  geo.lines = pair(raw.lines);
  geo.rays = pair(raw.rays);
  geo.circles = (Array.isArray(raw.circles) ? raw.circles : [])
    .filter(c => c && has(c.c) && ((c.p && has(c.p) && c.p !== c.c) || Number(c.r) > 0))
    .map(c => c.p && has(c.p) ? { c: c.c, p: c.p } : { c: c.c, r: tidyNum(Number(c.r)) });
  geo.angles = (Array.isArray(raw.angles) ? raw.angles : [])
    .filter(s => s && has(s.a) && has(s.v) && has(s.c) && s.a !== s.v && s.c !== s.v && s.a !== s.c)
    .map(s => ({ a: s.a, v: s.v, c: s.c }));
  geo.tris = (Array.isArray(raw.tris) ? raw.tris : [])
    .filter(s => s && has(s.a) && has(s.b) && has(s.c) && s.a !== s.b && s.b !== s.c && s.a !== s.c)
    .map(s => ({ a: s.a, b: s.b, c: s.c }));
  geo.marks = (Array.isArray(raw.marks) ? raw.marks : []).flatMap(m => {
    if (!m || typeof m !== 'object') return [];
    if (m.kind === 'len' && has(m.a) && has(m.b) && m.a !== m.b) return [{ kind: 'len', a: m.a, b: m.b }];
    if (m.kind === 'ang' && has(m.a) && has(m.v) && has(m.c) && m.a !== m.v && m.c !== m.v && m.a !== m.c) {
      return [{ kind: 'ang', a: m.a, v: m.v, c: m.c }];
    }
    if (m.kind === 'rad' && has(m.c) && ((m.p && has(m.p)) || Number(m.r) > 0)) {
      return [m.p && has(m.p) ? { kind: 'rad', c: m.c, p: m.p } : { kind: 'rad', c: m.c, r: tidyNum(Number(m.r)) }];
    }
    if (m.kind === 'trig' && has(m.a) && has(m.v) && has(m.c) && m.a !== m.v && m.c !== m.v && m.a !== m.c) {
      return [{ kind: 'trig', a: m.a, v: m.v, c: m.c }];
    }
    return [];
  });
  geo.labels = (Array.isArray(raw.labels) ? raw.labels : [])
    .filter(l => l && has(l.n) && typeof l.text === 'string' && l.text.trim())
    .map(l => ({ n: l.n, text: l.text.trim().slice(0, 24) }));
  return geo;
}

function geoReady(geo) {
  return geo && Array.isArray(geo.points) && Array.isArray(geo.segs) && Array.isArray(geo.lines)
    && Array.isArray(geo.rays) && Array.isArray(geo.circles) && Array.isArray(geo.angles)
    && Array.isArray(geo.tris) && Array.isArray(geo.marks) && Array.isArray(geo.labels);
}
function geoOf(g) {
  // Keep the live object while drawing. A restored figure is cleaned the first time it is read.
  if (!geoReady(g.geo)) g.geo = cleanGeo(g.geo);
  return g.geo;
}
function geoPoints(g) {
  return geoOf(g).points.map(p => [p.x, p.y]);
}
function geoPoint(geo, n) {
  return geo.points.find(p => p.n === n);
}
function geoAt(geo, x, y) {
  return geo.points.find(p => p.x === x && p.y === y);
}
function nextPointName(geo) {
  const used = new Set(geo.points.map(p => p.n));
  for (let i = 0; i < 26; i++) {
    const n = String.fromCharCode(65 + i);
    if (!used.has(n)) return n;
  }
  for (let k = 1; k < 100; k++) {
    for (let i = 0; i < 26; i++) {
      const n = String.fromCharCode(65 + i) + k;
      if (!used.has(n)) return n;
    }
  }
  return 'P' + (geo.points.length + 1);
}
function geoHas(list, test) {
  return list.some(test);
}
function samePair(s, a, b) {
  return (s.a === a && s.b === b) || (s.a === b && s.b === a);
}
function circleRadius(geo, circle) {
  if (circle.p) {
    const c = geoPoint(geo, circle.c), p = geoPoint(geo, circle.p);
    return c && p ? geoLen(c, p) : 0;
  }
  return Number(circle.r) || 0;
}
function angleDegrees(geo, a, v, c) {
  const A = geoPoint(geo, a), V = geoPoint(geo, v), C = geoPoint(geo, c);
  if (!A || !V || !C) return NaN;
  const a1 = Math.atan2(A.y - V.y, A.x - V.x), a2 = Math.atan2(C.y - V.y, C.x - V.x);
  let d = Math.abs(a1 - a2) * 180 / Math.PI;
  if (d > 180) d = 360 - d;
  return d;
}
// Geometry homework uses degrees. Equation graphs still use radians, in script.js.
function degTrig(deg) {
  const rad = deg * Math.PI / 180;
  const sin = Math.sin(rad), cos = Math.cos(rad);
  const tan = Math.abs(cos) < 1e-10 ? null : Math.tan(rad);
  return { sin, cos, tan };
}
function rightAngleAt(geo, a, b, c) {
  const names = [a, b, c];
  for (const v of names) {
    const [p, q] = names.filter(n => n !== v);
    if (Math.abs(angleDegrees(geo, p, v, q) - 90) < 1.5) return v;
  }
  return '';
}
function trigText(geo, a, v, c) {
  const deg = angleDegrees(geo, a, v, c);
  const t = degTrig(deg);
  const tan = t.tan == null ? 'undefined' : geoNice(t.tan);
  return 'angle ' + a + v + c + ' is ' + geoNice(deg) + ' degrees, sine ' + geoNice(t.sin)
    + ', cosine ' + geoNice(t.cos) + ', tangent ' + tan;
}
function rightTrigText(geo, a, b, c) {
  const right = rightAngleAt(geo, a, b, c);
  if (!right) return '';
  const acute = [a, b, c].filter(n => n !== right);
  const hyp = (() => {
    const [p, q] = acute;
    return geoLen(geoPoint(geo, p), geoPoint(geo, q));
  })();
  return acute.map(v => {
    const other = acute.find(n => n !== v);
    // Opposite is the side that does not touch this angle. Adjacent is the leg from this angle to the right angle.
    const opp = geoLen(geoPoint(geo, right), geoPoint(geo, other));
    const adj = geoLen(geoPoint(geo, v), geoPoint(geo, right));
    const [p, q] = [a, b, c].filter(n => n !== v);
    const deg = angleDegrees(geo, p, v, q);
    return 'angle ' + v + ' is ' + geoNice(deg) + ' degrees, opposite ' + geoNice(opp)
      + ', adjacent ' + geoNice(adj) + ', hypotenuse ' + geoNice(hyp)
      + ', sine ' + geoNice(opp / hyp) + ', cosine ' + geoNice(adj / hyp) + ', tangent ' + geoNice(opp / adj);
  }).join('. ');
}

// Where a line, ray, or segment meets the window, so a line can reach the edges of the grid
function geoClip(ax, ay, bx, by, x0, x1, y0, y1, mode) {
  const dx = bx - ax, dy = by - ay;
  if (!dx && !dy) return null;
  const hits = [];
  const add = (t, x, y) => {
    if (x >= x0 - 1e-9 && x <= x1 + 1e-9 && y >= y0 - 1e-9 && y <= y1 + 1e-9) hits.push({ t, x, y });
  };
  if (dx) { add((x0 - ax) / dx, x0, ay + (x0 - ax) / dx * dy); add((x1 - ax) / dx, x1, ay + (x1 - ax) / dx * dy); }
  if (dy) { add((y0 - ay) / dy, ax + (y0 - ay) / dy * dx, y0); add((y1 - ay) / dy, ax + (y1 - ay) / dy * dx, y1); }
  hits.sort((a, b) => a.t - b.t);
  const uniq = hits.filter((h, i) => !i || Math.abs(h.t - hits[i - 1].t) > 1e-9);
  if (uniq.length < 2) return null;
  if (mode === 'seg') return [{ x: ax, y: ay }, { x: bx, y: by }];
  if (mode === 'ray') {
    const far = uniq.filter(h => h.t >= -1e-9).at(-1);
    return far ? [{ x: ax, y: ay }, { x: far.x, y: far.y }] : null;
  }
  return [{ x: uniq[0].x, y: uniq[0].y }, { x: uniq.at(-1).x, y: uniq.at(-1).y }];
}

function describeGeo(g) {
  const geo = geoOf(g);
  if (!geo.points.length && !geo.segs.length) return 'Geometry figure';
  const bits = [];
  if (geo.points.length) {
    bits.push('points ' + geo.points.map(p => p.n + ' at (' + p.x + ', ' + p.y + ')').join(', '));
  }
  geo.labels.forEach(l => bits.push(l.n + ' labeled ' + l.text));
  geo.segs.forEach(s => bits.push('segment ' + s.a + s.b));
  geo.lines.forEach(s => bits.push('line ' + s.a + s.b));
  geo.rays.forEach(s => bits.push('ray ' + s.a + s.b));
  geo.circles.forEach(c => bits.push('circle with center ' + c.c + (c.p ? ' through ' + c.p : ' and radius ' + geoNice(circleRadius(geo, c)))));
  geo.angles.forEach(s => bits.push('angle ' + s.a + s.v + s.c));
  geo.tris.forEach(s => bits.push('triangle ' + s.a + s.b + s.c));
  geo.marks.forEach(m => {
    if (m.kind === 'len') bits.push('length of ' + m.a + m.b + ' is ' + geoNice(geoLen(geoPoint(geo, m.a), geoPoint(geo, m.b))));
    if (m.kind === 'ang') bits.push('angle ' + m.a + m.v + m.c + ' is ' + geoNice(angleDegrees(geo, m.a, m.v, m.c)) + ' degrees');
    if (m.kind === 'rad') bits.push('radius of circle ' + m.c + ' is ' + geoNice(circleRadius(geo, m)));
    if (m.kind === 'trig') {
      const right = rightTrigText(geo, m.a, m.v, m.c);
      bits.push(right ? 'right triangle ' + m.a + m.v + m.c + '. ' + right : trigText(geo, m.a, m.v, m.c));
    }
  });
  return 'Geometry figure with ' + bits.join('. ');
}

// Draw named points and the school-geometry objects on the grid drawGraph already made.
// Labels stay on the figure, but they are placed off the lines, circle, angle mark, and each other.
function drawGeoShapes(g, view) {
  const { atX, atY, x0, x1, y0, y1, clamp, safe } = view;
  const geo = geoOf(g);
  const id = 'clip' + (++clipId);
  let out = `<clipPath id="${id}"><rect x="10" y="10" width="380" height="380"/></clipPath><g clip-path="url(#${id})">`;
  const taken = [];
  const hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
  const boxOf = (x, y, text) => {
    const w = Math.max(12, String(text).length * 6.5);
    return { l: x - w / 2 - 2, r: x + w / 2 + 2, t: y - 12, b: y + 4 };
  };
  const occupy = (x, y, r) => taken.push({ l: x - r, r: x + r, t: y - r, b: y + r });
  const occupySeg = (x1, y1, x2, y2) => {
    const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 7));
    for (let i = 0; i <= n; i++) occupy(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, 4);
  };
  const stroke = (ends, extra) => {
    if (!ends) return;
    const x1p = atX(ends[0].x), y1p = atY(ends[0].y), x2p = atX(ends[1].x), y2p = atY(ends[1].y);
    occupySeg(x1p, y1p, x2p, y2p);
    out += `<line x1="${x1p}" y1="${y1p}" x2="${x2p}" y2="${y2p}" stroke="#dc2626" stroke-width="2"${extra || ''}/>`;
  };
  geo.tris.forEach(t => {
    const A = geoPoint(geo, t.a), B = geoPoint(geo, t.b), C = geoPoint(geo, t.c);
    if (!A || !B || !C) return;
    occupySeg(atX(A.x), atY(A.y), atX(B.x), atY(B.y));
    occupySeg(atX(B.x), atY(B.y), atX(C.x), atY(C.y));
    occupySeg(atX(C.x), atY(C.y), atX(A.x), atY(A.y));
    out += `<polygon points="${atX(A.x)},${atY(A.y)} ${atX(B.x)},${atY(B.y)} ${atX(C.x)},${atY(C.y)}" fill="#dc2626" fill-opacity="0.08" stroke="#dc2626" stroke-width="2"/>`;
  });
  geo.lines.forEach(s => {
    const A = geoPoint(geo, s.a), B = geoPoint(geo, s.b);
    if (A && B) stroke(geoClip(A.x, A.y, B.x, B.y, x0, x1, y0, y1, 'line'));
  });
  geo.rays.forEach(s => {
    const A = geoPoint(geo, s.a), B = geoPoint(geo, s.b);
    if (!A || !B) return;
    const ends = geoClip(A.x, A.y, B.x, B.y, x0, x1, y0, y1, 'ray');
    stroke(ends);
    if (!ends) return;
    const x2 = atX(ends[1].x), y2 = atY(ends[1].y), x1p = atX(ends[0].x), y1p = atY(ends[0].y);
    const ang = Math.atan2(y2 - y1p, x2 - x1p), size = 8;
    const p1 = [x2 - size * Math.cos(ang - 0.4), y2 - size * Math.sin(ang - 0.4)];
    const p2 = [x2 - size * Math.cos(ang + 0.4), y2 - size * Math.sin(ang + 0.4)];
    out += `<polygon points="${x2},${y2} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}" fill="#dc2626"/>`;
  });
  geo.segs.forEach(s => {
    const A = geoPoint(geo, s.a), B = geoPoint(geo, s.b);
    if (A && B) stroke([{ x: A.x, y: A.y }, { x: B.x, y: B.y }]);
  });
  geo.circles.forEach(c => {
    const C = geoPoint(geo, c.c);
    const r = circleRadius(geo, c);
    if (!C || !(r > 0)) return;
    const rx = Math.abs(atX(C.x + r) - atX(C.x)), ry = Math.abs(atY(C.y + r) - atY(C.y));
    const cx = atX(C.x), cy = atY(C.y);
    for (let i = 0; i < 36; i++) {
      const a = i / 36 * Math.PI * 2;
      occupy(cx + rx * Math.cos(a), cy + ry * Math.sin(a), 4);
    }
    out += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#dc2626" stroke-width="2"/>`;
  });
  geo.angles.forEach(s => {
    const A = geoPoint(geo, s.a), V = geoPoint(geo, s.v), C = geoPoint(geo, s.c);
    if (!A || !V || !C) return;
    const vx = atX(V.x), vy = atY(V.y);
    const a1 = Math.atan2(atY(A.y) - vy, atX(A.x) - vx), a2 = Math.atan2(atY(C.y) - vy, atX(C.x) - vx);
    let delta = a2 - a1;
    while (delta <= -Math.PI) delta += 2 * Math.PI;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    const deg = Math.abs(delta) * 180 / Math.PI;
    const r = 18;
    if (Math.abs(deg - 90) < 1.5) {
      const u1 = [Math.cos(a1), Math.sin(a1)], u2 = [Math.cos(a2), Math.sin(a2)];
      const p1 = [vx + 12 * u1[0], vy + 12 * u1[1]], p2 = [vx + 12 * (u1[0] + u2[0]), vy + 12 * (u1[1] + u2[1])], p3 = [vx + 12 * u2[0], vy + 12 * u2[1]];
      occupy(p1[0], p1[1], 5); occupy(p2[0], p2[1], 5); occupy(p3[0], p3[1], 5);
      out += `<polyline points="${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]}" fill="none" stroke="#1d4ed8" stroke-width="1.6"/>`;
    } else {
      const sweep = delta > 0 ? 1 : 0;
      const x1 = vx + r * Math.cos(a1), y1 = vy + r * Math.sin(a1);
      const x2 = vx + r * Math.cos(a2), y2 = vy + r * Math.sin(a2);
      for (let i = 0; i <= 8; i++) {
        const a = a1 + delta * i / 8;
        occupy(vx + r * Math.cos(a), vy + r * Math.sin(a), 4);
      }
      out += `<path d="M${x1} ${y1} A${r} ${r} 0 0 ${sweep} ${x2} ${y2}" fill="none" stroke="#1d4ed8" stroke-width="1.6"/>`;
    }
  });
  geo.points.forEach(p => {
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return;
    occupy(atX(p.x), atY(p.y), 7);
    out += `<circle cx="${atX(p.x)}" cy="${atY(p.y)}" r="4" fill="#dc2626"/>`;
  });
  out += '</g>';
  const labelAt = (x, y, text, fill) => {
    out += `<text x="${x}" y="${y}" fill="${fill || '#111'}" font-size="12" font-weight="bold" stroke="#fff" stroke-width="3" paint-order="stroke">${safe(text)}</text>`;
  };
  const placeLabel = (text, fill, candidates) => {
    let best = null;
    candidates.forEach((spot, order) => {
      const x = clamp(spot[0], 22, 378), y = clamp(spot[1], 18, 388);
      const b = boxOf(x, y, text);
      const outside = b.l < 12 || b.t < 12 || b.r > 388 || b.b > 392 ? 50 : 0;
      const cost = order + outside + taken.filter(other => hit(b, other)).length * 14;
      if (!best || cost < best.cost) best = { cost, x, y, b };
    });
    // If the best spot still covers another label, move this one down until both can be read.
    for (let step = 0; step < 8 && taken.some(other => other.label && hit(best.b, other)); step++) {
      best.y = clamp(best.y + 16, 18, 388);
      best.b = boxOf(best.x, best.y, text);
    }
    best.b.label = true;
    taken.push(best.b);
    labelAt(best.x, best.y, text, fill);
  };
  const around = (x, y, dist) => [[0, -dist], [dist, -dist * 0.4], [-dist, -dist * 0.4], [dist, dist * 0.7], [-dist, dist * 0.7], [0, dist], [dist, 0], [-dist, 0]]
    .map(([dx, dy]) => [x + dx, y + dy]);
  const centroid = (() => {
    const pts = geo.points.filter(p => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1);
    if (!pts.length) return [200, 200];
    return [pts.reduce((s, p) => s + atX(p.x), 0) / pts.length, pts.reduce((s, p) => s + atY(p.y), 0) / pts.length];
  })();
  geo.points.forEach(p => {
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return;
    const lab = geo.labels.find(l => l.n === p.n);
    const px = atX(p.x), py = atY(p.y);
    const awayX = px - centroid[0], awayY = py - centroid[1], n = Math.hypot(awayX, awayY) || 1;
    const spots = [[awayX / n * 16, awayY / n * 16 - 4], ...around(px, py, 16).map(([x, y]) => [x - px, y - py])]
      .map(([dx, dy]) => [px + dx, py + dy]);
    placeLabel(p.n + (lab ? ' ' + lab.text : ''), '#111', spots);
  });
  geo.marks.forEach(m => {
    if (m.kind === 'len') {
      const A = geoPoint(geo, m.a), B = geoPoint(geo, m.b);
      if (!A || !B) return;
      const mx = (atX(A.x) + atX(B.x)) / 2, my = (atY(A.y) + atY(B.y)) / 2;
      let dx = atX(B.x) - atX(A.x), dy = atY(B.y) - atY(A.y);
      const n = Math.hypot(dx, dy) || 1;
      dx /= n; dy /= n;
      const side = ((mx - centroid[0]) * -dy + (my - centroid[1]) * dx) >= 0 ? 1 : -1;
      placeLabel(geoNice(geoLen(A, B)), '#111', [
        [mx - dy * 14 * side, my + dx * 14 * side],
        [mx + dy * 14 * side, my - dx * 14 * side],
        [mx - dy * 22 * side, my + dx * 22 * side],
        [mx, my - 16], [mx, my + 18]
      ]);
    }
    if (m.kind === 'ang') {
      const A = geoPoint(geo, m.a), V = geoPoint(geo, m.v), C = geoPoint(geo, m.c);
      if (!A || !V || !C) return;
      const vx = atX(V.x), vy = atY(V.y);
      const mx = (atX(A.x) + atX(C.x)) / 2, my = (atY(A.y) + atY(C.y)) / 2;
      const dx = mx - vx, dy = my - vy, n = Math.hypot(dx, dy) || 1;
      placeLabel(geoNice(angleDegrees(geo, m.a, m.v, m.c)) + '°', '#1d4ed8', [
        [vx + dx / n * 34, vy + dy / n * 34],
        [vx + dx / n * 46, vy + dy / n * 46],
        [vx - dx / n * 28, vy - dy / n * 28],
        ...around(vx, vy, 32)
      ]);
    }
    if (m.kind === 'rad') {
      const C = geoPoint(geo, m.c);
      const r = circleRadius(geo, m);
      if (!C || !(r > 0)) return;
      const cx = atX(C.x), cy = atY(C.y), rx = Math.abs(atX(C.x + r) - cx);
      placeLabel('r = ' + geoNice(r), '#111', [
        [cx + rx * 0.72, cy - 14], [cx - rx * 0.72, cy - 14], [cx, cy - rx - 12], [cx + rx + 18, cy], [cx, cy + rx + 14]
      ]);
    }
    if (m.kind === 'trig') {
      const A = geoPoint(geo, m.a), V = geoPoint(geo, m.v), C = geoPoint(geo, m.c);
      if (!A || !V || !C) return;
      const right = rightAngleAt(geo, m.a, m.v, m.c);
      if (!right) {
        const deg = angleDegrees(geo, m.a, m.v, m.c);
        const t = degTrig(deg);
        const text = geoNice(deg) + '° sin ' + geoNice(t.sin) + ' cos ' + geoNice(t.cos) + (t.tan == null ? '' : ' tan ' + geoNice(t.tan));
        const vx = atX(V.x), vy = atY(V.y);
        const awayX = vx - centroid[0], awayY = vy - centroid[1], n = Math.hypot(awayX, awayY) || 1;
        placeLabel(text, '#1d4ed8', [
          [vx + awayX / n * 36, vy + awayY / n * 36],
          [vx + awayX / n * 52, vy + awayY / n * 52],
          ...around(vx, vy, 40),
          [200, 28], [200, 372], [70, 200], [330, 200]
        ]);
      } else {
        const acute = [m.a, m.v, m.c].filter(n => n !== right);
        const hyp = geoLen(geoPoint(geo, acute[0]), geoPoint(geo, acute[1]));
        acute.forEach(name => {
          const P = geoPoint(geo, name);
          const other = acute.find(n => n !== name);
          const opp = geoLen(geoPoint(geo, right), geoPoint(geo, other));
          const adj = geoLen(P, geoPoint(geo, right));
          const text = name + ': sin ' + geoNice(opp / hyp) + ' cos ' + geoNice(adj / hyp) + ' tan ' + geoNice(opp / adj);
          const px = atX(P.x), py = atY(P.y);
          const awayX = px - centroid[0], awayY = py - centroid[1], n = Math.hypot(awayX, awayY) || 1;
          placeLabel(text, '#1d4ed8', [
            [px + awayX / n * 42, py + awayY / n * 42],
            [px + awayX / n * 58, py + awayY / n * 58],
            [px + awayX / n * 42, py + awayY / n * 42 - 14],
            [px + awayX / n * 42, py + awayY / n * 42 + 16],
            ...around(px, py, 48),
          [292, 348], [292, 366], [292, 330], [108, 348], [292, 382], [108, 366]
        ]);
        });
      }
    }
  });
  return out;
}

function drawSpeech() {
  if (!drawing) return '';
  const geo = geoOf(drawing.fig.graph);
  const on = geoAt(geo, drawing.x, drawing.y);
  return (on ? 'Point ' + on.n + ' at ' : '') + 'x ' + drawing.x + ', y ' + drawing.y;
}
function paintDrawCursor() {
  if (!drawing?.fig?.isConnected) return;
  const fig = drawing.fig;
  const svg = fig.querySelector('svg');
  if (!svg) return;
  svg.querySelector('.plot-cursor')?.remove();
  const view = graphView(fig.graph);
  const atX = x => 10 + (x - view[0]) * 380 / (view[1] - view[0]);
  const atY = y => 390 - (y - view[2]) * 380 / (view[3] - view[2]);
  const ns = 'http://www.w3.org/2000/svg';
  const mark = document.createElementNS(ns, 'g');
  mark.setAttribute('class', 'plot-cursor');
  const ring = document.createElementNS(ns, 'circle');
  ring.setAttribute('cx', atX(drawing.x));
  ring.setAttribute('cy', atY(drawing.y));
  ring.setAttribute('r', '8');
  ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', '#b45309');
  ring.setAttribute('stroke-width', '2');
  mark.append(ring);
  drawing.picks.forEach(n => {
    const p = geoPoint(geoOf(fig.graph), n);
    if (!p) return;
    const picked = document.createElementNS(ns, 'circle');
    picked.setAttribute('cx', atX(p.x));
    picked.setAttribute('cy', atY(p.y));
    picked.setAttribute('r', '7');
    picked.setAttribute('fill', 'none');
    picked.setAttribute('stroke', '#1d4ed8');
    picked.setAttribute('stroke-width', '2');
    mark.append(picked);
  });
  svg.append(mark);
  const hint = fig.querySelector('.graph-plot-hint');
  if (hint) hint.textContent = drawHint();
}
function drawHint() {
  if (!drawing) return '';
  const tool = GEO_TOOLS.find(t => t[0] === drawing.tool);
  const need = drawing.tool === 'measure' ? (drawing.picks.length < 2 ? 2 : 3) : (GEO_NEED[drawing.tool] || 0);
  const pick = drawing.picks.length ? ' Chosen: ' + drawing.picks.join(', ') + '.' : '';
  const next = drawing.tool === 'point' ? ' Enter places a named point.'
    : drawing.tool === 'measure' && drawing.picks.length === 2 ? ' Enter again for the length, or choose a third point for the angle.'
    : need ? ' Choose ' + (need - drawing.picks.length) + ' more point' + (need - drawing.picks.length === 1 ? '' : 's') + '.'
    : '';
  return (tool ? tool[2] : 'Draw') + '. Marker at (' + drawing.x + ', ' + drawing.y + ').' + pick + next + ' Arrow keys move. Escape leaves drawing.';
}
function redrawDrawnGraph(fig) {
  const svg = fig.querySelector('svg');
  const next = document.createElement('div');
  next.innerHTML = drawGraph(fig.graph);
  svg.replaceWith(next.firstElementChild);
  const drawn = fig.querySelector('svg');
  drawn.setAttribute('role', 'img');
  drawn.setAttribute('aria-label', describe(fig.graph));
  fig.querySelector('figcaption').textContent = describe(fig.graph);
  fig.querySelector('.graph-remove')?.setAttribute('aria-label', 'Remove ' + describe(fig.graph));
  fig.querySelector('.graph-draw')?.setAttribute('aria-label', (drawing?.fig === fig ? 'Done drawing on ' : 'Draw geometry on ') + describe(fig.graph));
  fig.querySelectorAll('.graph-tool').forEach(btn => {
    btn.setAttribute('aria-label', btn.dataset.help + '. ' + describe(fig.graph));
  });
  if (fig.classList.contains('pdf-graph')) {
    const page = fig.parentNode?.dataset?.page || '';
    fig.setAttribute('aria-label', describe(fig.graph) + ' on page ' + page + '. Drag, or Alt plus arrow keys, to move it.');
  }
  showGeoTools(fig);
  paintDrawCursor();
}
function showGeoTools(fig) {
  fig.querySelectorAll('.graph-tool').forEach(btn => {
    const on = drawing?.fig === fig && drawing.tool === btn.dataset.tool;
    btn.setAttribute('aria-pressed', String(!!on));
  });
  const nameBox = fig.querySelector('.graph-geo-name');
  if (nameBox) nameBox.hidden = !(drawing?.fig === fig && (drawing.tool === 'name' || drawing.tool === 'label' || drawing.picks.length));
}
function saveDrawnGraph(fig) {
  savePlottedGraph(fig);
}
function stopDraw(quiet) {
  if (!drawing) return;
  const fig = drawing.fig;
  drawing = null;
  if (!fig?.isConnected) return;
  fig.classList.remove('drawing', 'plotting');
  fig.querySelector('.plot-cursor')?.remove();
  const hint = fig.querySelector('.graph-plot-hint');
  if (hint) { hint.hidden = true; hint.textContent = ''; }
  const btn = fig.querySelector('.graph-draw');
  if (btn) {
    btn.textContent = 'Geometry';
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', 'Draw geometry on ' + describe(fig.graph));
  }
  const svg = fig.querySelector('svg');
  if (svg) { svg.style.cursor = ''; svg.style.touchAction = ''; }
  showGeoTools(fig);
  if (fig.classList.contains('pdf-graph')) window.pdfApi?.donePlotting?.(fig);
  if (!quiet) announce('Drawing stopped');
}
function startDraw(fig) {
  if (drawing?.fig === fig) { stopDraw(); return; }
  stopDraw(true);
  if (typeof stopPlot === 'function') stopPlot(true);
  const view = graphView(fig.graph);
  const start = snapPlotPoint(fig.graph, 0 >= view[0] && 0 <= view[1] ? 0 : (view[0] + view[1]) / 2,
    0 >= view[2] && 0 <= view[3] ? 0 : (view[2] + view[3]) / 2);
  drawing = { fig, x: start[0], y: start[1], tool: 'point', picks: [] };
  fig.classList.add('drawing', 'plotting');
  fig.tabIndex = 0;
  const btn = fig.querySelector('.graph-draw');
  if (btn) {
    btn.textContent = 'Done';
    btn.setAttribute('aria-pressed', 'true');
    btn.setAttribute('aria-label', 'Done drawing on ' + describe(fig.graph));
  }
  const hint = fig.querySelector('.graph-plot-hint');
  if (hint) hint.hidden = false;
  const svg = fig.querySelector('svg');
  if (svg) { svg.style.cursor = 'crosshair'; svg.style.touchAction = 'none'; }
  showGeoTools(fig);
  paintDrawCursor();
  fig.focus({ preventScroll: true });
  const grid = fig.querySelector('svg').getBoundingClientRect();
  if (grid.top < 0 || grid.bottom > document.querySelector('.toolbar').getBoundingClientRect().top) {
    fig.querySelector('svg').scrollIntoView({ block: 'center' });
  }
  announce('Drawing geometry. ' + drawSpeech() + '. Arrow keys move. Enter places a named point. Segment, Line, Ray, Circle, Angle, Triangle, Measure, and Trig are on the figure. Geometry angles are in degrees.');
}
function moveDrawCursor(dx, dy, speak) {
  if (!drawing) return;
  const view = graphView(drawing.fig.graph);
  const sx = graphSpacing(view[1] - view[0]), sy = graphSpacing(view[3] - view[2]);
  const next = snapPlotPoint(drawing.fig.graph, drawing.x + dx * sx, drawing.y + dy * sy);
  drawing.x = next[0];
  drawing.y = next[1];
  paintDrawCursor();
  drawing.fig.focus();
  if (speak) announce(drawSpeech());
}
function setDrawTool(fig, tool) {
  if (drawing?.fig !== fig) startDraw(fig);
  drawing.tool = tool;
  drawing.picks = [];
  showGeoTools(fig);
  paintDrawCursor();
  fig.focus();
  const info = GEO_TOOLS.find(t => t[0] === tool);
  announce((info ? info[2] : tool) + '. ' + drawSpeech());
  if (tool === 'name' || tool === 'label') fig.querySelector('.graph-geo-input')?.focus();
}
function placeNamedPoint(fig, x, y) {
  const geo = geoOf(fig.graph);
  const point = snapPlotPoint(fig.graph, x, y);
  drawing.x = point[0];
  drawing.y = point[1];
  let on = geoAt(geo, point[0], point[1]);
  if (!on) {
    on = { n: nextPointName(geo), x: point[0], y: point[1] };
    geo.points.push(on);
  }
  return on;
}
function finishMeasure(fig) {
  const geo = geoOf(fig.graph);
  if (drawing.picks.length === 2) {
    const [a, b] = drawing.picks;
    if (!geoHas(geo.marks, m => m.kind === 'len' && samePair(m, a, b))) geo.marks.push({ kind: 'len', a, b });
    drawing.picks = [];
    redrawDrawnGraph(fig);
    saveDrawnGraph(fig);
    announce('Length of ' + a + b + ' is ' + geoNice(geoLen(geoPoint(geo, a), geoPoint(geo, b))));
    return;
  }
  if (drawing.picks.length === 3) {
    const [a, v, c] = drawing.picks;
    if (!geoHas(geo.marks, m => m.kind === 'ang' && m.a === a && m.v === v && m.c === c)) geo.marks.push({ kind: 'ang', a, v, c });
    if (!geoHas(geo.angles, s => s.a === a && s.v === v && s.c === c)) geo.angles.push({ a, v, c });
    drawing.picks = [];
    redrawDrawnGraph(fig);
    saveDrawnGraph(fig);
    announce('Angle ' + a + v + c + ' is ' + geoNice(angleDegrees(geo, a, v, c)) + ' degrees');
  }
}
function finishTrig(fig) {
  const geo = geoOf(fig.graph);
  if (drawing.picks.length !== 3) return;
  const [a, v, c] = drawing.picks;
  if (!geoHas(geo.marks, m => m.kind === 'trig' && m.a === a && m.v === v && m.c === c)) {
    geo.marks.push({ kind: 'trig', a, v, c });
  }
  if (!geoHas(geo.angles, s => s.a === a && s.v === v && s.c === c) && !rightAngleAt(geo, a, v, c)) {
    geo.angles.push({ a, v, c });
  }
  if (rightAngleAt(geo, a, v, c) && !geoHas(geo.tris, s => [s.a, s.b, s.c].sort().join() === [a, v, c].sort().join())) {
    geo.tris.push({ a, b: v, c });
  }
  drawing.picks = [];
  redrawDrawnGraph(fig);
  saveDrawnGraph(fig);
  const right = rightTrigText(geo, a, v, c);
  announce(right ? 'Right triangle ' + a + v + c + '. ' + right : trigText(geo, a, v, c));
}
function commitDrawPicks(fig) {
  const geo = geoOf(fig.graph);
  const picks = drawing.picks.slice();
  const tool = drawing.tool;
  drawing.picks = [];
  if (tool === 'segment') {
    if (!geoHas(geo.segs, s => samePair(s, picks[0], picks[1]))) geo.segs.push({ a: picks[0], b: picks[1] });
    announce('Segment ' + picks[0] + picks[1] + ' drawn');
  } else if (tool === 'line') {
    if (!geoHas(geo.lines, s => samePair(s, picks[0], picks[1]))) geo.lines.push({ a: picks[0], b: picks[1] });
    announce('Line ' + picks[0] + picks[1] + ' drawn');
  } else if (tool === 'ray') {
    if (!geoHas(geo.rays, s => s.a === picks[0] && s.b === picks[1])) geo.rays.push({ a: picks[0], b: picks[1] });
    announce('Ray ' + picks[0] + picks[1] + ' drawn');
  } else if (tool === 'circle') {
    if (!geoHas(geo.circles, c => c.c === picks[0] && c.p === picks[1])) geo.circles.push({ c: picks[0], p: picks[1] });
    announce('Circle with center ' + picks[0] + ' through ' + picks[1] + ' drawn');
  } else if (tool === 'angle') {
    if (!geoHas(geo.angles, s => s.a === picks[0] && s.v === picks[1] && s.c === picks[2])) geo.angles.push({ a: picks[0], v: picks[1], c: picks[2] });
    announce('Angle ' + picks[0] + picks[1] + picks[2] + ' marked');
  } else if (tool === 'triangle') {
    if (!geoHas(geo.tris, s => [s.a, s.b, s.c].sort().join() === picks.slice().sort().join())) geo.tris.push({ a: picks[0], b: picks[1], c: picks[2] });
    [['a', 'b'], ['b', 'c'], ['c', 'a']].forEach(([i, j], n) => {
      const a = picks[n], b = picks[(n + 1) % 3];
      if (!geoHas(geo.segs, s => samePair(s, a, b))) geo.segs.push({ a, b });
    });
    announce('Triangle ' + picks.join('') + ' drawn');
  } else if (tool === 'name' || tool === 'label') {
    drawing.picks = picks;
    showGeoTools(fig);
    const input = fig.querySelector('.graph-geo-input');
    if (input) {
      input.value = tool === 'name' ? picks[0] : (geo.labels.find(l => l.n === picks[0])?.text || '');
      input.setAttribute('aria-label', tool === 'name' ? 'New name for point ' + picks[0] : 'Label for point ' + picks[0]);
      input.focus();
    }
    announce((tool === 'name' ? 'Type a new name for point ' : 'Type a label for point ') + picks[0]);
    return;
  }
  redrawDrawnGraph(fig);
  saveDrawnGraph(fig);
}
function useDrawPoint(fig, x, y) {
  if (drawing?.fig !== fig) startDraw(fig);
  const geo = geoOf(fig.graph);
  if (drawing.tool === 'point') {
    const before = geo.points.length;
    const on = placeNamedPoint(fig, x, y);
    redrawDrawnGraph(fig);
    saveDrawnGraph(fig);
    fig.focus();
    announce(geo.points.length > before ? 'Point ' + on.n + ' at (' + on.x + ', ' + on.y + ') placed' : 'Point ' + on.n + ' is already on the figure');
    return;
  }
  const on = placeNamedPoint(fig, x, y);
  if (drawing.tool === 'measure') {
    if (drawing.picks.includes(on.n) && drawing.picks.length >= 2) { finishMeasure(fig); return; }
    if (!drawing.picks.includes(on.n)) drawing.picks.push(on.n);
    if (drawing.picks.length === 3) { finishMeasure(fig); return; }
    redrawDrawnGraph(fig);
    saveDrawnGraph(fig);
    fig.focus();
    announce('Point ' + on.n + ' chosen. ' + (drawing.picks.length === 2 ? 'Enter again for the length, or choose a third point for the angle.' : 'Choose another point.'));
    return;
  }
  if (drawing.tool === 'trig') {
    if (!drawing.picks.includes(on.n)) drawing.picks.push(on.n);
    if (drawing.picks.length === 3) { finishTrig(fig); fig.focus(); return; }
    redrawDrawnGraph(fig);
    saveDrawnGraph(fig);
    fig.focus();
    announce('Point ' + on.n + ' chosen. Choose ' + (3 - drawing.picks.length) + ' more point' + (3 - drawing.picks.length === 1 ? '' : 's') + ' for sine, cosine, and tangent.');
    return;
  }
  if (!drawing.picks.includes(on.n)) drawing.picks.push(on.n);
  const need = GEO_NEED[drawing.tool] || 0;
  if (drawing.picks.length >= need && need) {
    redrawDrawnGraph(fig);
    commitDrawPicks(fig);
    fig.focus();
    return;
  }
  redrawDrawnGraph(fig);
  saveDrawnGraph(fig);
  fig.focus();
  announce('Point ' + on.n + ' chosen');
}
function applyGeoText(fig) {
  if (drawing?.fig !== fig || !drawing.picks.length) {
    announce('Choose a point first');
    return;
  }
  const input = fig.querySelector('.graph-geo-input');
  const text = (input?.value || '').trim();
  const geo = geoOf(fig.graph);
  const n = drawing.picks[0];
  if (drawing.tool === 'name') {
    if (!geoNameOk(text)) { announce('Use a short name that starts with a letter, such as A or P1'); return; }
    if (text !== n && geoPoint(geo, text)) { announce('Point ' + text + ' is already on the figure'); return; }
    const rename = old => old === n ? text : old;
    geo.points.forEach(p => { if (p.n === n) p.n = text; });
    ['segs', 'lines', 'rays'].forEach(k => geo[k].forEach(s => { s.a = rename(s.a); s.b = rename(s.b); }));
    geo.circles.forEach(c => { c.c = rename(c.c); if (c.p) c.p = rename(c.p); });
    geo.angles.forEach(s => { s.a = rename(s.a); s.v = rename(s.v); s.c = rename(s.c); });
    geo.tris.forEach(s => { s.a = rename(s.a); s.b = rename(s.b); s.c = rename(s.c); });
    geo.marks.forEach(m => { if (m.a) m.a = rename(m.a); if (m.b) m.b = rename(m.b); if (m.v) m.v = rename(m.v); if (m.c && m.kind !== 'rad') m.c = rename(m.c); if (m.c && m.kind === 'rad') m.c = rename(m.c); if (m.p) m.p = rename(m.p); });
    geo.labels.forEach(l => { l.n = rename(l.n); });
    drawing.picks = [text];
    announce('Point ' + n + ' is now ' + text);
  } else {
    geo.labels = geo.labels.filter(l => l.n !== n);
    if (text) geo.labels.push({ n, text: text.slice(0, 24) });
    announce(text ? 'Point ' + n + ' labeled ' + text : 'Label removed from point ' + n);
  }
  drawing.picks = [];
  if (input) input.value = '';
  redrawDrawnGraph(fig);
  saveDrawnGraph(fig);
  fig.focus();
}
function undoDraw(fig) {
  if (!drawing || drawing.fig !== fig) return;
  if (drawing.picks.length) {
    const gone = drawing.picks.pop();
    paintDrawCursor();
    announce('Point ' + gone + ' unchosen');
    return;
  }
  const geo = geoOf(fig.graph);
  const last = geo.points.at(-1);
  if (!last) return;
  const n = last.n;
  geo.points.pop();
  geo.segs = geo.segs.filter(s => s.a !== n && s.b !== n);
  geo.lines = geo.lines.filter(s => s.a !== n && s.b !== n);
  geo.rays = geo.rays.filter(s => s.a !== n && s.b !== n);
  geo.circles = geo.circles.filter(c => c.c !== n && c.p !== n);
  geo.angles = geo.angles.filter(s => s.a !== n && s.v !== n && s.c !== n);
  geo.tris = geo.tris.filter(s => s.a !== n && s.b !== n && s.c !== n);
  geo.marks = geo.marks.filter(m => m.a !== n && m.b !== n && m.v !== n && m.c !== n && m.p !== n);
  geo.labels = geo.labels.filter(l => l.n !== n);
  redrawDrawnGraph(fig);
  saveDrawnGraph(fig);
  fig.focus();
  announce('Point ' + n + ' removed');
}

function decorateGeo(fig) {
  if (!fig?.graph || fig.querySelector('.graph-draw')) return;
  const remove = fig.querySelector('.graph-remove');
  const draw = document.createElement('button');
  draw.type = 'button';
  draw.className = 'graph-plot graph-draw';
  draw.textContent = 'Geometry';
  draw.setAttribute('aria-pressed', 'false');
  draw.setAttribute('aria-label', 'Draw geometry on ' + describe(fig.graph));
  remove.before(draw);
  draw.addEventListener('click', e => {
    e.stopPropagation();
    startDraw(fig);
  });
  GEO_TOOLS.forEach(([tool, label, help]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'graph-tool';
    btn.dataset.tool = tool;
    btn.dataset.help = help;
    btn.textContent = label;
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', help + '. ' + describe(fig.graph));
    btn.addEventListener('click', e => {
      e.stopPropagation();
      setDrawTool(fig, tool);
    });
    remove.before(btn);
  });
  const nameRow = document.createElement('p');
  nameRow.className = 'graph-geo-name';
  nameRow.hidden = true;
  nameRow.innerHTML = '<label>Point text <input class="graph-geo-input" maxlength="24" aria-label="Point name or label"></label> ';
  const apply = document.createElement('button');
  apply.type = 'button';
  apply.className = 'graph-tool';
  apply.textContent = 'Apply';
  apply.setAttribute('aria-label', 'Apply the point name or label');
  apply.addEventListener('click', e => {
    e.stopPropagation();
    applyGeoText(fig);
  });
  nameRow.append(apply);
  fig.append(nameRow);
  const hint = document.createElement('p');
  hint.className = 'graph-plot-hint';
  hint.hidden = true;
  fig.append(hint);
  fig.addEventListener('pointerdown', e => {
    if (!fig.classList.contains('drawing') || !e.target.closest('svg')) return;
    e.preventDefault();
    e.stopPropagation();
    const point = clientToPlot(fig, e.clientX, e.clientY);
    useDrawPoint(fig, point[0], point[1]);
  });
}

window.addEventListener('keydown', e => {
  if (!drawing) return;
  const fig = drawing.fig;
  const focus = document.activeElement;
  if (!fig.contains(focus) && focus !== fig) return;
  if (e.key === 'Escape') {
    stopDraw();
    fig.querySelector('.graph-draw')?.focus();
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (focus?.classList?.contains('graph-geo-input')) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopImmediatePropagation();
      applyGeoText(fig);
    }
    return;
  }
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (move && !e.altKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    e.stopImmediatePropagation();
    moveDrawCursor(move[0], move[1], true);
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && focus?.tagName !== 'BUTTON') {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (drawing.tool === 'measure' && drawing.picks.length === 2 && geoAt(geoOf(fig.graph), drawing.x, drawing.y)?.n === drawing.picks[1]) {
      finishMeasure(fig);
      return;
    }
    useDrawPoint(fig, drawing.x, drawing.y);
    return;
  }
  if ((e.key === 'Backspace' || e.key === 'Delete') && focus?.tagName !== 'INPUT') {
    e.preventDefault();
    e.stopImmediatePropagation();
    undoDraw(fig);
  }
}, true);

// Stream Deck profiles send these keys. The same keys work on a regular keyboard.
// Graph and Plot points had no Stream Deck keys, so the profiles use this set for
// Graph, Plot points, and the new geometry and trig tools. The page does not load a profile.
const DECK_KEYS = {
  'Ctrl+Alt+Shift+G': 'graph',
  'Ctrl+Alt+Shift+P': 'plot',
  'Ctrl+Alt+Shift+E': 'geometry',
  'Ctrl+Alt+Shift+D': 'draw',
  'Ctrl+Alt+Shift+X': 'done',
  'Ctrl+Alt+Shift+C': 'connect',
  'Ctrl+Alt+Shift+L': 'dotted',
  'Ctrl+Alt+Shift+S': 'shade',
  'Ctrl+Alt+Shift+1': 'point',
  'Ctrl+Alt+Shift+2': 'segment',
  'Ctrl+Alt+Shift+3': 'line',
  'Ctrl+Alt+Shift+4': 'ray',
  'Ctrl+Alt+Shift+5': 'circle',
  'Ctrl+Alt+Shift+6': 'angle',
  'Ctrl+Alt+Shift+7': 'triangle',
  'Ctrl+Alt+Shift+8': 'measure',
  'Ctrl+Alt+Shift+9': 'trig',
  'Ctrl+Alt+Shift+0': 'name',
  'Ctrl+Alt+Shift+B': 'label',
  'Ctrl+Alt+Shift+A': 'apply'
};
function deckCombo(e) {
  if (!e.ctrlKey || !e.altKey || !e.shiftKey || e.metaKey) return '';
  const physical = /^(Key|Digit)(.)$/.exec(e.code);
  return physical ? 'Ctrl+Alt+Shift+' + physical[2] : '';
}
function deckFigures() {
  const root = typeof pdfOpen === 'function' && pdfOpen() ? document.getElementById('pdfPages') : document.getElementById('sheet');
  return root ? [...root.querySelectorAll('figure')].filter(fig => fig.graph) : [];
}
function deckGeoFigure() {
  if (drawing?.fig?.isConnected) return drawing.fig;
  const focused = document.activeElement?.closest?.('figure');
  if (focused?.graph && isGeo(focused.graph)) return focused;
  return deckFigures().filter(fig => isGeo(fig.graph)).at(-1) || null;
}
function deckPlotFigure() {
  const live = document.querySelector('figure.plotting:not(.drawing)');
  if (live?.isConnected) return live;
  const focused = document.activeElement?.closest?.('figure');
  if (focused?.querySelector?.('.graph-connect')) return focused;
  return deckFigures().filter(fig => fig.querySelector('.graph-connect')).at(-1) || null;
}
function otherDialogOpen() {
  const graphBox = document.getElementById('graphBox');
  return [...document.querySelectorAll('dialog[open]')].some(box => box !== graphBox);
}
function useDeckGeoTool(tool) {
  let fig = deckGeoFigure();
  if (!fig) {
    document.getElementById('geometryBtn')?.click();
    fig = drawing?.fig;
  } else if (drawing?.fig !== fig) startDraw(fig);
  if (fig && drawing?.fig === fig) setDrawTool(fig, tool);
}
function runDeckAction(action) {
  const graphBox = document.getElementById('graphBox');
  if (action === 'graph') {
    if (!graphBox.open) document.getElementById('graphBtn')?.click();
    return;
  }
  if (action === 'draw') {
    if (!graphBox.open) document.getElementById('graphBtn')?.click();
    else document.getElementById('plotBtn')?.click();
    return;
  }
  if (graphBox.open && (action === 'plot' || action === 'geometry')) {
    document.getElementById(action === 'plot' ? 'plotPointsBtn' : 'geometryBtn')?.click();
    return;
  }
  if (action === 'plot') { document.getElementById('plotPointsBtn')?.click(); return; }
  if (action === 'geometry') { document.getElementById('geometryBtn')?.click(); return; }
  if (action === 'done') {
    if (drawing) stopDraw();
    else if (document.querySelector('figure.plotting:not(.drawing)')) stopPlot();
    else if (graphBox.open) graphBox.close();
    return;
  }
  if (action === 'connect' || action === 'dotted' || action === 'shade') {
    const fig = deckPlotFigure();
    if (!fig) { announce('Plot points first'); return; }
    if (action === 'connect') connectPlottedPoints(fig);
    else changePointStyle(fig, action === 'dotted' ? 'line' : 'shade');
    return;
  }
  if (action === 'apply') {
    const fig = drawing?.fig;
    if (fig) applyGeoText(fig);
    else announce('Choose Name or Label first');
    return;
  }
  useDeckGeoTool(action);
}
window.addEventListener('keydown', e => {
  const action = DECK_KEYS[deckCombo(e)];
  if (!action || e.repeat) return;
  if (otherDialogOpen()) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  runDeckAction(action);
}, true);
