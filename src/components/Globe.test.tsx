// @vitest-environment jsdom

import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { useRadioStore } from "../store/radio";

vi.mock("@react-three/fiber", () => ({
  Canvas: ({ children: _children }: { children?: ReactNode }) => (
    <div data-testid="globe-canvas" />
  ),
  useFrame: vi.fn(),
  useThree: vi.fn(() => ({
    camera: {
      position: {
        copy: vi.fn(),
        lerp: vi.fn(),
        distanceTo: vi.fn(() => 0),
      },
      lookAt: vi.fn(),
    },
  })),
}));

vi.mock("@react-three/drei", () => ({
  OrbitControls: () => null,
  Stars: () => null,
}));

import { Globe, GlobeClient } from "./Globe";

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

describe("Globe", () => {
  it("mounts without throwing and renders the mocked R3F Canvas placeholder", () => {
    const { getByTestId, container } = render(<Globe />);

    expect(getByTestId("globe-canvas")).toBeTruthy();
    expect(container.firstElementChild?.className).toContain("touch-none");
  });

  it("mounts GlobeClient without throwing", () => {
    const { getByTestId } = render(<GlobeClient />);

    expect(getByTestId("globe-canvas")).toBeTruthy();
  });
});
