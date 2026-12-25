import {
  GeolocationFlow,
  locationFailureMessage,
  siteHost,
  type GeoEnvironment,
  type GeoFailure,
} from "../geolocation";

function makePosition(lat = 52.4939, lng = 13.425): GeolocationPosition {
  return {
    coords: {
      latitude: lat,
      longitude: lng,
      accuracy: 12,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
      toJSON: () => ({}),
    },
    timestamp: Date.now(),
    toJSON: () => ({}),
  } as GeolocationPosition;
}

function makeError(code: number): GeolocationPositionError {
  return { code, message: "test", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };
}

function makeGeo() {
  return {
    getCurrentPosition: jest.fn(),
    watchPosition: jest.fn().mockReturnValue(1),
    clearWatch: jest.fn(),
  };
}

function makeCallbacks() {
  return {
    onPosition: jest.fn(),
    onFailure: jest.fn(),
    onLocatingChange: jest.fn(),
  };
}

function env(overrides: Partial<GeoEnvironment> = {}): GeoEnvironment {
  return {
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    maxTouchPoints: 5,
    standalone: false,
    secure: true,
    hasGeolocation: true,
    ...overrides,
  };
}

describe("GeolocationFlow", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("asks for one fix only, then starts following after it succeeds", () => {
    const geo = makeGeo();
    const callbacks = makeCallbacks();
    const flow = new GeolocationFlow(geo as unknown as Geolocation, callbacks);

    flow.locate();

    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(geo.watchPosition).not.toHaveBeenCalled();
    expect(callbacks.onLocatingChange).toHaveBeenCalledWith(true);
    const options = geo.getCurrentPosition.mock.calls[0][2];
    expect(options).toMatchObject({ enableHighAccuracy: false, maximumAge: 60000 });
    expect(options.timeout).toBeGreaterThanOrEqual(10000);

    const success = geo.getCurrentPosition.mock.calls[0][0];
    const fix = makePosition();
    success(fix);

    expect(callbacks.onPosition).toHaveBeenCalledWith(fix);
    expect(callbacks.onLocatingChange).toHaveBeenLastCalledWith(false);
    expect(geo.watchPosition).toHaveBeenCalledTimes(1);
    expect(flow.watching).toBe(true);
  });

  it("clears an active watch before a manual Locate retry", () => {
    const geo = makeGeo();
    geo.watchPosition.mockReturnValue(17);
    const callbacks = makeCallbacks();
    const flow = new GeolocationFlow(geo as unknown as Geolocation, callbacks);

    flow.locate();
    geo.getCurrentPosition.mock.calls[0][0](makePosition());
    expect(flow.watching).toBe(true);

    flow.locate();

    expect(geo.clearWatch).toHaveBeenCalledWith(17);
    expect(flow.watching).toBe(false);
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2);
    // No second watch until the new one-shot fix lands.
    expect(geo.watchPosition).toHaveBeenCalledTimes(1);
  });

  it("does not watch after a denied request and reports the exact failure", () => {
    const geo = makeGeo();
    const callbacks = makeCallbacks();
    const flow = new GeolocationFlow(geo as unknown as Geolocation, callbacks);

    flow.locate();
    geo.getCurrentPosition.mock.calls[0][1](makeError(1));

    expect(callbacks.onFailure).toHaveBeenCalledWith("denied");
    expect(callbacks.onLocatingChange).toHaveBeenLastCalledWith(false);
    expect(geo.watchPosition).not.toHaveBeenCalled();
  });

  it("falls back to a high-accuracy fix when the quick fix times out", () => {
    const geo = makeGeo();
    const callbacks = makeCallbacks();
    const flow = new GeolocationFlow(geo as unknown as Geolocation, callbacks);

    flow.locate();
    geo.getCurrentPosition.mock.calls[0][1](makeError(3));

    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2);
    const fallbackOptions = geo.getCurrentPosition.mock.calls[1][2];
    expect(fallbackOptions).toMatchObject({ enableHighAccuracy: true, maximumAge: 0 });
    expect(callbacks.onFailure).not.toHaveBeenCalled();
    expect(callbacks.onLocatingChange).toHaveBeenLastCalledWith(true);

    const fix = makePosition();
    geo.getCurrentPosition.mock.calls[1][0](fix);
    expect(callbacks.onPosition).toHaveBeenCalledWith(fix);
    expect(geo.watchPosition).toHaveBeenCalledTimes(1);
  });

  it("frees the UI when a prompt hangs, but still accepts a late fix", () => {
    jest.useFakeTimers();
    const geo = makeGeo();
    const callbacks = makeCallbacks();
    const flow = new GeolocationFlow(geo as unknown as Geolocation, callbacks);

    flow.locate();
    // Safety timer is longer than the browser timeout, so the first attempt
    // hands off to the high-accuracy fallback rather than failing outright.
    jest.advanceTimersByTime(15000);
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(callbacks.onFailure).not.toHaveBeenCalled();

    jest.advanceTimersByTime(18000);
    expect(callbacks.onFailure).toHaveBeenCalledWith("timeout");
    expect(callbacks.onLocatingChange).toHaveBeenLastCalledWith(false);

    const fix = makePosition();
    geo.getCurrentPosition.mock.calls[0][0](fix);

    expect(callbacks.onPosition).toHaveBeenCalledWith(fix);
    expect(geo.watchPosition).toHaveBeenCalledTimes(1);
  });

  it("drops a revoked watch so the next Locate can ask again", () => {
    const geo = makeGeo();
    geo.watchPosition.mockReturnValue(23);
    const callbacks = makeCallbacks();
    const flow = new GeolocationFlow(geo as unknown as Geolocation, callbacks);

    flow.locate();
    geo.getCurrentPosition.mock.calls[0][0](makePosition());

    const watchError = geo.watchPosition.mock.calls[0][1];
    watchError(makeError(1));

    expect(geo.clearWatch).toHaveBeenCalledWith(23);
    expect(flow.watching).toBe(false);
    expect(callbacks.onFailure).toHaveBeenCalledWith("denied");
  });

  it("disposes timers, watch and late callbacks on unmount", () => {
    jest.useFakeTimers();
    const geo = makeGeo();
    geo.watchPosition.mockReturnValue(31);
    const callbacks = makeCallbacks();
    const flow = new GeolocationFlow(geo as unknown as Geolocation, callbacks);

    flow.locate();
    const success = geo.getCurrentPosition.mock.calls[0][0];
    success(makePosition());
    const watchSuccess = geo.watchPosition.mock.calls[0][0];
    flow.dispose();
    jest.advanceTimersByTime(20000);
    watchSuccess(makePosition());

    expect(geo.clearWatch).toHaveBeenCalledWith(31);
    expect(callbacks.onPosition).toHaveBeenCalledTimes(1);
    expect(callbacks.onFailure).not.toHaveBeenCalled();
  });
});

describe("locationFailureMessage", () => {
  it("explains the iPhone home-screen permission setting", () => {
    const message = locationFailureMessage("denied", env({ standalone: true }));
    expect(message).toMatch(/Safari Websites/);
    expect(message).toMatch(/Reopen Loob/i);
  });

  it("tells in-app browser visitors to leave the app", () => {
    const message = locationFailureMessage("timeout", env({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Instagram 400.0",
    }));
    expect(message).toMatch(/Safari or Chrome/);
  });

  it("never pretends an https page can use location", () => {
    expect(locationFailureMessage("denied", env({ secure: false }))).toMatch(/https:\/\/loob\.vercel\.app/);
  });

  it.each<GeoFailure>(["denied", "unavailable", "timeout"])(
    "returns actionable copy for %s",
    (issue) => {
      const message = locationFailureMessage(issue, env({ userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/130 Mobile Safari/537.36" }));
      expect(message.length).toBeGreaterThan(25);
      expect(message).not.toMatch(/undefined/);
    }
  );

  it("names the site the person is actually on, not always production", () => {
    const desktop = "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0";
    expect(locationFailureMessage("denied", env({ userAgent: desktop, host: "localhost:3155" }))).toBe(
      "Allow location for localhost:3155 in your browser settings, then try again."
    );
    expect(locationFailureMessage("denied", env({ userAgent: desktop }))).toBe(
      "Allow location for loob.vercel.app in your browser settings, then try again."
    );
    expect(siteHost({ host: "  " })).toBe("loob.vercel.app");
    expect(siteHost({ host: "loob.example.com" })).toBe("loob.example.com");
    expect(siteHost({})).toBe("loob.vercel.app");
  });
});
