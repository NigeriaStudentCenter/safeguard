// Where the SafeGuard API runs. On the Worker's own address the API is the same site. Everywhere else
// (e.g. safeguard.bsoedu.org) it goes through the Azure relay, because some networks cannot reach workers.dev.
window.SG_CONFIG = { api: /\.workers\.dev$/.test(location.hostname) || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "" : "https://safeguard-relay-bsoedu.azurewebsites.net" };
