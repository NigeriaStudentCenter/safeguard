// Where the SafeGuard API runs. On the Worker's own address the API is the same site; anywhere else
// (e.g. safeguard.bsoedu.org on GitHub Pages) it calls the Worker.
window.SG_CONFIG = { api: /\.workers\.dev$/.test(location.hostname) || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "" : "https://safeguard-api.john-180.workers.dev" };
