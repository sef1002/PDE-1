# PDE Lab

Heat and wave equation solvers on a grid, tested against exact solutions. Live page: https://sef1002.github.io/pde/

Part of a set of textbook-style interactive projects: [Fourier series](https://sef1002.github.io/fs/), [digital filter designer](https://sef1002.github.io/dft/), [qubit lab](https://sef1002.github.io/qubit/), [Maxwell portfolio](https://sef1002.github.io/em/).

## What it shows

- **Heat equation, 2D:** FTCS, BTCS and Crank–Nicolson on the unit square, edges held at zero. Live temperature and error maps against the exact solution.
- **Stability:** FTCS blows up above dt = h²/(4α); BTCS and Crank–Nicolson do not, but only BTCS damps the finest ripple.
- **Convergence:** measured orders (space 2.0; time 1.0 for FTCS and BTCS, 2.0 for Crank–Nicolson), with the time error isolated by comparing to the exact solution of the space-discretised problem.
- **Cost:** error against Laplacian evaluations. For a maximum error of 1e-5 on a 32×32 grid, Crank–Nicolson needs about 320, FTCS about 18,000 and BTCS about 55,000.
- **Wave equation, 2D leapfrog:** stable for C = cΔt/h ≤ 1/√2; numerical dispersion and its direction dependence, with the measured speeds checked against the dispersion relation.

## Files

- `index.html`, `style.css`, `script.js`: the page and figures
- `pde.js`: the numerics (no dependencies, also runs in Node)
- `test/pde.test.js`: checks. Run with `node test/pde.test.js`.

## Limits

Square domain, zero edge values, constant coefficients, uniform grid, smooth data. Work is counted in Laplacian evaluations, not seconds, and the implicit steps use a plain conjugate-gradient solver; a better solver would change the cost comparison.
