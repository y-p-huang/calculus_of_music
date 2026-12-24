/* A small graph drawer: axes, lines, spectra, and a value readout that follows
   the mouse, a finger, or the arrow keys. */
(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const M = { top: 26, right: 14, bottom: 42, left: 50 };

  function svg(name, attrs, parent) {
    const node = document.createElementNS(NS, name);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    if (parent) parent.appendChild(node);
    return node;
  }

  function niceTicks(lo, hi, target) {
    const raw = (hi - lo) / target;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    const ticks = [];
    for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) {
      ticks.push(Number((i * step).toPrecision(10)));
    }
    return ticks;
  }

  const plain = (v) => v.toLocaleString('en-US', { maximumFractionDigits: 4 });

  class Plot {
    /* opts: label, xLabel, yLabel, x: [lo, hi], y: [lo, hi], height,
             xTicks: [{ at, text }], readX(v), readY(v), snapToPeaks */
    constructor(host, opts) {
      this.host = host;
      this.opts = Object.assign({ height: 250, readX: plain, readY: (v) => v.toFixed(2) }, opts);
      this.data = null;
      host.classList.add('plot');
      this.legend = document.createElement('div');
      this.legend.className = 'plot-legend';
      this.frame = document.createElement('div');
      this.frame.className = 'plot-frame';
      this.frame.tabIndex = 0;
      this.frame.setAttribute('role', 'img');
      this.root = svg('svg', { 'aria-hidden': 'true' }, this.frame);
      this.tip = document.createElement('div');
      this.tip.className = 'plot-tip';
      this.tip.hidden = true;
      this.frame.appendChild(this.tip);
      host.append(this.legend, this.frame);

      this.frame.addEventListener('pointermove', (e) => {
        this.point(e.clientX - this.frame.getBoundingClientRect().left);
      });
      this.frame.addEventListener('pointerleave', () => this.hide());
      this.frame.addEventListener('blur', () => this.hide());
      this.frame.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const middle = (M.left + this.width - M.right) / 2;
        this.point((this.cursor == null ? middle : this.cursor) + (e.key === 'ArrowRight' ? 8 : -8));
      });
      new ResizeObserver(() => {
        if (this.data && this.frame.clientWidth !== this.width) this.draw();
      }).observe(this.frame);
    }

    /* data: { series: [{ name, tone, fn | ys + step, fill }], lines, notes,
               x, y, label } */
    set(data) {
      this.data = data;
      this.draw();
    }

    draw() {
      const { opts, data, root } = this;
      const width = this.frame.clientWidth;
      if (!width || !data) return;
      this.width = width;
      const height = opts.height;
      const [x0, x1] = (this.xr = data.x || opts.x);
      const [y0, y1] = (this.yr = data.y || opts.y);
      const right = width - M.right;
      const bottom = height - M.bottom;
      const px = (this.px = (x) => M.left + ((x - x0) / (x1 - x0)) * (right - M.left));
      const py = (this.py = (y) => bottom - ((y - y0) / (y1 - y0)) * (bottom - M.top));

      this.frame.setAttribute('aria-label', data.label || opts.label);
      root.setAttribute('width', width);
      root.setAttribute('height', height);
      root.replaceChildren();

      for (const y of niceTicks(y0, y1, 5)) {
        svg('line', { x1: M.left, x2: right, y1: py(y), y2: py(y), class: y === 0 ? 'axis' : 'grid' }, root);
        svg('text', { x: M.left - 8, y: py(y) + 4, class: 'tick', 'text-anchor': 'end' }, root).textContent = plain(y);
      }
      const xTicks =
        opts.xTicks || niceTicks(x0, x1, width < 460 ? 4 : 8).map((at) => ({ at, text: plain(at) }));
      for (const t of xTicks) {
        svg('line', { x1: px(t.at), x2: px(t.at), y1: bottom, y2: bottom + 5, class: 'axis' }, root);
        svg('text', { x: px(t.at), y: bottom + 19, class: 'tick', 'text-anchor': 'middle' }, root).textContent = t.text;
      }
      svg('line', { x1: M.left, x2: right, y1: bottom, y2: bottom, class: 'axis' }, root);
      svg('text', { x: (M.left + right) / 2, y: height - 5, class: 'axis-name', 'text-anchor': 'middle' }, root)
        .textContent = opts.xLabel;
      svg('text', { x: 2, y: 13, class: 'axis-name' }, root).textContent = opts.yLabel;

      for (const s of data.series) this.drawSeries(s, bottom);

      for (const line of data.lines || []) {
        if (line.x < x0 || line.x > x1) continue;
        const x = px(line.x);
        svg('line', { x1: x, x2: x, y1: M.top - 8, y2: bottom, class: 'marker-line' }, root);
        const flip = x > (M.left + right) / 2;
        svg('text', {
          x: x + (flip ? -7 : 7), y: M.top + 3, class: 'note', 'text-anchor': flip ? 'end' : 'start',
        }, root).textContent = line.text;
      }
      if (data.notes) data.notes({ svg, root, px, py, right });

      this.cross = svg('line', { y1: M.top, y2: bottom, class: 'cross', visibility: 'hidden' }, root);
      this.dots = data.series.map((s) => svg('circle', { r: 4.5, class: `dot ${s.tone}`, visibility: 'hidden' }, root));
      this.drawLegend();
      this.hide();
    }

    drawSeries(s, bottom) {
      const { px, py, root } = this;
      const [x0, x1] = this.xr;
      const clampY = (y) => Math.max(this.yr[0], Math.min(this.yr[1], y));
      const left = Math.round(px(x0));
      const right = Math.round(px(x1));
      const points = [];
      if (s.fn) {
        for (let p = left; p <= right; p += 0.5) {
          const x = x0 + ((p - left) / (right - left)) * (x1 - x0);
          points.push([p, py(clampY(s.fn(x)))]);
        }
      } else {
        const last = Math.min(s.ys.length - 1, Math.floor(x1 / s.step));
        const perPixel = x1 / s.step / (right - left);
        if (perPixel < 2) {
          for (let i = Math.max(0, Math.ceil(x0 / s.step)); i <= last; i++) {
            points.push([px(i * s.step), py(clampY(s.ys[i]))]);
          }
        } else {
          // Many samples share each pixel: draw their full range so no spike is lost.
          for (let p = left; p < right; p++) {
            const from = Math.floor((x0 + ((p - left) / (right - left)) * (x1 - x0)) / s.step);
            const to = Math.min(last + 1, Math.floor((x0 + ((p + 1 - left) / (right - left)) * (x1 - x0)) / s.step));
            if (from > last) break;
            let lo = Infinity;
            let hi = -Infinity;
            for (let i = from; i < to; i++) {
              if (s.ys[i] < lo) lo = s.ys[i];
              if (s.ys[i] > hi) hi = s.ys[i];
            }
            if (hi === -Infinity) continue;
            if (!s.fill) points.push([p, py(clampY(lo))]);
            points.push([p, py(clampY(hi))]);
          }
        }
      }
      if (!points.length) return;
      const d = 'M' + points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L');
      if (s.fill) {
        svg('path', {
          d: `${d}L${points[points.length - 1][0].toFixed(1)},${bottom}L${points[0][0].toFixed(1)},${bottom}Z`,
          class: `area ${s.tone}`,
        }, root);
      }
      svg('path', { d, class: `line ${s.tone}${s.dense ? ' dense' : ''}` }, root);
    }

    drawLegend() {
      const named = this.data.series.filter((s) => s.name);
      this.legend.replaceChildren();
      this.legend.hidden = named.length < 2;
      if (named.length < 2) return;
      for (const s of named) {
        const item = document.createElement('span');
        const key = document.createElement('i');
        key.className = `key ${s.tone}`;
        item.append(key, s.name);
        this.legend.appendChild(item);
      }
    }

    point(pixel) {
      if (!this.data || !this.px) return;
      const [x0, x1] = this.xr;
      const left = this.px(x0);
      const right = this.px(x1);
      const p = Math.max(left, Math.min(right, pixel));
      this.cursor = p;
      let x = x0 + ((p - left) / (right - left)) * (x1 - x0);
      const lead = this.data.series.find((s) => s.ys);
      if (lead && this.opts.snapToPeaks) {
        const reach = ((x1 - x0) / (right - left)) * 6;
        let best = Math.round(x / lead.step);
        const hi = Math.min(lead.ys.length - 1, Math.floor((x + reach) / lead.step));
        for (let i = Math.max(0, Math.ceil((x - reach) / lead.step)); i <= hi; i++) {
          if (lead.ys[i] > lead.ys[best]) best = i;
        }
        x = best * lead.step;
      } else if (lead) {
        x = Math.round(x / lead.step) * lead.step;
      }
      const rows = this.data.series.map((s) => {
        const y = s.fn ? s.fn(x) : s.ys[Math.round(x / s.step)];
        return { s, y: y === undefined ? NaN : y };
      });
      const cx = this.px(x);
      this.cross.setAttribute('x1', cx);
      this.cross.setAttribute('x2', cx);
      this.cross.setAttribute('visibility', 'visible');
      this.tip.replaceChildren();
      const head = document.createElement('div');
      head.textContent = this.opts.readX(x);
      this.tip.appendChild(head);
      rows.forEach(({ s, y }, i) => {
        const dot = this.dots[i];
        const inside = Number.isFinite(y) && y >= this.yr[0] && y <= this.yr[1];
        dot.setAttribute('visibility', inside ? 'visible' : 'hidden');
        if (inside) {
          dot.setAttribute('cx', cx);
          dot.setAttribute('cy', this.py(y));
        }
        if (!Number.isFinite(y)) return;
        const row = document.createElement('div');
        const value = document.createElement('strong');
        value.textContent = this.opts.readY(y);
        if (rows.length > 1) {
          const key = document.createElement('i');
          key.className = `key ${s.tone}`;
          row.append(key, value, ` ${s.name}`);
        } else {
          row.append(value);
        }
        this.tip.appendChild(row);
      });
      this.tip.hidden = false;
      const w = this.tip.offsetWidth;
      this.tip.style.left = `${cx + 14 + w > this.width ? cx - 14 - w : cx + 14}px`;
    }

    hide() {
      this.cursor = null;
      this.tip.hidden = true;
      if (!this.cross) return;
      this.cross.setAttribute('visibility', 'hidden');
      for (const d of this.dots) d.setAttribute('visibility', 'hidden');
    }
  }

  window.Plot = Plot;
})();
