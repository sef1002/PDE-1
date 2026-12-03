// Run with:  node test/pde.test.js
const P = require('../pde.js');
let failed = 0;
function check(name, ok, info) { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  (' + info + ')' : '')); if (!ok) failed++; }
const alpha = 1, T = 0.05;

// 1. the sine modes are eigenvectors of the discrete Laplacian
{
  const N = 17, h = 1 / (N + 1), m = 3, n = 5, f = P.mode(N, m, n), out = new Float64Array(N * N);
  P.applyL(f, out, N);
  const mu = -4 * (Math.sin(m * Math.PI * h / 2) ** 2 + Math.sin(n * Math.PI * h / 2) ** 2);
  let e = 0; for (let k = 0; k < f.length; k++) e = Math.max(e, Math.abs(out[k] - mu * f[k]));
  check('sine modes are eigenvectors of the five-point Laplacian', e < 1e-12, e.toExponential(1));
}
// 2. order of accuracy in time, against the exact solution of the space-discretised system
{
  const N = 24, modes = P.modesFor('smooth', N), u0 = P.initialField(modes, N), ref = P.exactField(modes, N, alpha, T, 'semi'), lim = P.ftcsLimit(alpha, 1 / (N + 1));
  const want = { ftcs: 1, btcs: 1, cn: 2 };
  for (const sch of ['ftcs', 'btcs', 'cn']) {
    const dts = [], errs = [];
    for (const nst of [200, 400, 800, 1600, 3200]) { const dt = T / nst; if (sch === 'ftcs' && dt > lim) continue; dts.push(dt); errs.push(P.maxNorm(P.heatRun(sch, N, alpha, dt, T, u0).u, ref)); }
    const s = P.slope(dts, errs);
    check(sch.toUpperCase() + ': error falls as dt^' + want[sch], Math.abs(s - want[sch]) < 0.08, 'measured order ' + s.toFixed(2));
  }
}
// 3. order of accuracy in space (Crank-Nicolson with a small step, against the exact PDE solution)
{
  const hs = [], errs = [];
  for (const N of [7, 11, 15, 23, 31, 47]) { const modes = P.modesFor('smooth', N); hs.push(1 / (N + 1)); errs.push(P.maxNorm(P.heatRun('cn', N, alpha, T / 200, T, P.initialField(modes, N)).u, P.exactField(modes, N, alpha, T, 'cont'))); }
  const s = P.slope(hs, errs);
  check('space: error falls as h^2', Math.abs(s - 2) < 0.1, 'measured order ' + s.toFixed(2));
}
// 4. stability: the explicit scheme dies exactly at dt = h^2 / (4 alpha); the implicit ones do not
{
  const N = 24, h = 1 / (N + 1), lim = P.ftcsLimit(alpha, h), modes = P.modesFor('rough', N), u0 = P.initialField(modes, N), start = P.maxNorm(u0);
  const at = f => P.maxNorm(P.heatRun('ftcs', N, alpha, lim * f, T, u0).u);
  check('FTCS is stable just under dt = h^2/4alpha', at(0.99) < start, 'max|u| ' + at(0.99).toFixed(3));
  check('FTCS blows up just over it', at(1.1) > 1e3, 'max|u| ' + at(1.1).toExponential(1));
  // one-step growth of the grid\'s highest mode equals the von Neumann factor 1 + r mu
  const r = alpha * (lim * 1.2) / (h * h), mu = -4 * (2 * Math.sin(N * Math.PI * h / 2) ** 2), top = P.mode(N, N, N);
  const S = P.heatStepper('ftcs', N, alpha, lim * 1.2, top); const before = P.maxNorm(S.u); S.step();
  check('measured growth of the highest mode = amplification factor 1 + r mu', Math.abs(P.maxNorm(S.u) / before - Math.abs(P.amplification('ftcs', r, mu))) < 1e-9, '|g| = ' + Math.abs(1 + r * mu).toFixed(4));
  for (const sch of ['btcs', 'cn']) { const out = P.maxNorm(P.heatRun(sch, N, alpha, T / Math.round(T / (lim * 100)), T, u0).u); check(sch.toUpperCase() + ' stays bounded at 100x the explicit limit', out < start, 'max|u| ' + out.toFixed(3)); }
  const rBig = 1e4, mu8 = -8;
  check('stiff modes: BTCS damps (|g| ~ 0), Crank-Nicolson only flips them (|g| ~ 1)', Math.abs(P.amplification('btcs', rBig, mu8)) < 1e-4 && Math.abs(P.amplification('cn', rBig, mu8)) > 0.999, 'BTCS ' + P.amplification('btcs', rBig, mu8).toExponential(1) + ', CN ' + P.amplification('cn', rBig, mu8).toFixed(4));
}
// 5. the conjugate-gradient solve really solves the implicit system
{
  const N = 20, r = 7.3, rhs = P.initialField(P.modesFor('smooth', N), N), S = P.heatStepper('btcs', N, 1, r * (1 / 21) ** 2, rhs);
  const b = Float64Array.from(S.u); S.step();
  const Lx = new Float64Array(N * N); P.applyL(S.u, Lx, N);
  let e = 0; for (let k = 0; k < b.length; k++) e = Math.max(e, Math.abs(S.u[k] - r * Lx[k] - b[k]));
  check('BTCS step satisfies (I - r L) u_new = u_old', e < 1e-9, e.toExponential(1));
}
// 6. work against precision: what does it cost to reach a given accuracy?
{
  const N = 32, modes = P.modesFor('smooth', N), u0 = P.initialField(modes, N), ref = P.exactField(modes, N, alpha, T, 'semi'), lim = P.ftcsLimit(alpha, 1 / (N + 1));
  const run = (s, nst) => { const S = P.heatRun(s, N, alpha, T / nst, T, u0); return { err: P.maxNorm(S.u, ref), work: S.work }; };
  const cn = run('cn', 80);
  const need = s => { let nst = s === 'ftcs' ? Math.ceil(T / lim) : 10, r = run(s, nst); while (r.err > cn.err) { nst *= 2; r = run(s, nst); } return r; };
  const ft = need('ftcs'), bt = need('btcs');
  console.log('     to reach error ~' + cn.err.toExponential(1) + ': CN costs ' + cn.work + ' Laplacian evaluations, FTCS ' + ft.work + ', BTCS ' + bt.work);
  check('to reach CN accuracy, FTCS and BTCS cost at least 10x more work', ft.work > 10 * cn.work && bt.work > 10 * cn.work);
  check('at its stability limit FTCS cannot do better than ~1e-3 here', run('ftcs', Math.ceil(T / lim) + 2).err > 5e-4);
}
// 7. wave equation: the code implements the stated dispersion relation exactly
{
  let e = 0;
  for (const C of [0.3, 0.5, 0.7]) for (const [m, n] of [[4, 4], [8, 1], [8, 8], [12, 5]]) { const r = P.measureMode(63, C, m, n, 400); e = Math.max(e, Math.abs(r.ratio - r.exact)); }
  check('leapfrog reproduces sin(W/2) = C sqrt(sin^2 + sin^2) for standing modes', e < 1e-9, 'max difference ' + e.toExponential(1));
  check('numerical waves travel slower than c (grid dispersion)', P.phaseRatio(8 * Math.PI, Math.PI, 1 / 64, 0.5) < 1);
  const k = 20, h = 1 / 64;
  check('at C = 1/sqrt(2) the diagonal direction is exact', Math.abs(P.phaseRatio(k / Math.SQRT2, k / Math.SQRT2, h, P.waveLimit) - 1) < 1e-12);
}
// 8. wave stability: C <= 1/sqrt(2) in two dimensions
{
  const N = 64, pulse = new Float64Array(N * N); pulse[32 + N * 32] = 1;
  const run = C => { const S = P.waveStepper(N, C, pulse); for (let i = 0; i < 800; i++) S.step(); return P.maxNorm(S.u); };
  const okv = run(0.70), bad = run(0.73);
  check('leapfrog stays bounded below C = 0.7071', okv < 1.5, 'max|u| ' + okv.toFixed(3));
  check('leapfrog blows up above it', bad > 1e3, 'max|u| ' + bad.toExponential(1));
}
console.log(failed ? '\n' + failed + ' check(s) failed' : '\nall checks passed');
process.exit(failed ? 1 : 0);
