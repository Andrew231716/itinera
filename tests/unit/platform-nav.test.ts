/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const nativeGeolocation = vi.hoisted(() => ({
  watchPosition: vi.fn(async () => "native-watch-1"),
  clearWatch: vi.fn(async () => undefined),
}));

vi.mock("@capacitor/geolocation", () => ({
  Geolocation: nativeGeolocation,
}));

import {
  detectNavPlatform,
  isNativeNavigationAvailable,
  watchNavigationPosition,
} from "@/lib/navigation/platform";

describe("navigation platform", () => {
  afterEach(() => {
    delete (window as Window & { Capacitor?: unknown }).Capacitor;
    vi.restoreAllMocks();
  });

  it("defaults to web without Capacitor", () => {
    delete (window as Window & { Capacitor?: unknown }).Capacitor;
    expect(detectNavPlatform()).toBe("web");
    expect(isNativeNavigationAvailable()).toBe(false);
  });

  it("detects Capacitor native shell", () => {
    (window as Window & { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => "android",
    };
    expect(detectNavPlatform()).toBe("capacitor");
    expect(isNativeNavigationAvailable()).toBe(true);
  });

  it("uses browser geolocation on web", async () => {
    delete (window as Window & { Capacitor?: unknown }).Capacitor;
    const watchPosition = vi.fn(() => 42);
    const clearWatch = vi.fn();
    Object.defineProperty(navigator, "geolocation", {
      value: { watchPosition, clearWatch },
      configurable: true,
    });

    const onFix = vi.fn();
    const onError = vi.fn();
    const watcher = await watchNavigationPosition(onFix, onError);
    expect(watchPosition).toHaveBeenCalled();
    watcher.clear();
    expect(clearWatch).toHaveBeenCalledWith(42);
  });

  it("uses explicit native GPS timing with Capacitor 8", async () => {
    (window as Window & { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => "android",
    };
    nativeGeolocation.watchPosition.mockClear();
    nativeGeolocation.clearWatch.mockClear();

    const watcher = await watchNavigationPosition(vi.fn(), vi.fn());

    // Capacitor 8 applies timeout to watchPosition too, and Android
    // defaults the update interval to that timeout: the navigation watch
    // must ask explicitly for about one update per second.
    expect(nativeGeolocation.watchPosition).toHaveBeenCalledWith(
      {
        enableHighAccuracy: true,
        timeout: 30000,
        interval: 1000,
        minimumUpdateInterval: 1000,
      },
      expect.any(Function),
    );
    watcher.clear();
    expect(nativeGeolocation.clearWatch).toHaveBeenCalledWith({
      id: "native-watch-1",
    });
  });
});
