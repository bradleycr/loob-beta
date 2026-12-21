// Lightweight stand-in for @babylonjs/core in jsdom tests: the real package is
// ESM-only and depends on WebGL/canvas APIs that jsdom does not implement.
// Every export/property is a callable, constructible proxy that no-ops.
function makeMock() {
  const target = function () {};
  return new Proxy(target, {
    get(t, prop) {
      if (prop === '__esModule') return true;
      if (prop === 'then' || prop === Symbol.toPrimitive || prop === Symbol.iterator) return undefined;
      if (prop === 'prototype') return t.prototype;
      if (prop in t) return t[prop];
      return makeMock();
    },
    set(t, prop, value) {
      t[prop] = value;
      return true;
    },
    apply() {
      return makeMock();
    },
    construct() {
      return makeMock();
    },
  });
}

module.exports = makeMock();
