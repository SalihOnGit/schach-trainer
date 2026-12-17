// Schlanke SVG-Diagramme mit Fadenkreuz und Tooltip (Touch und Maus).
import { h } from './dom.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

function niceTicks(min, max, count = 4) {
  const span = max - min || 1;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((x) => span / x <= count) || step0;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

/**
 * Liniendiagramm. points: [{ y, label, sub }]
 */
export function lineChart({ points, height = 180, color = 'var(--series-1)', yFormat = (v) => String(Math.round(v)), onSelect, area = false }) {
  const W = 360, H = height, L = 40, R = 10, T = 12, B = 22;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
  const box = h('div.chart-box', svg);
  if (!points.length) return box;
  const ys = points.map((p) => p.y);
  let min = Math.min(...ys), max = Math.max(...ys);
  const pad = Math.max(10, (max - min) * 0.1);
  min -= pad; max += pad;
  const x = (i) => L + (points.length === 1 ? (W - L - R) / 2 : (i / (points.length - 1)) * (W - L - R));
  const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  for (const t of niceTicks(min, max)) {
    svg.appendChild(s('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), class: 'grid' }));
    const tx = s('text', { x: L - 6, y: y(t) + 4, class: 'axis', 'text-anchor': 'end' });
    tx.textContent = yFormat(t);
    svg.appendChild(tx);
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join('');
  if (area) svg.appendChild(s('path', { d: `${d}L${x(points.length - 1)},${H - B}L${x(0)},${H - B}Z`, fill: color, opacity: 0.12 }));
  svg.appendChild(s('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const last = points.length - 1;
  svg.appendChild(s('circle', { cx: x(last), cy: y(points[last].y), r: 4, fill: color, stroke: 'var(--surface-1)', 'stroke-width': 2 }));
  // Achsenbeschriftung links/rechts unten
  const first = s('text', { x: L, y: H - 6, class: 'axis' });
  first.textContent = points[0].label || '';
  const lastT = s('text', { x: W - R, y: H - 6, class: 'axis', 'text-anchor': 'end' });
  lastT.textContent = points[last].label || '';
  svg.append(first, lastT);
  attachCrosshair(svg, box, {
    W, H, L, R, T, B, count: points.length, x, y: (i) => y(points[i].y), color,
    text: (i) => `${points[i].label || ''}: ${yFormat(points[i].y)}${points[i].sub ? ` · ${points[i].sub}` : ''}`,
    onSelect,
  });
  return box;
}

function attachCrosshair(svg, box, o) {
  const vline = s('line', { y1: o.T, y2: o.H - o.B, class: 'crosshair', visibility: 'hidden' });
  const dot = s('circle', { r: 5, fill: o.color, stroke: 'var(--surface-1)', 'stroke-width': 2, visibility: 'hidden' });
  svg.append(vline, dot);
  const tip = h('div.chart-tip');
  box.appendChild(tip);
  const idxAt = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * o.W;
    const t = (px - o.L) / (o.W - o.L - o.R);
    return Math.max(0, Math.min(o.count - 1, Math.round(t * (o.count - 1))));
  };
  const show = (ev) => {
    const i = idxAt(ev);
    vline.setAttribute('x1', o.x(i)); vline.setAttribute('x2', o.x(i)); vline.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', o.x(i)); dot.setAttribute('cy', o.y(i)); dot.setAttribute('visibility', 'visible');
    tip.textContent = o.text(i);
    tip.style.display = 'block';
    const pct = o.x(i) / o.W;
    tip.style.left = `${Math.min(70, Math.max(0, pct * 100 - 15))}%`;
    return i;
  };
  const hide = () => { vline.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tip.style.display = 'none'; };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', hide);
  if (o.onSelect) svg.addEventListener('click', (ev) => o.onSelect(idxAt(ev)));
}

/**
 * Bewertungskurve aus meiner Sicht. series: Bauern pro Halbzug-Stellung, markers: [{ply, grob}]
 */
export function evalChart({ series, texts = [], markers = [], current = null, onSelect, height = 150 }) {
  const W = 360, H = height, L = 28, R = 6, T = 8, B = 8;
  const CL = 6;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart eval-chart' });
  const box = h('div.chart-box', svg);
  const n = series.length;
  const x = (i) => L + (n <= 1 ? 0 : (i / (n - 1)) * (W - L - R));
  const y = (v) => T + (1 - (Math.max(-CL, Math.min(CL, v)) + CL) / (2 * CL)) * (H - T - B);
  for (const t of [-5, 0, 5]) {
    svg.appendChild(s('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? 'zero' : 'grid' }));
    const tx = s('text', { x: L - 5, y: y(t) + 4, class: 'axis', 'text-anchor': 'end' });
    tx.textContent = t > 0 ? `+${t}` : String(t);
    svg.appendChild(tx);
  }
  const line = series.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const uid = Math.random().toString(36).slice(2, 8);
  const defs = s('defs');
  const clipUp = s('clipPath', { id: `up-${uid}` });
  clipUp.appendChild(s('rect', { x: 0, y: 0, width: W, height: y(0) }));
  const clipDown = s('clipPath', { id: `down-${uid}` });
  clipDown.appendChild(s('rect', { x: 0, y: y(0), width: W, height: H }));
  defs.append(clipUp, clipDown);
  svg.appendChild(defs);
  const areaPath = `${line}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  svg.appendChild(s('path', { d: areaPath, fill: 'var(--pos)', opacity: 0.35, 'clip-path': `url(#up-${uid})` }));
  svg.appendChild(s('path', { d: areaPath, fill: 'var(--neg)', opacity: 0.35, 'clip-path': `url(#down-${uid})` }));
  svg.appendChild(s('path', { d: line, fill: 'none', stroke: 'var(--text-primary)', 'stroke-width': 1.5, opacity: 0.8 }));
  for (const m of markers) {
    if (m.ply + 1 >= n) continue;
    svg.appendChild(s('circle', { cx: x(m.ply + 1), cy: y(series[m.ply + 1]), r: m.grob ? 5 : 3.5, fill: m.grob ? 'var(--critical)' : 'var(--warning)', stroke: 'var(--surface-1)', 'stroke-width': 1.5 }));
  }
  let cur = null;
  if (current != null) {
    cur = s('line', { x1: x(current), x2: x(current), y1: T, y2: H - B, class: 'current' });
    svg.appendChild(cur);
  }
  attachCrosshair(svg, box, {
    W, H, L, R, T, B, count: n, x, y: (i) => y(series[i]), color: 'var(--text-primary)',
    text: (i) => `${i === 0 ? 'Start' : `Nach Halbzug ${i}`}: ${texts[i] || series[i].toFixed(1)}`,
    onSelect,
  });
  box.setCurrent = (i) => {
    if (!cur) { cur = s('line', { y1: T, y2: H - B, class: 'current' }); svg.appendChild(cur); }
    cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i));
  };
  return box;
}

/** Horizontaler Balken mit Wert (für Trefferquoten). */
export function meter(value, max = 1, color = 'var(--series-1)') {
  const pct = Math.max(0, Math.min(1, max ? value / max : 0)) * 100;
  return h('div.meter', h('div.meter-fill', { style: { width: `${pct}%`, background: color } }));
}
