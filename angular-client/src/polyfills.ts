/**
 * Browser polyfills required by sockjs-client (and some older WebSocket libs)
 * when bundled for the browser. The Vue client needed the same shims
 * (see vue-client/src/utils/global-polyfill.js).
 */

// sockjs-client references the Node-style `global` object
if (typeof (window as any).global === 'undefined') {
  (window as any).global = window;
}

// Some libraries expect a minimal `process` object
if (typeof (window as any).process === 'undefined') {
  (window as any).process = {
    env: {},
    nextTick: (cb: (...args: any[]) => void, ...args: any[]) => setTimeout(() => cb(...args), 0),
    version: ''
  };
}
