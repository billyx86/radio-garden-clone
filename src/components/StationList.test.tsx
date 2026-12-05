// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { StationList } from "./StationList";
import { useRadioStore } from "../store/radio";
import type { Station } from "../data/stations";

const sampleStations: Station[] = [
  {
    id: "kexp",
    name: "KEXP 90.3",
    city: "Seattle",
    country: "USA",
    lat: 47.6062,
    lng: -122.3321,
    streamUrl: "https://example.com/kexp.mp3",
    tags: ["indie"],
  },
  {
    id: "fip",
    name: "FIP",
    city: "Paris",
    country: "France",
    lat: 48.8566,
    lng: 2.3522,
    streamUrl: "https://example.com/fip.mp3",
    tags: ["eclectic"],
  },
  {
    id: "nts",
    name: "NTS Radio",
    city: "London",
    country: "UK",
    lat: 51.53,
    lng: -0.08,
    streamUrl: "https://example.com/nts.mp3",
    tags: ["electronic"],
  },
];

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

describe("StationList", () => {
  it("renders the default empty state when items is empty", () => {
    const { getByText, queryAllByTestId } = render(<StationList items={[]} />);

    expect(queryAllByTestId("station-row")).toHaveLength(0);
    expect(getByText("No stations found")).toBeTruthy();
  });

  it("renders a custom emptyLabel when provided", () => {
    const { getByText } = render(
      <StationList items={[]} emptyLabel="No favorite stations yet" />
    );

    expect(getByText("No favorite stations yet")).toBeTruthy();
  });

  it("renders a row for each station with metadata and inactive state by default", () => {
    const { getAllByTestId } = render(<StationList items={sampleStations} />);

    const rows = getAllByTestId("station-row");
    expect(rows).toHaveLength(sampleStations.length);

    expect(rows[0].getAttribute("data-station-id")).toBe("kexp");
    expect(rows[0].getAttribute("data-active")).toBe("false");
    expect(rows[0].textContent).toContain("KEXP 90.3");
    expect(rows[0].textContent).toContain("Seattle, USA");

    expect(rows[1].getAttribute("data-station-id")).toBe("fip");
    expect(rows[1].getAttribute("data-active")).toBe("false");
    expect(rows[1].textContent).toContain("FIP");
    expect(rows[1].textContent).toContain("Paris, France");
  });

  it("selects a station when its row is clicked and marks it active", () => {
    const { getAllByTestId } = render(<StationList items={sampleStations} />);

    const rows = getAllByTestId("station-row");
    fireEvent.click(rows[1]);

    const state = useRadioStore.getState();
    expect(state.current).toEqual(sampleStations[1]);
    expect(state.status).toBe("loading");
    expect(state.flyToId).toBe("fip");

    expect(rows[0].getAttribute("data-active")).toBe("false");
    expect(rows[1].getAttribute("data-active")).toBe("true");
    expect(rows[2].getAttribute("data-active")).toBe("false");
  });

  it("toggles favorites via the heart button without changing the current station", () => {
    const { getAllByRole } = render(<StationList items={sampleStations} />);

    const favButtons = getAllByRole("button", { name: "Favorite" });
    expect(favButtons).toHaveLength(sampleStations.length);

    fireEvent.click(favButtons[0]);
    expect(useRadioStore.getState().favorites).toEqual(["kexp"]);
    expect(useRadioStore.getState().current).toBeNull();
    expect(favButtons[0].getAttribute("aria-label")).toBe("Unfavorite");

    fireEvent.click(favButtons[0]);
    expect(useRadioStore.getState().favorites).toEqual([]);
    expect(favButtons[0].getAttribute("aria-label")).toBe("Favorite");
  });

  it("applies roving tabIndex when activeIndex is specified", () => {
    const { getAllByTestId } = render(
      <StationList items={sampleStations} activeIndex={1} />
    );

    const rows = getAllByTestId("station-row");
    expect(rows[0].tabIndex).toBe(-1);
    expect(rows[1].tabIndex).toBe(0);
    expect(rows[2].tabIndex).toBe(-1);
  });
});
