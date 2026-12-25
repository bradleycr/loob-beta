import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

type Handler = (event: any) => void;

function loadWorker() {
  const source = fs.readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
  const listeners: Record<string, Handler> = {};
  const cache = {
    addAll: jest.fn().mockResolvedValue(undefined),
    put: jest.fn().mockResolvedValue(undefined),
  };
  const caches = {
    open: jest.fn().mockResolvedValue(cache),
    keys: jest.fn().mockResolvedValue(["loob-cache-v1", "loob-cache-v2", "old-other"]),
    delete: jest.fn().mockResolvedValue(true),
    match: jest.fn().mockResolvedValue(undefined),
  };
  const scope = {
    addEventListener: jest.fn((name: string, handler: Handler) => {
      listeners[name] = handler;
    }),
    skipWaiting: jest.fn().mockResolvedValue(undefined),
    clients: { claim: jest.fn().mockResolvedValue(undefined) },
    location: { origin: "https://loob.vercel.app" },
  };
  const fetch = jest.fn();

  vm.runInNewContext(source, {
    self: scope,
    caches,
    fetch,
    URL,
    console,
  });

  return { listeners, cache, caches, scope, fetch };
}

function request(url: string, overrides: Record<string, unknown> = {}) {
  return {
    url,
    method: "GET",
    mode: "cors",
    headers: { get: jest.fn().mockReturnValue(null) },
    ...overrides,
  };
}

describe("public/sw.js", () => {
  it("precaches only static files, never the app HTML shell", async () => {
    const { listeners, cache, scope } = loadWorker();
    let ready: Promise<unknown> | undefined;
    listeners.install({ waitUntil: (promise: Promise<unknown>) => { ready = promise; } });

    await ready;

    const urls = cache.addAll.mock.calls[0][0] as string[];
    expect(urls).toEqual(expect.arrayContaining(["/manifest.json", "/icons/icon-192x192.png"]));
    expect(urls).not.toContain("/");
    expect(urls).not.toContain("/index.html");
    expect(scope.skipWaiting).toHaveBeenCalled();
  });

  it("purges the old cache-first shell cache and takes control", async () => {
    const { listeners, caches, scope } = loadWorker();
    let ready: Promise<unknown> | undefined;
    listeners.activate({ waitUntil: (promise: Promise<unknown>) => { ready = promise; } });

    await ready;

    expect(caches.delete).toHaveBeenCalledWith("loob-cache-v1");
    expect(caches.delete).toHaveBeenCalledWith("old-other");
    expect(caches.delete).not.toHaveBeenCalledWith("loob-cache-v2");
    expect(scope.clients.claim).toHaveBeenCalled();
  });

  it("leaves navigations, API calls, RSC payloads and map tiles to the network", () => {
    const { listeners } = loadWorker();

    const cases = [
      request("https://loob.vercel.app/", { mode: "navigate" }),
      request("https://loob.vercel.app/api/loobrary/health"),
      request("https://loob.vercel.app/explore", {
        headers: { get: (name: string) => (name === "RSC" ? "1" : null) },
      }),
      request("https://tiles.openfreemap.org/styles/dark"),
      request("https://loob.vercel.app/loobrary/entry/123"),
    ];

    for (const req of cases) {
      const respondWith = jest.fn();
      listeners.fetch({ request: req, respondWith });
      expect(respondWith).not.toHaveBeenCalled();
    }
  });

  it("serves immutable Next assets cache-first and fills the cache on a miss", async () => {
    const { listeners, cache, caches, fetch } = loadWorker();
    const asset = request("https://loob.vercel.app/_next/static/chunks/app-map.js");
    const response = {
      status: 200,
      type: "basic",
      clone: jest.fn().mockReturnValue({ status: 200, type: "basic" }),
    };
    fetch.mockResolvedValue(response);

    let handled: Promise<Response> | undefined;
    listeners.fetch({ request: asset, respondWith: (promise: Promise<Response>) => { handled = promise; } });

    await expect(handled).resolves.toBe(response);
    expect(fetch).toHaveBeenCalledWith(asset);
    await Promise.resolve();
    expect(cache.put).toHaveBeenCalledWith(asset, expect.objectContaining({ status: 200 }));

    caches.match.mockResolvedValueOnce({ status: 200, type: "basic" });
    let cachedResult: Promise<Response> | undefined;
    listeners.fetch({ request: asset, respondWith: (promise: Promise<Response>) => { cachedResult = promise; } });
    await expect(cachedResult).resolves.toEqual({ status: 200, type: "basic" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
