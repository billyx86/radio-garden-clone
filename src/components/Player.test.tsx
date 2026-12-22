// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Player } from "./Player";
import { ERROR_MESSAGE } from "../lib/streamRetry";
import { useRadioStore } from "../store/radio";
import type { Station } from "../data/stations";

const testStation: Station = {
  id: "fip",
  name: "FIP",
  city: "Paris",
  country: "France",
  lat: 48.8566,
  lng: 2.3522,
  streamUrl: "https://example.com/fip.mp3",
  tags: ["eclectic"],
};

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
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
});

describe("Player", () => {
  it("renders the empty state when no station is selected", () => {
    const { getByTestId, queryByTestId, getByText } = render(<Player />);

    expect(getByTestId("player-empty")).toBeTruthy();
    expect(queryByTestId("player")).toBeNull();
    expect(getByText("Explore the globe")).toBeTruthy();
  });

  it("renders station details and reflects data-status and data-muted attributes", () => {
    useRadioStore.setState({
      current: testStation,
      status: "playing",
      volume: 0.7,
      muted: false,
    });

    const { getByTestId, queryByTestId } = render(<Player />);

    expect(queryByTestId("player-empty")).toBeNull();
    const player = getByTestId("player");
    expect(player.getAttribute("data-status")).toBe("playing");
    expect(player.getAttribute("data-muted")).toBe("false");
    expect(getByTestId("player-station-name").textContent).toBe("FIP");
    expect(player.textContent).toContain("Paris, France");
  });

  it("toggles play and pause via the play button and disables it while loading", () => {
    const pauseSpy = vi.fn();
    useRadioStore.setState({
      current: testStation,
      status: "paused",
      audioEl: { pause: pauseSpy, volume: 0.85 } as unknown as HTMLAudioElement,
    });

    const { getByTestId } = render(<Player />);
    const playBtn = getByTestId("player-play") as HTMLButtonElement;

    // From paused → clicking calls togglePlay() → loading
    expect(playBtn.getAttribute("aria-label")).toBe("Play");
    expect(playBtn.disabled).toBe(false);
    fireEvent.click(playBtn);
    expect(useRadioStore.getState().status).toBe("loading");
    expect(playBtn.disabled).toBe(true);

    // When playing → clicking calls togglePlay() → paused
    act(() => {
      useRadioStore.setState({ status: "playing" });
    });
    expect(playBtn.getAttribute("aria-label")).toBe("Pause");
    expect(playBtn.disabled).toBe(false);
    fireEvent.click(playBtn);
    expect(pauseSpy).toHaveBeenCalledTimes(1);
    expect(useRadioStore.getState().status).toBe("paused");
  });

  it("updates volume via the volume slider and auto-mutes at 0", () => {
    const fakeAudio = { volume: 0.85 } as HTMLAudioElement;
    useRadioStore.setState({
      current: testStation,
      status: "playing",
      volume: 0.85,
      muted: false,
      audioEl: fakeAudio,
    });

    const { getByTestId } = render(<Player />);
    const player = getByTestId("player");
    const slider = getByTestId("player-volume") as HTMLInputElement;

    fireEvent.change(slider, { target: { value: "0.4" } });
    expect(useRadioStore.getState().volume).toBeCloseTo(0.4);
    expect(useRadioStore.getState().muted).toBe(false);
    expect(fakeAudio.volume).toBeCloseTo(0.4);
    expect(player.getAttribute("data-muted")).toBe("false");

    fireEvent.change(slider, { target: { value: "0" } });
    expect(useRadioStore.getState().volume).toBe(0);
    expect(useRadioStore.getState().muted).toBe(true);
    expect(fakeAudio.volume).toBe(0);
    expect(player.getAttribute("data-muted")).toBe("true");
  });

  it("toggles mute via the mute button and updates slider and data-muted", () => {
    const fakeAudio = { volume: 0.75 } as HTMLAudioElement;
    useRadioStore.setState({
      current: testStation,
      status: "playing",
      volume: 0.75,
      muted: false,
      audioEl: fakeAudio,
    });

    const { getByTestId } = render(<Player />);
    const player = getByTestId("player");
    const muteBtn = getByTestId("player-mute");
    const slider = getByTestId("player-volume") as HTMLInputElement;

    expect(muteBtn.getAttribute("aria-label")).toBe("Mute");
    fireEvent.click(muteBtn);

    expect(useRadioStore.getState().muted).toBe(true);
    expect(fakeAudio.volume).toBe(0);
    expect(player.getAttribute("data-muted")).toBe("true");
    expect(muteBtn.getAttribute("aria-label")).toBe("Unmute");
    expect(slider.value).toBe("0");

    fireEvent.click(muteBtn);
    expect(useRadioStore.getState().muted).toBe(false);
    expect(fakeAudio.volume).toBeCloseTo(0.75);
    expect(player.getAttribute("data-muted")).toBe("false");
    expect(muteBtn.getAttribute("aria-label")).toBe("Mute");
  });

  it("shows the error banner with custom or fallback error message when status is error", () => {
    useRadioStore.setState({
      current: testStation,
      status: "error",
      errorMessage: "HLS not supported in this browser.",
    });

    const { getByTestId, queryByTestId } = render(<Player />);
    expect(getByTestId("player-error").textContent).toContain(
      "HLS not supported in this browser."
    );

    act(() => {
      useRadioStore.setState({ errorMessage: null });
    });
    expect(getByTestId("player-error").textContent).toContain(
      "Stream failed to load. Try Retry, or pick another station."
    );

    act(() => {
      useRadioStore.setState({ status: "playing" });
    });
    expect(queryByTestId("player-error")).toBeNull();
  });

  it("retries the current stream and clears the error message when Retry is clicked", () => {
    const originalRetry = useRadioStore.getState().retryCurrent;
    const retrySpy = vi.fn(originalRetry);
    useRadioStore.setState({
      current: testStation,
      status: "error",
      errorMessage: ERROR_MESSAGE,
      retryCurrent: retrySpy,
    });

    try {
      const { getByTestId, queryByTestId } = render(<Player />);
      const banner = getByTestId("player-error");
      const retryBtn = getByTestId("player-retry") as HTMLButtonElement;

      expect(banner.contains(retryBtn)).toBe(true);
      expect(banner.textContent).toContain(
        "Stream failed to load. Try Retry, or pick another station."
      );
      expect(retryBtn.getAttribute("aria-label")).toBe("Retry stream");
      expect(retryBtn.disabled).toBe(false);

      fireEvent.click(retryBtn);

      expect(retrySpy).toHaveBeenCalledTimes(1);
      expect(useRadioStore.getState().status).toBe("loading");
      expect(useRadioStore.getState().errorMessage).toBeNull();
      expect(queryByTestId("player-error")).toBeNull();
    } finally {
      useRadioStore.setState({ retryCurrent: originalRetry });
    }
  });

  it("toggles favorite state reactively from the player favorite button", () => {
    useRadioStore.setState({
      current: testStation,
      status: "playing",
      favorites: [],
    });

    const { getByTestId } = render(<Player />);
    const favBtn = getByTestId("player-favorite");

    expect(favBtn.getAttribute("data-favorite")).toBe("false");
    expect(favBtn.getAttribute("aria-label")).toBe("Add favorite");

    fireEvent.click(favBtn);
    expect(useRadioStore.getState().favorites).toEqual(["fip"]);
    expect(favBtn.getAttribute("data-favorite")).toBe("true");
    expect(favBtn.getAttribute("aria-label")).toBe("Remove favorite");

    fireEvent.click(favBtn);
    expect(useRadioStore.getState().favorites).toEqual([]);
    expect(favBtn.getAttribute("data-favorite")).toBe("false");
  });
});
