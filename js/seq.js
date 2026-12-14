/*
 * seq.js — numbered sequence diagrams drawn as SVG.
 * Draws the live trace (dark, grows as the demo runs) and the Flow reference diagrams
 * (light, with lane heads top and bottom; their steps live in reference.js).
 */
(function (global) {
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const THEMES = {
    dark: { line: '#D9DCDF', text: '#ECEDEE', sub: '#9BA1A6', life: 'rgba(255,255,255,.10)', badge: '#85F382', badgeText: '#111214', noteFill: 'rgba(255,255,255,.06)', noteStroke: 'rgba(255,255,255,.20)', noteText: '#ECEDEE', sel: 'rgba(255,255,255,.07)', head: '#26282C', headText: '#FFFFFF', headStroke: 'rgba(255,255,255,.16)' },
    light: { line: '#1C1C1C', text: '#1C1C1C', sub: '#56665B', life: '#C9D6CC', badge: '#143720', badgeText: '#85F382', noteFill: '#D5FDD3', noteStroke: '#143720', noteText: '#143720', sel: '#EEF9EE', head: '#143720', headText: '#FFFFFF', headStroke: '#143720' },
  };

  const textW = (s, size) => s.length * size * 0.56;

  /**
   * Draw a sequence diagram into an <svg>.
   * opts: { lanes, rows, theme, width, header (bool), selected, rowH }
   * rows: { note, at? } | { from, to, label, sub?, dashed?, num, idx? }
   * Returns the drawing height.
   */
  function draw(svg, opts) {
    const t = THEMES[opts.theme || 'dark'];
    const W = Math.max(opts.width || svg.clientWidth || 800, 560);
    const n = opts.lanes.length;
    const rowH = opts.rowH || 38;
    const pad = 8;
    const X = (i) => pad + ((i + 0.5) * (W - 2 * pad)) / n;
    const headH = opts.header ? 34 : 0;
    const boxW = Math.min(150, (W - 2 * pad) / n - 12);
    let y = opts.header ? headH + 18 : 6;
    const body = [];
    const fs = 12;

    for (const r of opts.rows) {
      if (r.note) {
        let w = textW(r.note, 12) + 26, x;
        if (r.span) {
          const a = X(r.span[0]) - boxW / 2, b = X(r.span[1]) + boxW / 2;
          w = Math.max(w, b - a); x = (a + b) / 2 - w / 2;
        } else {
          const cx = r.at != null ? X(r.at) : W / 2;
          x = cx - w / 2;
        }
        x = Math.min(Math.max(x, 4), W - w - 4);
        y += 12;
        body.push(`<rect x="${x}" y="${y}" width="${w}" height="22" rx="3" fill="${t.noteFill}" stroke="${t.noteStroke}"/><text x="${x + w / 2}" y="${y + 15}" text-anchor="middle" font-size="12" font-weight="700" fill="${t.noteText}">${esc(r.note)}</text>`);
        y += 22;
        continue;
      }
      const self = r.from === r.to;
      y += self ? rowH + 8 : rowH;
      const x1 = X(r.from), x2 = X(r.to);
      if (r.idx != null) {
        if (r.idx === opts.selected) body.push(`<rect x="0" y="${y - rowH + 6}" width="${W}" height="${rowH + (self ? 8 : 0)}" fill="${t.sel}"/>`);
      }
      const dash = r.dashed ? ' stroke-dasharray="5 4"' : '';
      const label = r.label + (r.sub ? '  ' : '');
      const lw = textW(label, fs) + (r.sub ? textW(r.sub, fs - 1) : 0);
      if (self) {
        const right = x1 < W * 0.6;
        const dx = right ? 28 : -28;
        body.push(`<path d="M${x1} ${y - 12} H${x1 + dx} V${y} H${x1 + (right ? 6 : -6)}" fill="none" stroke="${t.line}" stroke-width="1.3"${dash}/>`);
        body.push(`<polygon points="${x1},${y} ${x1 + (right ? 8 : -8)},${y - 4} ${x1 + (right ? 8 : -8)},${y + 4}" fill="${t.line}"/>`);
        const tx = right ? x1 + dx + 8 : x1 + dx - 8;
        body.push(`<text x="${tx}" y="${y - 3}" text-anchor="${right ? 'start' : 'end'}" font-size="${fs}" fill="${t.text}">${esc(label)}${r.sub ? `<tspan fill="${t.sub}" font-size="${fs - 1}">${esc(r.sub)}</tspan>` : ''}</text>`);
        body.push(`<circle cx="${x1}" cy="${y - 12}" r="8" fill="${t.badge}"/><text x="${x1}" y="${y - 8.5}" text-anchor="middle" font-size="9.5" font-weight="800" fill="${t.badgeText}">${r.num}</text>`);
      } else {
        const dir = x2 > x1 ? 1 : -1;
        body.push(`<line x1="${x1}" y1="${y}" x2="${x2 - dir * 7}" y2="${y}" stroke="${t.line}" stroke-width="1.3"${dash}/>`);
        body.push(`<polygon points="${x2},${y} ${x2 - dir * 8},${y - 4} ${x2 - dir * 8},${y + 4}" fill="${t.line}"/>`);
        const mid = (x1 + x2) / 2;
        const cx = Math.min(Math.max(mid, lw / 2 + 4), W - lw / 2 - 4);
        body.push(`<text x="${cx}" y="${y - 12}" text-anchor="middle" font-size="${fs}" fill="${t.text}">${esc(label)}${r.sub ? `<tspan fill="${t.sub}" font-size="${fs - 1}">${esc(r.sub)}</tspan>` : ''}</text>`);
        body.push(`<circle cx="${x1}" cy="${y}" r="8" fill="${t.badge}"/><text x="${x1}" y="${y + 3.5}" text-anchor="middle" font-size="9.5" font-weight="800" fill="${t.badgeText}">${r.num}</text>`);
      }
      if (r.idx != null) body.push(`<rect class="hit" data-act="selEv" data-arg="${r.idx}" x="0" y="${y - rowH + 6}" width="${W}" height="${rowH + (self ? 8 : 0)}" fill="transparent" style="cursor:pointer"><title>${esc(r.label)}</title></rect>`);
    }

    y += 18;
    const H = y + (opts.header ? headH + 6 : 0);
    const heads = (yy) => opts.lanes.map((l, i) => `<rect x="${X(i) - boxW / 2}" y="${yy}" width="${boxW}" height="${headH}" rx="3" fill="${t.head}" stroke="${t.headStroke}"/><text x="${X(i)}" y="${yy + 21}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${t.headText}">${esc(l)}</text>`).join('');
    const lifeTop = opts.header ? headH : 0, lifeBot = opts.header ? H - headH : H;
    const lifelines = opts.lanes.map((_, i) => `<line x1="${X(i)}" y1="${lifeTop}" x2="${X(i)}" y2="${lifeBot}" stroke="${t.life}" stroke-width="1"/>`).join('');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.innerHTML = `<g font-family="Manrope, Arial, sans-serif">${lifelines}${opts.header ? heads(0) + heads(H - headH) : ''}${body.join('')}</g>`;
    return H;
  }

  global.SEQ = { draw };
})(window);
