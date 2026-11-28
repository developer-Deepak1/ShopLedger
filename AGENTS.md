# Repository Guidelines

## Project Structure

- `server.js` starts Express, serves the browser assets, mounts the routers under `/api`, and serves printable invoices.
- `routes/` contains the product, order, customer, and report routers. `lib/` contains checkout pricing, coupons, GST, inventory, Khata accounting, invoice rendering, and JSON persistence.
- `public/` contains the POS HTML, CSS, and plain browser JavaScript. See `docs/architecture.svg` for the order flow.
- `config.js` contains shop settings, GST rates, and coupon rules. `data/db.json` is the mutable store for orders, inventory, customers, settlements, and audit entries.

## Local Development

- `npm ci` installs the dependency versions in `package-lock.json`. Use `npm install` if your checkout lacks a lockfile.
- `npm start` runs `node server.js`. Open `http://localhost:3000` unless you set `PORT`.
- `npm test` currently exits with an error because the test script is a placeholder. The browser assets are served directly and require no build step.

## Coding Style

Use two spaces, single quotes, and semicolons in JavaScript. Follow the existing CommonJS style with `require()` and `module.exports` or `exports`. Use camelCase identifiers and short lowercase module names such as `pricing.js`. Keep HTTP handling in routers and reusable business rules in `lib/`. No lint or format command is configured.

## Testing and Data

The repository has no test directory, framework, test naming convention, or coverage threshold. Verify changes through the affected UI or API using a disposable copy of the store. For pricing changes, check a mixed-HSN cart, coupon thresholds and caps, and the stored order total against the printable invoice. For order changes, check stock and Khata balances after placement and cancellation. Keep local transaction data and customer details out of commits and screenshots.

## Commits and Pull Requests

Recent commits use short, lowercase descriptions such as `invoice page for accountant`. Keep commits focused. In pull requests, describe the behavior change and how you verified it, link the issue when available, and attach screenshots for visible POS or invoice changes.
