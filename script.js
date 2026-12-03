/* PDE Lab: interface and figures. The numerics live in pde.js. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const T_END = 0.05, ALPHA = 1;
  let C = {};
  function hex(c) { const m = /^#([0-9a-f]{6})$/i.exec(c); return m ? [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)) : [128, 128, 128]; }
  function readColors() {
    C = { plate: css('--plate'), ink: css('--ink'), muted: css('--muted'), dim: css('--dim'), rule: css('--rule'), strong: css('--rule-strong'),
      out: css('--out'), cut: css('--cut'), mask: css('--mask'), grid: css('--grid'), gridStrong: css('--grid-strong') };
    C.rgb = { plate: hex(C.plate), out: hex(C.out), cut: hex(C.cut) };
  }
  readColors();
  const SCHEME_COLOR = s => (s === 'ftcs' ? C.ink : s === 'btcs' ? C.mask : C.out);
  const SCHEME_NAME = { ftcs: 'FTCS', btcs: 'BTCS', cn: 'Crank–Nicolson' };

  /* ---------- helpers ---------- */
  function niceStep(span, target) { const raw = span / target, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
  function ticks(lo, hi, target) { const st = niceStep(hi - lo, target), out = []; for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + 1e-9; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : +v.toPrecision(12)); return out; }
  const fmtNum = v => (Math.abs(v) < 1e-9 ? '0' : String(+v.toPrecision(3)));
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const fmtLog = v => '10' + String(Math.round(Math.log10(v))).split('').map(c => SUP[c]).join('');
  const decades = (lo, hi, step) => { const o = []; for (let e = Math.ceil(Math.log10(lo) - 1e-9); e <= Math.log10(hi) + 1e-9; e += step || 1) o.push(Math.pow(10, e)); return o; };
  const sci = v => (v === 0 ? '0' : v.toExponential(1).replace('e+', 'e').replace(/e(-?)0*(\d)/, 'e$1$2'));
  function figure(canvas, draw) {
    const f = { canvas, w: 0, h: 0, dpr: 1, ctx: canvas.getContext('2d') };
    f.draw = function () {
      const dpr = Math.min(window.devicePixelRatio || 1, 3), w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      if (w !== f.w || h !== f.h || dpr !== f.dpr) { f.w = w; f.h = h; f.dpr = dpr; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      f.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); f.ctx.clearRect(0, 0, w, h); draw(f.ctx, w, h, f);
    };
    new ResizeObserver(f.draw).observe(canvas);
    return f;
  }
  function panel(box, r) {
    const lx = r.xlog ? Math.log10 : (v => v), ly = r.ylog ? Math.log10 : (v => v);
    return Object.assign({}, box, r, {
      px: v => box.x + (lx(v) - lx(r.x0)) / (lx(r.x1) - lx(r.x0)) * box.w,
      py: v => box.y + box.h - (ly(v) - ly(r.y0)) / (ly(r.y1) - ly(r.y0)) * box.h });
  }
  function frame(ctx, P, xt, yt, o) {
    o = o || {};
    ctx.save(); ctx.lineWidth = 1; ctx.font = '11px ' + SANS; ctx.fillStyle = C.muted; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    yt.forEach(v => { const y = Math.round(P.py(v)) + 0.5; ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(P.x, y); ctx.lineTo(P.x + P.w, y); ctx.stroke(); ctx.fillText((o.fy || fmtNum)(v), P.x - 7, y); });
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    xt.forEach(v => { const x = Math.round(P.px(v)) + 0.5; ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(x, P.y); ctx.lineTo(x, P.y + P.h); ctx.stroke(); ctx.fillText((o.fx || fmtNum)(v), x, P.y + P.h + 6); });
    ctx.strokeStyle = C.strong; ctx.strokeRect(P.x + 0.5, P.y + 0.5, P.w - 1, P.h - 1); ctx.restore();
  }
  function label(ctx, text, x, y, color, align, size, weight) { ctx.save(); ctx.font = (weight ? weight + ' ' : '') + (size || 12) + 'px ' + SANS; ctx.fillStyle = color || C.muted; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, x, y); ctx.restore(); }
  function line(ctx, P, xs, ys, color, lw, dash) {
    ctx.save(); ctx.beginPath(); ctx.rect(P.x, P.y, P.w, P.h); ctx.clip(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); let st = false; for (let i = 0; i < xs.length; i++) { if (!(ys[i] > 0) && P.ylog) { st = false; continue; } const x = P.px(xs[i]), y = P.py(ys[i]); st ? ctx.lineTo(x, y) : ctx.moveTo(x, y); st = true; } ctx.stroke(); ctx.restore();
  }
  function dots(ctx, P, xs, ys, color, r) {
    ctx.save(); ctx.beginPath(); ctx.rect(P.x, P.y, P.w, P.h); ctx.clip(); ctx.fillStyle = color; ctx.strokeStyle = C.plate; ctx.lineWidth = 1.5;
    for (let i = 0; i < xs.length; i++) { if (!isFinite(ys[i])) continue; ctx.beginPath(); ctx.arc(P.px(xs[i]), P.py(ys[i]), r || 4, 0, 6.2832); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  /* ---------- heat-map drawing ---------- */
  const off = document.createElement('canvas');
  function drawField(ctx, w, h, field, N, vmin, vmax, diverging, box) {
    off.width = N; off.height = N;
    const octx = off.getContext('2d'), img = octx.createImageData(N, N), d = img.data, p = C.rgb.plate, hi = C.rgb.out, lo = C.rgb.cut;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let v = field[i * N + j], t, target;     // row = y (flip), column = x
      if (!isFinite(v)) v = 0;
      if (diverging) { t = Math.max(-1, Math.min(1, v / vmax)); target = t >= 0 ? hi : lo; t = Math.pow(Math.abs(t), 0.7); }
      else { t = Math.max(0, Math.min(1, (v - vmin) / (vmax - vmin))); target = hi; }
      const k = ((N - 1 - j) * N + i) * 4;
      d[k] = p[0] + (target[0] - p[0]) * t; d[k + 1] = p[1] + (target[1] - p[1]) * t; d[k + 2] = p[2] + (target[2] - p[2]) * t; d[k + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, box.x, box.y, box.s, box.s);
    ctx.strokeStyle = C.strong; ctx.lineWidth = 1; ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.s - 1, box.s - 1); ctx.restore();
  }
  function squareBox(w, h) { const pad = 14, top = 34, s = Math.min(w - 2 * pad, h - top - pad); return { x: (w - s) / 2, y: top, s }; }

  /* =================== Figure 1: the heat equation =================== */
  const H = { scheme: 'ftcs', ic: 'smooth', N: 32, dtf: -0.3, spd: 1, playing: true, st: null, modes: null, u0: null, exact: null,
    hist: { t: [], u: [], e: [] }, steps: 1, dt: 0, r: 0, hold: 0, diverged: false, err: 0, maxu: 0, vmax: 1, lastRec: 0, recEvery: 1, target: 0 };
  const limitDt = N => PDE.ftcsLimit(ALPHA, 1 / (N + 1));

  function heatReset() {
    const N = H.N, lim = limitDt(N), dt0 = lim * Math.pow(10, H.dtf);
    H.steps = Math.max(1, Math.round(T_END / dt0)); H.dt = T_END / H.steps; H.r = ALPHA * H.dt / Math.pow(1 / (N + 1), 2);
    H.modes = PDE.modesFor(H.ic, N); H.u0 = PDE.initialField(H.modes, N);
    H.st = PDE.heatStepper(H.scheme, N, ALPHA, H.dt, H.u0);
    H.vmax = Math.max.apply(null, Array.from(H.u0)) * 1.02;
    H.hist = { t: [0], u: [PDE.maxNorm(H.u0, new Float64Array(H.u0.length))], e: [1e-9] };
    H.recEvery = Math.max(1, Math.ceil(H.steps / 500)); H.diverged = false; H.hold = 0; H.target = 0;
    H.exact = PDE.exactField(H.modes, N, ALPHA, 0, 'cont'); H.err = 0; H.maxu = H.hist.u[0]; H.errField = new Float64Array(N * N);
  }
  function heatMeasure() {
    const S = H.st, N = H.N;
    H.exact = PDE.exactField(H.modes, N, ALPHA, S.t, 'cont');
    let me = 0, mu = 0;
    for (let k = 0; k < S.u.length; k++) { const e = S.u[k] - H.exact[k]; H.errField[k] = e; const a = Math.abs(e); if (!(a <= me)) me = a; const b = Math.abs(S.u[k]); if (!(b <= mu)) mu = b; }
    H.err = me; H.maxu = mu;
  }
  function heatAdvance(dtSim) {
    const S = H.st;
    if (S.steps >= H.steps || H.diverged) { H.hold += dtSim; if (H.hold > 1.1) heatReset(); return; }
    H.target += dtSim; const t0 = performance.now();
    while (S.t < H.target - 1e-12 && S.steps < H.steps && performance.now() - t0 < 12) {
      S.step();
      if (S.steps % H.recEvery === 0 || S.steps === H.steps) { heatMeasure(); H.hist.t.push(S.t); H.hist.u.push(H.maxu); H.hist.e.push(Math.max(H.err, 1e-9)); }
      if (!isFinite(H.maxu) || H.maxu > 1e12) { H.diverged = true; break; }
    }
    if (S.t < H.target - 1e-12 && !H.diverged) H.target = S.t;      // could not keep up: stop running ahead
    heatMeasure();
  }

  const fHeat = figure($('fHeat'), (ctx, w, h) => {
    if (!H.st) return;
    const b = squareBox(w, h);
    label(ctx, 'Temperature (' + SCHEME_NAME[H.scheme] + ')', 14, 22, C.ink, 'left', 12);
    label(ctx, 't = ' + H.st.t.toFixed(4), w - 14, 22, C.muted, 'right', 12);
    drawField(ctx, w, h, H.st.u, H.N, 0, H.vmax, false, b);
    if (H.diverged) { ctx.save(); ctx.fillStyle = C.cut; ctx.font = '600 14px ' + SANS; ctx.textAlign = 'center'; ctx.fillText('Blew up', w / 2, b.y + b.s / 2 - 4); ctx.font = '12px ' + SANS; ctx.fillText('values exceed 10¹²', w / 2, b.y + b.s / 2 + 14); ctx.restore(); }
  });
  const fErr = figure($('fErr'), (ctx, w, h) => {
    if (!H.st) return;
    const b = squareBox(w, h);
    let rng = 0; for (let k = 0; k < H.errField.length; k++) { const a = Math.abs(H.errField[k]); if (a > rng) rng = a; }
    if (!(rng > 0)) rng = 1e-12;
    label(ctx, 'Error against exact', 14, 22, C.ink, 'left', 12);
    label(ctx, 'scale ± ' + sci(rng), w - 14, 22, C.cut, 'right', 12);
    drawField(ctx, w, h, H.errField, H.N, 0, rng, true, b);
  });
  const fHist = figure($('fHist'), (ctx, w, h) => {
    const L = 52, R = 14, T = 30, B = 32;
    const P = panel({ x: L, y: T, w: w - L - R, h: h - T - B }, { x0: 0, x1: T_END, y0: 1e-9, y1: 1e9, ylog: true });
    frame(ctx, P, ticks(0, T_END, 5), decades(1e-8, 1e8, 4), { fy: fmtLog, fx: v => (+v.toPrecision(2)).toString() });
    const clip = a => a.map(v => Math.min(Math.max(v, 1e-9), 1e9));
    line(ctx, P, H.hist.t, clip(H.hist.u), C.ink, 2);
    line(ctx, P, H.hist.t, clip(H.hist.e), C.cut, 2);
    label(ctx, 'largest temperature', P.x + 8, P.y + 16, C.ink, 'left', 11);
    label(ctx, 'largest error', P.x + 8, P.y + 30, C.cut, 'left', 11);
    label(ctx, 'time', P.x + P.w, h - 6, C.muted, 'right', 11);
  });

  function readoutHeat() {
    const N = H.N, h = 1 / (N + 1), lim = limitDt(N), S = H.st;
    $('rR').textContent = H.r.toFixed(H.r < 10 ? 3 : 1);
    const unstable = H.scheme === 'ftcs' && H.r > 0.25 + 1e-12;
    $('rStab').textContent = H.scheme === 'ftcs' ? (unstable ? 'Unstable' : 'Stable') : 'Stable';
    $('rStabS').textContent = H.scheme === 'ftcs' ? (unstable ? 'r above 1/4' : 'r ≤ 1/4 holds') : 'for any r';
    $('rStabBox').className = 'stat' + (unstable ? ' warn' : ' ok');
    const mu = -8 * Math.pow(Math.sin(N * Math.PI * h / 2), 2), g = PDE.amplification(H.scheme, H.r, mu);
    $('rG').textContent = g.toFixed(3); $('rGBox').className = 'stat' + (Math.abs(g) > 1 + 1e-12 ? ' warn' : '');
    $('rSteps').textContent = H.steps.toLocaleString('en-US'); $('rStepsS').textContent = 'Δt = ' + sci(H.dt) + ' = ' + (H.dt / lim).toPrecision(2) + ' × limit';
    $('rErr').textContent = H.diverged ? 'diverged' : sci(H.err); $('rErrS').textContent = H.diverged ? 'stopped at t = ' + S.t.toFixed(4) : 'at t = ' + S.t.toFixed(4);
    $('rWork').textContent = Math.round(S.work).toLocaleString('en-US');
  }
  function syncHeatControls() {
    H.scheme = document.querySelector('input[name="scheme"]:checked').value; H.ic = document.querySelector('input[name="ic"]:checked').value;
    H.N = +$('gn').value; H.dtf = +$('dtf').value; H.spd = +$('spd').value;
    [['gn', v => v + ' × ' + v], ['dtf', v => (Math.pow(10, v)).toPrecision(2) + ' × limit'], ['spd', v => (+v).toFixed(1) + '×']].forEach(a => {
      const el = $(a[0]); const mn = +el.min, mx = +el.max; el.style.setProperty('--pct', ((+el.value - mn) / (mx - mn) * 100) + '%'); $(a[0] + 'Out').textContent = a[1](+el.value);
    });
  }
  function onHeat() { syncHeatControls(); heatReset(); heatRedraw(); }
  function heatRedraw() { readoutHeat(); fHeat.draw(); fErr.draw(); fHist.draw(); }
  ['gn', 'dtf'].forEach(id => $(id).addEventListener('input', onHeat));
  $('spd').addEventListener('input', syncHeatControls);
  document.querySelectorAll('input[name="scheme"],input[name="ic"]').forEach(e => e.addEventListener('change', onHeat));

  /* =================== Figure 2: convergence and cost =================== */
  const ST = { done: false, pct: 0, a: null, b: null, fit: {} };
  const STEPS = { ftcs: [256, 512, 1024, 2048, 4096, 8192, 16384, 32768], btcs: [4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768], cn: [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024] };
  function runStudy() {
    const jobs = [], N = 32, modes = PDE.modesFor('smooth', N), u0 = PDE.initialField(modes, N), ex = PDE.exactField(modes, N, ALPHA, T_END, 'semi');
    ST.a = { h: [], e: [] }; ST.b = { ftcs: { dt: [], e: [], w: [] }, btcs: { dt: [], e: [], w: [] }, cn: { dt: [], e: [], w: [] } };
    [7, 11, 15, 23, 31, 39, 47].forEach(n => jobs.push(() => {
      const m = PDE.modesFor('smooth', n), a = PDE.initialField(m, n), S = PDE.heatRun('cn', n, ALPHA, T_END / 200, T_END, a);
      ST.a.h.push(1 / (n + 1)); ST.a.e.push(PDE.maxNorm(S.u, PDE.exactField(m, n, ALPHA, T_END, 'cont'))); }));
    Object.keys(STEPS).forEach(s => STEPS[s].forEach(n => jobs.push(() => {
      const S = PDE.heatRun(s, N, ALPHA, T_END / n, T_END, u0), o = ST.b[s];
      o.dt.push(T_END / n); o.e.push(PDE.maxNorm(S.u, ex)); o.w.push(S.work); })));
    let i = 0;
    (function next() {
      const t0 = performance.now();
      while (i < jobs.length && performance.now() - t0 < 25) { jobs[i++](); }
      ST.pct = i / jobs.length; fConvH.draw(); fConvT.draw(); fWork.draw();
      if (i < jobs.length) setTimeout(next, 0);
      else {
        ST.done = true;
        ST.fit.h = PDE.slope(ST.a.h, ST.a.e);
        ST.fit.ftcs = PDE.slope(ST.b.ftcs.dt, ST.b.ftcs.e);
        ST.fit.btcs = PDE.slope(ST.b.btcs.dt.slice(-8), ST.b.btcs.e.slice(-8));    // smallest steps (the asymptotic range)
        ST.fit.cn = PDE.slope(ST.b.cn.dt.slice(-6), ST.b.cn.e.slice(-6));
        fConvH.draw(); fConvT.draw(); fWork.draw();
      }
    })();
  }
  function progressText(ctx, w, h) { label(ctx, 'computing… ' + Math.round(ST.pct * 100) + '%', w / 2, h / 2, C.muted, 'center', 13); }
  const fConvH = figure($('fConvH'), (ctx, w, h) => {
    const L = 52, R = 14, T = 30, B = 40;
    const P = panel({ x: L, y: T, w: w - L - R, h: h - T - B }, { x0: 0.015, x1: 0.15, y0: 3e-5, y1: 1e-2, xlog: true, ylog: true });
    frame(ctx, P, [0.02, 0.05, 0.1], decades(1e-4, 1e-2), { fy: fmtLog, fx: v => String(v) });
    label(ctx, 'Error against grid spacing h', P.x, 18, C.ink, 'left', 12); label(ctx, 'h', P.x + P.w / 2, h - 8, C.muted, 'center', 11);
    if (!ST.a || !ST.a.h.length) { progressText(ctx, w, h); return; }
    line(ctx, P, ST.a.h, ST.a.e, C.out, 1.6); dots(ctx, P, ST.a.h, ST.a.e, C.out, 4);
    if (ST.done) label(ctx, 'slope ' + ST.fit.h.toFixed(2), P.x + P.w - 8, P.y + P.h - 10, C.out, 'right', 12, 600);
    else progressText(ctx, w, h);
  });
  const fConvT = figure($('fConvT'), (ctx, w, h) => {
    const L = 52, R = 14, T = 30, B = 40;
    const P = panel({ x: L, y: T, w: w - L - R, h: h - T - B }, { x0: 1.2e-6, x1: 3e-2, y0: 1e-8, y1: 1e-1, xlog: true, ylog: true });
    frame(ctx, P, decades(1e-6, 1e-2), decades(1e-8, 1e-1, 2), { fy: fmtLog, fx: fmtLog });
    label(ctx, 'Error against time step Δt', P.x, 18, C.ink, 'left', 12); label(ctx, 'Δt', P.x + P.w / 2, h - 8, C.muted, 'center', 11);
    const lim = limitDt(32), x = Math.round(P.px(lim)) + 0.5;
    ctx.save(); ctx.strokeStyle = C.mask; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x, P.y); ctx.lineTo(x, P.y + P.h); ctx.stroke(); ctx.restore();
    label(ctx, 'FTCS limit', x + 5, P.y + 14, C.mask, 'left', 11);
    if (!ST.b) { progressText(ctx, w, h); return; }
    ['btcs', 'ftcs', 'cn'].forEach(s => { const o = ST.b[s]; line(ctx, P, o.dt, o.e, SCHEME_COLOR(s), s === 'ftcs' ? 1.2 : 1.8); dots(ctx, P, o.dt, o.e, SCHEME_COLOR(s), s === 'ftcs' ? 2.2 : 3.8); });
    if (ST.done) {
      [['ftcs', 14], ['btcs', 28], ['cn', 42]].forEach(a => label(ctx, SCHEME_NAME[a[0]] + ': slope ' + ST.fit[a[0]].toFixed(2), P.x + P.w - 8, P.y + P.h - 56 + a[1], SCHEME_COLOR(a[0]), 'right', 11, 600));
    } else progressText(ctx, w, h);
  });
  const fWork = figure($('fWork'), (ctx, w, h) => {
    const L = 52, R = 14, T = 30, B = 40;
    const P = panel({ x: L, y: T, w: w - L - R, h: h - T - B }, { x0: 10, x1: 2e5, y0: 1e-8, y1: 1e-1, xlog: true, ylog: true });
    frame(ctx, P, decades(10, 1e5), decades(1e-8, 1e-1, 2), { fy: fmtLog, fx: fmtLog });
    label(ctx, 'Error against work (32 × 32 grid, to t = 0.05)', P.x, 18, C.ink, 'left', 12); label(ctx, 'work: Laplacian evaluations', P.x + P.w / 2, h - 8, C.muted, 'center', 11);
    if (!ST.b) { progressText(ctx, w, h); return; }
    ['ftcs', 'btcs', 'cn'].forEach(s => { const o = ST.b[s]; line(ctx, P, o.w, o.e, SCHEME_COLOR(s), 1.8); dots(ctx, P, o.w, o.e, SCHEME_COLOR(s), 3.5); });
    if (ST.done) {
      const target = 1e-5, at = s => { const o = ST.b[s]; for (let i = 1; i < o.e.length; i++) if (o.e[i] <= target && o.e[i - 1] > target) { const f = (Math.log(target) - Math.log(o.e[i - 1])) / (Math.log(o.e[i]) - Math.log(o.e[i - 1])); return Math.exp(Math.log(o.w[i - 1]) + f * (Math.log(o.w[i]) - Math.log(o.w[i - 1]))); } return null; };
      [['cn', 14], ['ftcs', 28], ['btcs', 42]].forEach(a => { const wk = at(a[0]); label(ctx, SCHEME_NAME[a[0]] + (wk ? ': error 10⁻⁵ costs about ' + (Math.round(wk / 10) * 10).toLocaleString('en-US') : ': does not reach 10⁻⁵'), P.x + P.w - 8, P.y + P.h - 56 + a[1], SCHEME_COLOR(a[0]), 'right', 11, 600); });
    } else progressText(ctx, w, h);
  });

  /* =================== Figure 3: the wave equation =================== */
  const W = { N: 96, Cn: 0.5, spd: 1, st: null, diverged: false, acc: 0, max: 1, hold: 0 };
  function waveReset() {
    const N = W.N, f = new Float64Array(N * N), h = 1 / (N + 1), s = 0.05;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = (i + 1) * h - 0.5, y = (j + 1) * h - 0.5; f[i * N + j] = Math.exp(-(x * x + y * y) / (2 * s * s)); }
    W.st = PDE.waveStepper(N, W.Cn, f); W.diverged = false; W.acc = 0; W.max = 1; W.hold = 0;
  }
  function waveAdvance(dtSim) {
    if (W.diverged) { W.hold += dtSim; if (W.hold > 3) waveReset(); return; }
    const h = 1 / (W.N + 1), per = W.Cn * h;                 // c = 1, so one step is C h of time
    W.acc += dtSim * 0.25 * W.spd / per; const t0 = performance.now();
    while (W.acc >= 1 && performance.now() - t0 < 12) {
      W.st.step(); W.acc -= 1;
      if (W.st.steps % 8 === 0) { let m = 0; const u = W.st.u; for (let k = 0; k < u.length; k++) { const a = Math.abs(u[k]); if (!(a <= m)) m = a; } W.max = m; if (!isFinite(m) || m > 1e3) { W.diverged = true; break; } }
    }
    if (W.acc > 50) W.acc = 0;
  }
  const fWave = figure($('fWave'), (ctx, w, h) => {
    if (!W.st) return;
    const b = squareBox(w, h);
    label(ctx, 'Wave pulse, leapfrog', 14, 22, C.ink, 'left', 12);
    label(ctx, 'c·t = ' + (W.st.steps * W.Cn / (W.N + 1)).toFixed(2), w - 14, 22, C.muted, 'right', 12);
    drawField(ctx, w, h, W.st.u, W.N, 0, 0.5, true, b);
    if (W.diverged) { ctx.save(); ctx.fillStyle = C.cut; ctx.font = '600 14px ' + SANS; ctx.textAlign = 'center'; ctx.fillText('Blew up', w / 2, b.y + b.s / 2 - 4); ctx.font = '12px ' + SANS; ctx.fillText('C is above 1/√2', w / 2, b.y + b.s / 2 + 14); ctx.restore(); }
  });
  /* dispersion: measured dots, recomputed when C settles */
  const D = { key: '', axis: [], diag: [], axisX: [], diagX: [] };
  function measureDots() {
    const key = W.Cn.toFixed(3); if (key === D.key) return; D.key = key;
    D.axis = []; D.diag = []; D.axisX = []; D.diagX = [];
    if (W.Cn >= PDE.waveLimit - 1e-9) { fDisp.draw(); return; }
    const N = 31, h = 1 / (N + 1);
    [3, 4, 6, 8, 11, 14].forEach(m => {
      const a = PDE.measureMode(N, W.Cn, m, 1, 300), d = PDE.measureMode(N, W.Cn, m, m, 300);
      D.axis.push(a.ratio); D.axisX.push(2 / (Math.hypot(m, 1) * h)); D.diag.push(d.ratio); D.diagX.push(2 / (Math.hypot(m, m) * h));
    });
    fDisp.draw();
  }
  let dispTimer = 0; const queueDots = () => { clearTimeout(dispTimer); dispTimer = setTimeout(measureDots, 140); };
  const fDisp = figure($('fDisp'), (ctx, w, h) => {
    const L = 52, R = 14, T = 34, B = 40, Cn = W.Cn, lim = Cn < PDE.waveLimit - 1e-9;
    const P = panel({ x: L, y: T, w: w - L - R, h: h - T - B }, { x0: 3, x1: 30, y0: 0.7, y1: 1.02 });
    frame(ctx, P, [5, 10, 15, 20, 25, 30], [0.7, 0.8, 0.9, 1], { fy: v => v.toFixed(1) });
    label(ctx, 'Speed of a wave on the grid, v / c', 14, 22, C.ink, 'left', 12); label(ctx, 'points per wavelength', P.x + P.w / 2, h - 8, C.muted, 'center', 11);
    const xs = [], a = [], d = [];
    for (let x = 3; x <= 30.001; x += 0.25) { const k = 2 * Math.PI / x; xs.push(x); a.push(PDE.phaseRatio(k, 0, 1, Cn)); d.push(PDE.phaseRatio(k / Math.SQRT2, k / Math.SQRT2, 1, Cn)); }
    ctx.save(); ctx.strokeStyle = C.dim; ctx.setLineDash([5, 4]); ctx.lineWidth = 1; const y1 = Math.round(P.py(1)) + 0.5; ctx.beginPath(); ctx.moveTo(P.x, y1); ctx.lineTo(P.x + P.w, y1); ctx.stroke(); ctx.restore();
    line(ctx, P, xs, a.map(v => (isFinite(v) ? v : 0)), C.out, 2); line(ctx, P, xs, d.map(v => (isFinite(v) ? v : 0)), C.mask, 2);
    if (lim) { dots(ctx, P, D.axisX, D.axis, C.out, 4); dots(ctx, P, D.diagX, D.diag, C.mask, 4); }
    label(ctx, 'along the grid', P.x + P.w - 8, P.py(a[xs.length - 1]) + 16, C.out, 'right', 11, 600);
    label(ctx, 'across the grid', P.x + P.w - 8, P.py(d[xs.length - 1]) - 8, C.mask, 'right', 11, 600);
    if (!lim) label(ctx, 'unstable: no real frequency for the shortest waves', P.x + 8, P.y + P.h - 10, C.cut, 'left', 11);
  });
  function readoutWave() {
    const Cn = W.Cn, ok = Cn < PDE.waveLimit - 1e-9, k = 2 * Math.PI / 10;
    $('wC').textContent = Cn.toFixed(2); $('wStab').textContent = ok ? 'Stable' : 'Unstable'; $('wStabBox').className = 'stat ' + (ok ? 'ok' : 'warn');
    const v0 = PDE.phaseRatio(k, 0, 1, Cn), v45 = PDE.phaseRatio(k / Math.SQRT2, k / Math.SQRT2, 1, Cn);
    $('wV0').textContent = isFinite(v0) ? v0.toFixed(4) : '–'; $('wV45').textContent = isFinite(v45) ? v45.toFixed(4) : '–';
    $('wMax').textContent = W.diverged ? 'diverged' : W.max.toFixed(3); $('wT').textContent = (W.st.steps * W.Cn / (W.N + 1)).toFixed(2);
  }
  function syncWave() {
    W.N = +$('wn').value; W.Cn = +$('wc').value; W.spd = +$('wsp').value;
    [['wn', v => v + ' × ' + v], ['wc', v => (+v).toFixed(2)], ['wsp', v => (+v).toFixed(1) + '×']].forEach(a => {
      const el = $(a[0]), mn = +el.min, mx = +el.max; el.style.setProperty('--pct', ((+el.value - mn) / (mx - mn) * 100) + '%'); $(a[0] + 'Out').textContent = a[1](+el.value);
    });
  }
  function onWave() { syncWave(); waveReset(); readoutWave(); fWave.draw(); fDisp.draw(); queueDots(); }
  ['wn', 'wc'].forEach(id => $(id).addEventListener('input', onWave));
  $('wsp').addEventListener('input', syncWave);
  $('wreset').addEventListener('click', () => { waveReset(); fWave.draw(); });

  /* ---------- "try it" buttons ---------- */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.try'); if (!b) return;
    try {
      const set = b.dataset.set && JSON.parse(b.dataset.set), seg = b.dataset.seg && JSON.parse(b.dataset.seg), ws = b.dataset.wset && JSON.parse(b.dataset.wset);
      if (seg) Object.keys(seg).forEach(n => { const el = document.querySelector('input[name="' + n + '"][value="' + seg[n] + '"]'); if (el) el.checked = true; });
      if (set) { Object.keys(set).forEach(id => { $(id).value = set[id]; }); onHeat(); }
      if (ws) { Object.keys(ws).forEach(id => { $(id).value = ws[id]; }); onWave(); }
      if (seg && !set) onHeat();
      $(b.dataset.go || 'fig1').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    } catch (err) { /* ignore */ }
  });

  /* ---------- play loop ---------- */
  const playBtn = $('play');
  function setPlaying(on) { H.playing = on; playBtn.textContent = on ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', String(on)); }
  playBtn.addEventListener('click', () => setPlaying(!H.playing));
  addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|BUTTON|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); setPlaying(!H.playing); } });
  let last = performance.now();
  function inView(el) { const r = el.getBoundingClientRect(); return r.bottom > -50 && r.top < innerHeight + 50; }
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (H.playing && !document.hidden) {
      if (inView($('fig1'))) { heatAdvance(dt * T_END / 4 * H.spd); heatRedraw(); }
      if (inView($('fig3'))) { waveAdvance(dt); readoutWave(); fWave.draw(); }
    }
    requestAnimationFrame(tick);
  }
  const mq = matchMedia('(prefers-color-scheme: dark)');
  (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(() => { readColors(); heatRedraw(); fConvH.draw(); fConvT.draw(); fWork.draw(); fWave.draw(); fDisp.draw(); });
  const yr = $('yr'); if (yr) yr.textContent = new Date().getFullYear();

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(false);
  syncHeatControls(); heatReset(); syncWave(); waveReset(); heatRedraw(); readoutWave(); fWave.draw();
  requestAnimationFrame(t => { last = t; requestAnimationFrame(tick); });
  setTimeout(runStudy, 200); setTimeout(measureDots, 400);
  window.__pde = { H, W, ST, D, onHeat, onWave, heatAdvance, waveAdvance, heatReset, waveReset, measureDots };
})();
