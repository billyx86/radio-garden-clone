// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { AudioEngine } from "./AudioEngine";
import { useRadioStore, type PlayStatus } from "../store/radio";
import type { Station } from "../data/stations";

const fipStation: Station = {
  id: "fip",
  name: "FIP",
  city: "Paris",
  country: "France",
  lat: 48.8566,
  lng: 2.3522,
  streamUrl: "https://example.com/fip.mp3",
};

const kexpStation: Station = {
  id: "kexp",
  name: "KEXP 90.3",
  city: "Seattle",
  country: "USA",
  lat: 47.6062,
  lng: -122.3321,
  streamUrl: "https://example.com/kexp.mp3",
};

class FakeMediaMetadata {
  title: string;
  artist: string;
  album: string;
  artwork: MediaImage[];

  constructor(init: MediaMetadataInit = {}) {
    this.title = init.title ?? "";
    this.artist = init.artist ?? "";
    this.album = init.album ?? "";
    this.artwork = init.artwork ?? [];
  }
}

type FakeMediaSession = {
  metadata: FakeMediaMetadata | null;
  playbackState: MediaSessionPlaybackState;
  handlers: Map<MediaSessionAction, MediaSessionActionHandler | null>;
  setActionHandler: ReturnType<typeof vi.fn>;
};

function createFakeMediaSession(): FakeMediaSession {
  const handlers = new Map<MediaSessionAction, MediaSessionActionHandler | null>();
  return {
    metadata: null,
    playbackState: "none",
    handlers,
    setActionHandler: vi.fn(
      (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
        handlers.set(action, handler);
      }
    ),
  };
}

let fakeMediaSession: FakeMediaSession;
const originalMediaSessionDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  "mediaSession"
);
const originalMediaMetadata = (globalThis as Record<string, unknown>)
  .MediaMetadata;
const originalPlay = HTMLMediaElement.prototype.play;
const originalLoad = HTMLMediaElement.prototype.load;
const originalPause = HTMLMediaElement.prototype.pause;

function installMediaSessionMock(ms: FakeMediaSession) {
  Object.defineProperty(navigator, "mediaSession", {
    value: ms,
    configurable: true,
    writable: true,
  });
  (globalThis as Record<string, unknown>).MediaMetadata = FakeMediaMetadata;
}

function uninstallMediaSessionMock() {
  if (originalMediaSessionDescriptor) {
    Object.defineProperty(
      navigator,
      "mediaSession",
      originalMediaSessionDescriptor
    );
  } else {
    delete (navigator as unknown as Record<string, unknown>).mediaSession;
  }
  if (originalMediaMetadata === undefined) {
    delete (globalThis as Record<string, unknown>).MediaMetadata;
  } else {
    (globalThis as Record<string, unknown>).MediaMetadata =
      originalMediaMetadata;
  }
}

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  fakeMediaSession = createFakeMediaSession();
  installMediaSessionMock(fakeMediaSession);
  document.title = "Radio Garden";

  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.load = vi.fn();
  HTMLMediaElement.prototype.pause = vi.fn();

  useRadioStore.setState({
    current: null,
    status: "idle",
    volume: 0.85,
    muted: false,
    errorMessage: null,
    favorites: [],
    searchOpen: false,
    searchQuery: "",
    flyToId: null,
    userInteracting: false,
    audioEl: null,
  });
});

afterEach(() => {
  cleanup();
  uninstallMediaSessionMock();
  HTMLMediaElement.prototype.play = originalPlay;
  HTMLMediaElement.prototype.load = originalLoad;
  HTMLMediaElement.prototype.pause = originalPause;
  document.title = "Radio Garden";
});

describe("AudioEngine Media Session integration (issue #21)", () => {
  it("maps every store status to the expected MediaSession playbackState", () => {
    render(<AudioEngine />);

    const expectedMapping: Array<[PlayStatus, MediaSessionPlaybackState]> = [
      ["idle", "none"],
      ["loading", "none"],
      ["playing", "playing"],
      ["paused", "paused"],
      ["error", "none"],
    ];

    for (const [status, expectedPlaybackState] of expectedMapping) {
      act(() => {
        useRadioStore.setState({ status });
      });
      expect(fakeMediaSession.playbackState).toBe(expectedPlaybackState);
    }
  });

  it("updates MediaMetadata when the selected station changes and clears it when null", () => {
    render(<AudioEngine />);
    expect(fakeMediaSession.metadata).toBeNull();

    act(() => {
      useRadioStore.setState({ current: fipStation, status: "idle" });
    });
    expect(fakeMediaSession.metadata).toBeInstanceOf(FakeMediaMetadata);
    expect(fakeMediaSession.metadata?.title).toBe("FIP");
    expect(fakeMediaSession.metadata?.artist).toBe("Paris, France");
    expect(fakeMediaSession.metadata?.album).toBe("Radio Garden");
    expect(fakeMediaSession.metadata?.artwork).toHaveLength(1);
    expect(fakeMediaSession.metadata?.artwork[0]?.src).toMatch(
      /^data:image\/svg\+xml,.+/
    );
    expect(fakeMediaSession.metadata?.artwork[0]?.sizes).toBe("512x512");
    expect(fakeMediaSession.metadata?.artwork[0]?.type).toBe("image/svg+xml");

    act(() => {
      useRadioStore.setState({ current: kexpStation, status: "idle" });
    });
    expect(fakeMediaSession.metadata?.title).toBe("KEXP 90.3");
    expect(fakeMediaSession.metadata?.artist).toBe("Seattle, USA");
    expect(fakeMediaSession.metadata?.album).toBe("Radio Garden");

    act(() => {
      useRadioStore.setState({ current: null, status: "idle" });
    });
    expect(fakeMediaSession.metadata).toBeNull();
  });

  it("uses station artwork when provided and falls back to the static SVG when absent (issue #32)", () => {
    const stationWithFullArtwork: Station = {
      ...fipStation,
      id: "fip-art",
      artwork: {
        src: "https://example.com/art/fip.png",
        width: 256,
        height: 256,
        type: "image/png",
      },
    };
    const stationWithMinimalArtwork: Station = {
      ...kexpStation,
      id: "kexp-art",
      artwork: {
        src: "https://example.com/art/kexp.webp",
      },
    };
    const stationWithBlankArtwork: Station = {
      ...fipStation,
      id: "fip-blank-art",
      artwork: {
        src: "   ",
      },
    };

    render(<AudioEngine />);

    // With full per-station artwork (src, width/height -> sizes, type)
    act(() => {
      useRadioStore.setState({ current: stationWithFullArtwork, status: "idle" });
    });
    expect(fakeMediaSession.metadata?.artwork).toEqual([
      {
        src: "https://example.com/art/fip.png",
        sizes: "256x256",
        type: "image/png",
      },
    ]);

    // With minimal per-station artwork (src only; omits sizes/type)
    act(() => {
      useRadioStore.setState({ current: stationWithMinimalArtwork, status: "idle" });
    });
    expect(fakeMediaSession.metadata?.artwork).toEqual([
      {
        src: "https://example.com/art/kexp.webp",
      },
    ]);

    // Without artwork -> reverts to the default inline SVG fallback
    act(() => {
      useRadioStore.setState({ current: fipStation, status: "idle" });
    });
    expect(fakeMediaSession.metadata?.artwork).toHaveLength(1);
    expect(fakeMediaSession.metadata?.artwork[0]?.src).toMatch(
      /^data:image\/svg\+xml,.+/
    );
    expect(fakeMediaSession.metadata?.artwork[0]?.sizes).toBe("512x512");
    expect(fakeMediaSession.metadata?.artwork[0]?.type).toBe("image/svg+xml");

    // Blank artwork src -> also falls back to the default inline SVG
    act(() => {
      useRadioStore.setState({ current: stationWithBlankArtwork, status: "idle" });
    });
    expect(fakeMediaSession.metadata?.artwork).toHaveLength(1);
    expect(fakeMediaSession.metadata?.artwork[0]?.src).toMatch(
      /^data:image\/svg\+xml,.+/
    );
  });

  it("falls back to the default inline SVG when artwork src is malformed or uses an unsupported scheme (issue #38)", () => {
    const malformedSrcs = [
      "not a url",
      "ftp://example.com/x.png",
      "javascript:alert(1)",
      "/relative/artwork.png",
      "data:text/html,<h1>not-an-image</h1>",
      "data:image/png",
    ];

    render(<AudioEngine />);

    for (const [i, badSrc] of malformedSrcs.entries()) {
      const station: Station = {
        ...fipStation,
        id: `fip-malformed-${i}`,
        artwork: {
          src: badSrc,
          width: 256,
          height: 256,
          type: "image/png",
        },
      };
      act(() => {
        useRadioStore.setState({ current: station, status: "idle" });
      });
      expect(fakeMediaSession.metadata?.artwork).toHaveLength(1);
      expect(fakeMediaSession.metadata?.artwork[0]?.src).toMatch(
        /^data:image\/svg\+xml,.+/
      );
      expect(fakeMediaSession.metadata?.artwork[0]?.sizes).toBe("512x512");
      expect(fakeMediaSession.metadata?.artwork[0]?.type).toBe("image/svg+xml");
    }

    // Valid http:// and data:image/... sources are still emitted as-is
    const httpStation: Station = {
      ...kexpStation,
      id: "kexp-http-art",
      artwork: {
        src: "http://example.com/art/kexp.png",
        width: 512,
        height: 512,
        type: "image/png",
      },
    };
    act(() => {
      useRadioStore.setState({ current: httpStation, status: "idle" });
    });
    expect(fakeMediaSession.metadata?.artwork).toEqual([
      {
        src: "http://example.com/art/kexp.png",
        sizes: "512x512",
        type: "image/png",
      },
    ]);

    const dataUriStation: Station = {
      ...fipStation,
      id: "fip-data-art",
      artwork: {
        src: "data:image/png;base64,iVBORw0KGgo=",
        type: "image/png",
      },
    };
    act(() => {
      useRadioStore.setState({ current: dataUriStation, status: "idle" });
    });
    expect(fakeMediaSession.metadata?.artwork).toEqual([
      {
        src: "data:image/png;base64,iVBORw0KGgo=",
        type: "image/png",
      },
    ]);
  });

  it("wires play/pause handlers to independent store play/pause actions and registers no-op seek/stop handlers", () => {
    const original = {
      play: useRadioStore.getState().play,
      pause: useRadioStore.getState().pause,
      togglePlay: useRadioStore.getState().togglePlay,
    };
    const playSpy = vi.fn(original.play);
    const pauseSpy = vi.fn(original.pause);
    const togglePlaySpy = vi.fn(original.togglePlay);
    useRadioStore.setState({
      current: fipStation,
      status: "paused",
      play: playSpy,
      pause: pauseSpy,
      togglePlay: togglePlaySpy,
    });

    try {
      const { unmount } = render(<AudioEngine />);

      const playHandler = fakeMediaSession.handlers.get("play");
      const pauseHandler = fakeMediaSession.handlers.get("pause");
      const seekBackward = fakeMediaSession.handlers.get("seekbackward");
      const seekForward = fakeMediaSession.handlers.get("seekforward");
      const stopHandler = fakeMediaSession.handlers.get("stop");

      expect(typeof playHandler).toBe("function");
      expect(typeof pauseHandler).toBe("function");
      expect(typeof seekBackward).toBe("function");
      expect(typeof seekForward).toBe("function");
      expect(typeof stopHandler).toBe("function");

      // Play when paused calls play() and not togglePlay()
      act(() => {
        playHandler?.({ action: "play" });
      });
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(pauseSpy).not.toHaveBeenCalled();
      expect(togglePlaySpy).not.toHaveBeenCalled();

      // Play when already playing is a no-op (must not pause or re-trigger play)
      act(() => {
        useRadioStore.setState({ status: "playing" });
      });
      act(() => {
        playHandler?.({ action: "play" });
      });
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(pauseSpy).not.toHaveBeenCalled();
      expect(togglePlaySpy).not.toHaveBeenCalled();
      expect(useRadioStore.getState().status).toBe("playing");

      // Pause calls pause() and not togglePlay()
      act(() => {
        pauseHandler?.({ action: "pause" });
      });
      expect(pauseSpy).toHaveBeenCalledTimes(1);
      expect(togglePlaySpy).not.toHaveBeenCalled();
      expect(useRadioStore.getState().status).toBe("paused");

      // Live radio: seek/stop handlers are no-ops and do not throw or call store actions
      expect(() => {
        seekBackward?.({ action: "seekbackward" });
        seekForward?.({ action: "seekforward" });
        stopHandler?.({ action: "stop" });
      }).not.toThrow();
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(pauseSpy).toHaveBeenCalledTimes(1);
      expect(togglePlaySpy).not.toHaveBeenCalled();

      unmount();
      expect(fakeMediaSession.handlers.get("play")).toBeNull();
      expect(fakeMediaSession.handlers.get("pause")).toBeNull();
      expect(fakeMediaSession.handlers.get("seekbackward")).toBeNull();
      expect(fakeMediaSession.handlers.get("seekforward")).toBeNull();
      expect(fakeMediaSession.handlers.get("stop")).toBeNull();
      expect(fakeMediaSession.metadata).toBeNull();
      expect(fakeMediaSession.playbackState).toBe("none");
    } finally {
      useRadioStore.setState(original);
    }
  });

  it("updates document.title while playing and resets on pause, station change, and unmount", () => {
    const { unmount } = render(<AudioEngine />);
    expect(document.title).toBe("Radio Garden");

    // Selected but idle -> default title
    act(() => {
      useRadioStore.setState({ current: fipStation, status: "idle" });
    });
    expect(document.title).toBe("Radio Garden");

    // Playing -> "<station> — Radio Garden"
    act(() => {
      useRadioStore.setState({ status: "playing" });
    });
    expect(document.title).toBe("FIP — Radio Garden");

    // Paused -> default title
    act(() => {
      useRadioStore.setState({ status: "paused" });
    });
    expect(document.title).toBe("Radio Garden");

    // Playing again, then switching station (selectStation sets status="loading")
    act(() => {
      useRadioStore.setState({ status: "playing" });
    });
    expect(document.title).toBe("FIP — Radio Garden");

    act(() => {
      useRadioStore.setState({ current: kexpStation, status: "idle" });
    });
    expect(document.title).toBe("Radio Garden");

    act(() => {
      useRadioStore.setState({ status: "playing" });
    });
    expect(document.title).toBe("KEXP 90.3 — Radio Garden");

    // Unmount while playing -> resets to default title
    unmount();
    expect(document.title).toBe("Radio Garden");
  });

  it("does not throw when navigator.mediaSession is unavailable", async () => {
    uninstallMediaSessionMock();
    expect("mediaSession" in navigator).toBe(false);

    const { unmount } = render(<AudioEngine />);
    await act(async () => {
      useRadioStore.getState().selectStation(fipStation);
    });
    expect(useRadioStore.getState().status).toBe("playing");
    expect(document.title).toBe("FIP — Radio Garden");

    unmount();
    expect(document.title).toBe("Radio Garden");
  });
});
