/* Numerical core for the PDE lab. No DOM, so it can be tested in node:
     node test/pde.test.js
   Both problems live on the unit square with u = 0 on the boundary.
   N is the number of INTERIOR points per side, h = 1/(N+1). Fields are Float64Array(N*N), index i + N*j. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PDE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PI = Math.PI;

  /* five-point Laplacian without the 1/h^2: (L u)_ij = u_i-1,j + u_i+1,j + u_i,j-1 + u_i,j+1 - 4 u_ij */
  function applyL(u, out, N) {
    for (let j = 0; j < N; j++) {
      const r = N * j;
      for (let i = 0; i < N; i++) {
        const c = u[r + i];
        out[r + i] = (i > 0 ? u[r + i - 1] : 0) + (i < N - 1 ? u[r + i + 1] : 0) + (j > 0 ? u[r - N + i] : 0) + (j < N - 1 ? u[r + N + i] : 0) - 4 * c;
      }
    }
  }

  /* ---------------- heat equation  u_t = alpha (u_xx + u_yy) ---------------- */
  // initial data is a sum of sine modes: modes = [{m, n, a}]
  const mode = (N, m, n) => { const h = 1 / (N + 1), f = new Float64Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) f[i + N * j] = Math.sin(m * PI * (i + 1) * h) * Math.sin(n * PI * (j + 1) * h); return f; };
  function modesFor(kind, N) {
    const m = [{ m: 1, n: 1, a: 1 }, { m: 3, n: 2, a: 0.5 }];
    if (kind === 'rough') m.push({ m: N, n: N, a: 0.25 });        // highest mode the grid can hold
    return m;
  }
  const decayCont = (md, alpha, t) => Math.exp(-alpha * PI * PI * (md.m * md.m + md.n * md.n) * t);
  const decaySemi = (md, alpha, t, N) => { const h = 1 / (N + 1), s = Math.sin(md.m * PI * h / 2) ** 2 + Math.sin(md.n * PI * h / 2) ** 2; return Math.exp(-4 * alpha / (h * h) * s * t); };
  /* exact solution of the PDE ('cont') or of the space-discretised ODE system ('semi') at time t */
  function exactField(modes, N, alpha, t, kind) {
    const f = new Float64Array(N * N);
    modes.forEach(md => { const g = md.a * (kind === 'semi' ? decaySemi(md, alpha, t, N) : decayCont(md, alpha, t)), p = mode(N, md.m, md.n); for (let k = 0; k < f.length; k++) f[k] += g * p[k]; });
    return f;
  }
  function initialField(modes, N) { return exactField(modes, N, 1, 0, 'cont'); }
  const maxNorm = (a, b) => { let m = 0; for (let k = 0; k < a.length; k++) { const d = Math.abs(a[k] - (b ? b[k] : 0)); if (!(d <= m)) m = isNaN(d) ? Infinity : d; } return m; };

  /* conjugate gradient for (I - theta r L) x = b ; returns iterations used */
  function solveCG(x, b, N, theta, r, tol, work) {
    const n = N * N, Ap = work.Ap, rr = work.r, p = work.p, k0 = -theta * r;
    applyL(x, Ap, N);
    let rs = 0, bn = 0;
    for (let k = 0; k < n; k++) { Ap[k] = x[k] + k0 * Ap[k]; rr[k] = b[k] - Ap[k]; p[k] = rr[k]; rs += rr[k] * rr[k]; bn += b[k] * b[k]; }
    const stop = tol * tol * Math.max(bn, 1e-300);
    let it = 0;
    while (rs > stop && it < 500) {
      applyL(p, Ap, N);
      let pAp = 0; for (let k = 0; k < n; k++) { Ap[k] = p[k] + k0 * Ap[k]; pAp += p[k] * Ap[k]; }
      const a = rs / pAp; let rn = 0;
      for (let k = 0; k < n; k++) { x[k] += a * p[k]; rr[k] -= a * Ap[k]; rn += rr[k] * rr[k]; }
      const be = rn / rs; rs = rn;
      for (let k = 0; k < n; k++) p[k] = rr[k] + be * p[k];
      it++;
    }
    return it;
  }

  /* a time stepper that can be advanced one step at a time (for the animation) or run to a final time.
     work counts Laplacian applications, a machine-independent cost */
  function heatStepper(scheme, N, alpha, dt, u0) {
    const h = 1 / (N + 1), r = alpha * dt / (h * h), n = N * N;
    const S = { scheme, N, alpha, dt, r, u: Float64Array.from(u0), t: 0, steps: 0, work: 0 };
    const tmp = new Float64Array(n), rhs = new Float64Array(n), w = { Ap: new Float64Array(n), r: new Float64Array(n), p: new Float64Array(n) };
    S.step = function () {
      const u = S.u;
      if (scheme === 'ftcs') { applyL(u, tmp, N); for (let k = 0; k < n; k++) u[k] += r * tmp[k]; S.work += 1; }
      else if (scheme === 'btcs') { rhs.set(u); S.work += solveCG(u, rhs, N, 1, r, 1e-12, w) + 1; }
      else { applyL(u, tmp, N); for (let k = 0; k < n; k++) rhs[k] = u[k] + 0.5 * r * tmp[k]; S.work += 1 + solveCG(u, rhs, N, 0.5, r, 1e-12, w) + 1; }
      S.t += dt; S.steps++;
    };
    return S;
  }
  function heatRun(scheme, N, alpha, dt, T, u0) {
    const nsteps = Math.round(T / dt), S = heatStepper(scheme, N, alpha, T / nsteps, u0);
    for (let i = 0; i < nsteps; i++) S.step();
    return S;
  }
  /* growth factor of mode (m,n) in one step: the von Neumann amplification factor */
  function amplification(scheme, r, mu) {   // mu = -4(sin^2 + sin^2), in [-8, 0]
    if (scheme === 'ftcs') return 1 + r * mu;
    if (scheme === 'btcs') return 1 / (1 - r * mu);
    return (1 + 0.5 * r * mu) / (1 - 0.5 * r * mu);
  }
  const ftcsLimit = (alpha, h) => h * h / (4 * alpha);          // dt <= h^2 / (4 alpha) in 2D

  /* least-squares slope on a log-log plot */
  function slope(xs, ys) {
    const lx = xs.map(Math.log), ly = ys.map(Math.log), n = xs.length, mx = lx.reduce((a, b) => a + b) / n, my = ly.reduce((a, b) => a + b) / n;
    let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (lx[i] - mx) * (ly[i] - my); sxx += (lx[i] - mx) ** 2; }
    return sxy / sxx;
  }

  /* ---------------- wave equation  u_tt = c^2 (u_xx + u_yy), leapfrog ---------------- */
  function waveStepper(N, C, u0) {         // C = c dt / h, u_t = 0 at t = 0
    const n = N * N, S = { N, C, prev: new Float64Array(n), u: Float64Array.from(u0), next: new Float64Array(n), steps: 0 }, tmp = new Float64Array(n);
    applyL(S.u, tmp, N);
    for (let k = 0; k < n; k++) S.prev[k] = S.u[k] + 0.5 * C * C * tmp[k];   // u^1 stored in prev; swap below
    // arrange so that prev = u^0, u = u^1
    const u1 = Float64Array.from(S.prev); S.prev = Float64Array.from(u0); S.u = u1; S.steps = 1;
    S.step = function () {
      applyL(S.u, tmp, N);
      for (let k = 0; k < n; k++) S.next[k] = 2 * S.u[k] - S.prev[k] + C * C * tmp[k];
      const old = S.prev; S.prev = S.u; S.u = S.next; S.next = old; S.steps++;
    };
    return S;
  }
  const waveLimit = 1 / Math.sqrt(2);
  /* numerical dispersion relation: returns v_phase / c for wavenumber (kx, ky) on a grid of spacing h at Courant number C */
  function phaseRatio(kx, ky, h, C) {
    const s = Math.sqrt(Math.sin(kx * h / 2) ** 2 + Math.sin(ky * h / 2) ** 2), k = Math.hypot(kx, ky);
    const arg = C * s; if (arg >= 1) return NaN;
    return 2 * Math.asin(arg) / (C * k * h);
  }
  /* measure the numerical frequency of the standing mode (m, n) by running the scheme.
     The mode is an eigenvector of the discrete Laplacian, so its amplitude obeys a_{k+1} = 2cos(Omega) a_k - a_{k-1};
     we read Omega from a long run. Returns { ratio: measured v_phase / c, exact ratio from the formula } */
  function measureMode(N, C, m, n, nsteps) {
    const phi = mode(N, m, n), S = waveStepper(N, C, phi), h = 1 / (N + 1);
    let nn = 0; for (let k = 0; k < phi.length; k++) nn += phi[k] * phi[k];
    const proj = u => { let s = 0; for (let k = 0; k < u.length; k++) s += u[k] * phi[k]; return s / nn; };
    let a0 = proj(S.prev), a1 = proj(S.u), best = null;
    for (let i = 0; i < nsteps; i++) { S.step(); const a2 = proj(S.u); if (Math.abs(a1) > 0.3) best = (a2 + a0) / (2 * a1); a0 = a1; a1 = a2; }
    const Om = Math.acos(Math.max(-1, Math.min(1, best)));
    const k = PI * Math.hypot(m, n);
    return { ratio: Om / (C * k * h), exact: phaseRatio(m * PI, n * PI, h, C) };
  }

  return { applyL, mode, modesFor, exactField, initialField, maxNorm, heatStepper, heatRun, amplification, ftcsLimit, slope, waveStepper, waveLimit, phaseRatio, measureMode, decayCont, decaySemi };
});
