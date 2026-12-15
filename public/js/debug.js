// Test hooks, installed only with ?debug=1. See plan "Debug hook contract".
export function installDebug(api) {
  window.__shoot = {
    state: () => api.state(),
    join: name => api.join(name),
    dropConnection: () => api.dropConnection(),
    input: partial => api.setOverride(partial),
    key: code => api.key(code),
    feed: events => api.feed(events),
  };
}
