// Errors in a player's browser are told to the server, which writes them into data/connections.log: nobody at a party opens the
// developer tools of a phone. Each error once, and no more than a few from one page.
const MAX_REPORTS = 8;
export function createReporter({ send, agent = '', version = '' }) {
  const seen = new Set();
  return {
    report(err, where) {
      if (err === undefined || err === null || seen.size >= MAX_REPORTS) return;
      const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      if (seen.has(message)) return;
      seen.add(message);
      send({ message: message.slice(0, 300), ...(where && { where: String(where).slice(0, 120) }), stack: String(err.stack ?? '').slice(0, 600), agent: agent.slice(0, 200), version });
    },
  };
}
export function installReporter(version) {
  const r = createReporter({ agent: navigator.userAgent, version, send: e => { fetch('/api/client-error', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(e), keepalive: true }).catch(() => {}); } });
  addEventListener('error', e => r.report(e.error ?? e.message, `${(e.filename ?? '').split('/').pop()}:${e.lineno}:${e.colno}`));
  addEventListener('unhandledrejection', e => r.report(e.reason, 'promise'));
  return r;
}
