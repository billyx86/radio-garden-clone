import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ARTWORK_FIXTURE_QUERY_PARAM,
  ARTWORK_FIXTURE_STATION,
  stations,
} from "../src/data/stations";

/**
 * E2E coverage for per-station Media Session artwork and its inline-SVG
 * fallback (issue #35).
 *
 * Uses the same offline stream-stubbing pattern as e2e/player.spec.ts: local
 * preview requests pass through, known MP3 stream URLs (including the opt-in
 * fixture station) are fulfilled from e2e/fixtures/sine.mp3, and all other
 * external traffic is aborted. `navigator.mediaSession` is NOT stubbed — the
 * assertions read the real MediaMetadata emitted by AudioEngine in Chromium.
 */

const here = dirname(fileURLToPath(import.meta.url));
const MP3 = readFileSync(join(here, "fixtures", "sine.mp3"));

const isHls = (url: string) => /\.m3u8(\?|$)/i.test(url);
const STUBBED_MP3_URLS = new Set([
  ARTWORK_FIXTURE_STATION.streamUrl,
  ...stations.filter((s) => !isHls(s.streamUrl)).map((s) => s.streamUrl),
]);

const player = (page: Page) => page.locator('[data-testid="player"]');

async function bootApp(page: Page, path = "/") {
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("http://localhost")) return route.continue();
    if (STUBBED_MP3_URLS.has(url)) {
      return route.fulfill({ status: 200, contentType: "audio/mpeg", body: MP3 });
    }
    return route.abort();
  });
  await page.goto(path);
  await page.locator('[data-testid="player-empty"]').waitFor();
}

/** Open search, filter to a query yielding one row, and click the station. */
async function selectStation(page: Page, id: string, query: string) {
  await page.locator('[data-testid="search-trigger"]').click();
  await page.locator('[data-testid="search-input"]').fill(query);
  await expect(page.locator('[data-testid="station-row"]')).toHaveCount(1);
  await page
    .locator(`[data-testid="station-row"][data-station-id="${id}"]`)
    .click();
}

async function readMediaSessionMetadata(page: Page) {
  return page.evaluate(() => {
    const md = navigator.mediaSession?.metadata;
    if (!md) return null;
    return {
      title: md.title,
      artist: md.artist,
      album: md.album,
      artwork: Array.from(md.artwork ?? [], (img) => ({
        src: img.src,
        sizes: img.sizes,
        type: img.type,
      })),
    };
  });
}

test.describe("Media Session per-station artwork (e2e, issue #35)", () => {
  test("emits per-station artwork via navigator.mediaSession for the opt-in fixture station", async ({
    page,
  }) => {
    const expectedArt = ARTWORK_FIXTURE_STATION.artwork!;
    const expectedSizes = `${expectedArt.width}x${expectedArt.height}`;

    await bootApp(page, `/?${ARTWORK_FIXTURE_QUERY_PARAM}=1`);
    await selectStation(
      page,
      ARTWORK_FIXTURE_STATION.id,
      ARTWORK_FIXTURE_STATION.name,
    );

    await expect(player(page)).toHaveAttribute("data-status", "playing");
    await expect(page.locator('[data-testid="player-station-name"]')).toHaveText(
      ARTWORK_FIXTURE_STATION.name,
    );

    await expect
      .poll(() => readMediaSessionMetadata(page))
      .toEqual({
        title: ARTWORK_FIXTURE_STATION.name,
        artist: `${ARTWORK_FIXTURE_STATION.city}, ${ARTWORK_FIXTURE_STATION.country}`,
        album: "Radio Garden",
        artwork: [
          {
            src: expectedArt.src,
            sizes: expectedSizes,
            type: expectedArt.type,
          },
        ],
      });
  });

  test("emits the default inline SVG fallback for a station without artwork (and omits fixture by default)", async ({
    page,
  }) => {
    await bootApp(page, "/");

    // Without ?artwork-fixture=1 the opt-in fixture station is not in the catalog.
    await page.locator('[data-testid="search-trigger"]').click();
    await page
      .locator('[data-testid="search-input"]')
      .fill(ARTWORK_FIXTURE_STATION.name);
    await expect(page.locator('[data-testid="station-row"]')).toHaveCount(0);

    // Select a regular catalog station that defines no custom artwork.
    await page.locator('[data-testid="search-input"]').fill("KEXP");
    await expect(page.locator('[data-testid="station-row"]')).toHaveCount(1);
    await page
      .locator('[data-testid="station-row"][data-station-id="kexp"]')
      .click();

    await expect(player(page)).toHaveAttribute("data-status", "playing");

    const metadata = await readMediaSessionMetadata(page);
    expect(metadata).not.toBeNull();
    expect(metadata?.title).toBe("KEXP 90.3");
    expect(metadata?.artist).toBe("Seattle, USA");
    expect(metadata?.album).toBe("Radio Garden");
    expect(metadata?.artwork).toHaveLength(1);
    expect(metadata?.artwork[0]?.src).toMatch(/^data:image\/svg\+xml,.+/);
    expect(metadata?.artwork[0]?.src).not.toBe(
      ARTWORK_FIXTURE_STATION.artwork?.src,
    );
    expect(metadata?.artwork[0]?.sizes).toBe("512x512");
    expect(metadata?.artwork[0]?.type).toBe("image/svg+xml");
  });
});
