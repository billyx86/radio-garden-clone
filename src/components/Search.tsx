import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Heart, Search as SearchIcon, X } from "lucide-react";
import { getCatalogStations, applyFilters, searchFacets } from "../data/stations";
import { useRadioStore } from "../store/radio";
import { StationList } from "./StationList";

export function Search() {
  const open = useRadioStore((s) => s.searchOpen);
  const setSearchOpen = useRadioStore((s) => s.setSearchOpen);
  const query = useRadioStore((s) => s.searchQuery);
  const setSearchQuery = useRadioStore((s) => s.setSearchQuery);
  const favorites = useRadioStore((s) => s.favorites);
  const [tab, setTab] = useState<"all" | "favorites">("all");
  const [genre, setGenre] = useState<string | null>(null);
  const [region, setRegion] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  const catalog = useMemo(() => getCatalogStations(), []);

  const facets = useMemo(
    () => searchFacets(catalog, query, genre, region),
    [catalog, query, genre, region]
  );

  const results = useMemo(() => {
    const base = applyFilters(catalog, query, genre, region);
    if (tab === "favorites") {
      const favSet = new Set(favorites);
      return base.filter((s) => favSet.has(s.id));
    }
    return base;
  }, [catalog, query, tab, favorites, genre, region]);

  const clampedActiveIndex =
    results.length === 0 ? 0 : Math.min(activeIndex, results.length - 1);

  useEffect(() => {
    setActiveIndex((prev) =>
      results.length === 0 ? 0 : Math.min(prev, results.length - 1)
    );
  }, [results.length]);

  useEffect(() => {
    if (open) {
      setActiveIndex(0);
    } else if (wasOpenRef.current) {
      triggerRef.current?.focus();
    }
    wasOpenRef.current = open;
  }, [open]);

  const handleSheetKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setSearchOpen(false);
      return;
    }

    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;

    const sheet = sheetRef.current;
    if (!sheet || !sheet.contains(document.activeElement)) return;

    const rows = sheet.querySelectorAll<HTMLButtonElement>(
      '[data-testid="station-row"]'
    );
    if (rows.length === 0) return;

    const focusedIndex = Array.from(rows).indexOf(
      document.activeElement as HTMLButtonElement
    );

    let nextIndex: number;
    if (e.key === "ArrowDown") {
      nextIndex =
        focusedIndex === -1
          ? 0
          : Math.min(rows.length - 1, focusedIndex + 1);
    } else {
      nextIndex =
        focusedIndex === -1
          ? Math.max(0, clampedActiveIndex - 1)
          : Math.max(0, focusedIndex - 1);
    }

    e.preventDefault();
    setActiveIndex(nextIndex);
    rows[nextIndex]?.focus();
  };

  const filtersActive = genre !== null || region !== null;

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 safe-top px-3 pt-3">
        <div className="pointer-events-auto mx-auto flex max-w-lg items-center gap-2">
          <button
            ref={triggerRef}
            type="button"
            data-testid="search-trigger"
            aria-expanded={open}
            aria-controls="search-sheet"
            onClick={() => setSearchOpen(true)}
            className="glass flex min-h-[44px] flex-1 items-center gap-2.5 rounded-2xl px-4 py-2.5 text-left shadow-lg transition active:scale-[0.99]"
          >
            <SearchIcon className="h-4 w-4 shrink-0 text-radio" />
            <span className="truncate text-sm text-muted">
              Search cities & stations
            </span>
          </button>
          <div className="glass flex h-11 items-center rounded-2xl px-3 text-xs font-medium tracking-wide text-radio">
            <span className="radio-dot-live mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-radio" />
            {catalog.length}
          </div>
        </div>
      </div>

      {open && (
        <div className="absolute inset-0 z-40 flex flex-col justify-end">
          <button
            type="button"
            aria-label="Close search"
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setSearchOpen(false)}
          />
          <div
            ref={sheetRef}
            id="search-sheet"
            role="dialog"
            aria-label="Search stations"
            data-testid="search-sheet"
            onKeyDown={handleSheetKeyDown}
            className="glass animate-fade-up relative flex max-h-[78dvh] flex-col rounded-t-3xl shadow-2xl"
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-white/20" />

            <div className="flex items-center gap-2 px-4 pb-2 pt-3">
              <div className="flex min-h-[44px] flex-1 items-center gap-2 rounded-xl bg-white/5 px-3 ring-1 ring-white/10 focus-within:ring-radio/40">
                <SearchIcon className="h-4 w-4 shrink-0 text-muted" />
                <input
                  data-testid="search-input"
                  autoFocus
                  value={query}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="City, station, country…"
                  className="h-11 w-full bg-transparent text-sm text-mist outline-none placeholder:text-muted"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-white/5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-1 px-4 pb-2">
              <TabButton
                active={tab === "all"}
                onClick={() => setTab("all")}
                label="All stations"
              />
              <TabButton
                active={tab === "favorites"}
                onClick={() => setTab("favorites")}
                label="Favorites"
                icon={<Heart className="h-3.5 w-3.5" />}
                testId="search-tab-favorites"
              />
            </div>

            <div className="space-y-2 px-4 pb-2">
              <ChipRow
                label="Genre"
                options={facets.genres}
                value={genre}
                onToggle={(g) => setGenre(g === genre ? null : g)}
              />
              <ChipRow
                label="Region"
                options={facets.regions}
                value={region}
                onToggle={(r) => setRegion(r === region ? null : r)}
              />
            </div>

            <div className="flex items-center justify-between px-4 pb-1 pt-2">
              <span data-testid="search-results-count" className="text-xs text-muted">
                {results.length} {results.length === 1 ? "station" : "stations"}
              </span>
              {(filtersActive || query) && (
                <button
                  type="button"
                  data-testid="search-clear-filters"
                  onClick={() => {
                    setSearchQuery("");
                    setGenre(null);
                    setRegion(null);
                  }}
                  className="text-xs font-medium text-radio hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            <div className="sheet-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <StationList
                items={results}
                activeIndex={clampedActiveIndex}
                emptyLabel={
                  tab === "favorites"
                    ? "No favorites yet — tap ♥ on a station"
                    : "No stations match your search"
                }
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function TabButton({
  active,
  onClick,
  label,
  icon,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon?: ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={`flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition ${
        active
          ? "bg-radio/20 text-radio"
          : "bg-white/5 text-muted hover:bg-white/10"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function ChipRow({
  label,
  options,
  value,
  onToggle,
}: {
  label: string;
  options: string[];
  value: string | null;
  onToggle: (option: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-11 shrink-0 text-[10px] font-medium uppercase tracking-wider text-muted/80">
        {label}
      </span>
      <div className="sheet-scroll -mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 pb-0.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onToggle(option)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium capitalize transition ${
              value === option
                ? "bg-radio/20 text-radio ring-1 ring-radio/40"
                : "bg-white/5 text-muted hover:bg-white/10"
            }`}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
