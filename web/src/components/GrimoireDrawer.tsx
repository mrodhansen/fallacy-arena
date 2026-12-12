import { useEffect, useMemo, useRef, useState } from 'react';
import type { FallacyEntry, Rarity } from '../schemas';
import { RARITY_BADGE_CLASS, RARITY_LABEL, RARITY_ORDER } from '../rarityStyles';
import { filterGrimoireItems, formatSlotNumber } from '../grimoireFilter';

interface GrimoireDrawerProps {
  open: boolean;
  fallacies: FallacyEntry[];
  unlockedIds: Set<string>;
  initialFallacyId?: string | null;
  onClose: () => void;
}

export function GrimoireDrawer({
  open,
  fallacies,
  unlockedIds,
  initialFallacyId = null,
  onClose,
}: GrimoireDrawerProps) {
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState<Rarity | 'all'>('all');
  const [unlockedOnly, setUnlockedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(fallacies[0]?.id ?? 'ad_hominem');
  const [mobilePane, setMobilePane] = useState<'list' | 'detail'>('list');

  const fallaciesRef = useRef(fallacies);
  fallaciesRef.current = fallacies;
  const unlockedIdsRef = useRef(unlockedIds);
  unlockedIdsRef.current = unlockedIds;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const currentFallacies = fallaciesRef.current;
    const currentUnlocked = unlockedIdsRef.current;
    if (
      initialFallacyId &&
      currentUnlocked.has(initialFallacyId) &&
      currentFallacies.some((f) => f.id === initialFallacyId)
    ) {
      setSelectedId(initialFallacyId);
      setSearch('');
      setRarityFilter('all');
      setUnlockedOnly(false);
      setMobilePane('detail');
      return;
    }

    setMobilePane('list');
    setSelectedId((prev) => {
      if (currentUnlocked.has(prev) && currentFallacies.some((f) => f.id === prev)) {
        return prev;
      }
      const firstDiscovered = currentFallacies.find((f) => currentUnlocked.has(f.id));
      if (firstDiscovered) return firstDiscovered.id;
      return currentFallacies.some((f) => f.id === prev)
        ? prev
        : (currentFallacies[0]?.id ?? 'ad_hominem');
    });
  }, [open, initialFallacyId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const filtered = useMemo(
    () =>
      filterGrimoireItems({
        fallacies,
        unlockedIds,
        search,
        rarityFilter,
        unlockedOnly,
      }),
    [fallacies, unlockedIds, search, rarityFilter, unlockedOnly],
  );

  const activeItem = useMemo(
    () => filtered.find((item) => item.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  if (!open) return null;

  const isUndiscoveredActive = activeItem?.status === 'undiscovered';

  return (
    <div
      className="fixed inset-0 z-50 flex h-dvh items-center justify-center bg-velvet-950/85 p-2 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Forbidden Law Book Grimoire"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-lg border-2 border-mahogany-700 bg-mahogany-950 shadow-2xl sm:border-4 md:h-auto">
        {/* Book Spine Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-mahogany-700 bg-mahogany-900 px-3.5 py-2.5 sm:px-5 sm:py-3">
          <div className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-3">
            <h2 className="truncate font-serif text-base font-bold text-paper-100 sm:text-xl">
              The Forbidden Law Book
            </h2>
            <span className="font-mono text-base leading-none text-spotlight-300 sm:text-xl">
              {unlockedIds.size} / {fallacies.length} discovered
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded border border-brass-500 bg-velvet-950 px-3 py-1.5 font-pixel text-xs text-paper-100 hover:bg-mahogany-800"
          >
            CLOSE
          </button>
        </div>

        {/* Mobile Tab Bar: Index vs Entry Details */}
        <div className="grid shrink-0 grid-cols-2 border-b border-mahogany-700 bg-velvet-950 md:hidden">
          <button
            type="button"
            onClick={() => setMobilePane('list')}
            className={`py-2 font-pixel text-xs transition ${
              mobilePane === 'list'
                ? 'border-b-2 border-spotlight-300 bg-mahogany-950 text-spotlight-300'
                : 'text-paper-300 hover:text-paper-100'
            }`}
          >
            INDEX ({filtered.length})
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('detail')}
            className={`py-2 font-pixel text-xs transition ${
              mobilePane === 'detail'
                ? 'border-b-2 border-spotlight-300 bg-mahogany-950 text-spotlight-300'
                : 'text-paper-300 hover:text-paper-100'
            }`}
          >
            ENTRY PAGE
          </button>
        </div>

        {/* Open Two-Page Spread */}
        <div className="flex min-h-0 flex-1 flex-col bg-paper-100 text-ink-950 md:grid md:grid-cols-12">
          {/* Left Page: Index */}
          <div
            className={`${
              mobilePane === 'list' ? 'flex' : 'hidden'
            } min-h-0 flex-1 flex-col bg-paper-200/70 p-3.5 md:col-span-5 md:flex md:border-r-2 md:border-paper-300 md:p-4`}
          >
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search discovered fallacies..."
              className="w-full shrink-0 rounded border border-paper-400 bg-paper-100 px-3 py-2 text-sm text-ink-950 placeholder:text-ink-600 focus:border-wax-500 focus:outline-none"
            />

            <div className="mt-2.5 flex shrink-0 flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRarityFilter('all')}
                className={`rounded border px-2 py-1 text-xs font-bold ${
                  rarityFilter === 'all'
                    ? 'border-ink-950 bg-ink-950 text-paper-100'
                    : 'border-paper-400 bg-paper-100 text-ink-800 hover:bg-paper-300'
                }`}
              >
                All
              </button>
              {RARITY_ORDER.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRarityFilter(r)}
                  className={`rounded border px-2 py-1 text-xs font-bold ${
                    rarityFilter === r
                      ? 'border-ink-950 bg-wax-500 text-paper-100'
                      : 'border-paper-400 bg-paper-100 text-ink-800 hover:bg-paper-300'
                  }`}
                >
                  {RARITY_LABEL[r]}
                </button>
              ))}
              <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-xs font-medium text-ink-800">
                <input
                  type="checkbox"
                  checked={unlockedOnly}
                  onChange={(e) => setUnlockedOnly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-wax-500"
                />
                Found
              </label>
            </div>

            <div className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1 md:max-h-96">
              {filtered.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-600">
                  No discovered fallacies match this filter yet.
                </p>
              ) : (
                filtered.map((item) => {
                  const isSelected = activeItem?.id === item.id;
                  if (item.status === 'undiscovered') {
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(item.id);
                          setMobilePane('detail');
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded border px-3 py-2 text-left text-sm transition ${
                          isSelected
                            ? 'border-velvet-700 bg-velvet-950 font-semibold text-paper-300/80 shadow-inner'
                            : 'border-velvet-900/60 bg-velvet-950/85 text-paper-300/50 hover:bg-velvet-950 hover:text-paper-300/70'
                        }`}
                      >
                        <span className="truncate font-mono tracking-wide">
                          ▪ Entry #{formatSlotNumber(item.slotNumber)} · Undiscovered
                        </span>
                        <span className="shrink-0 font-mono text-sm text-paper-300/40">???</span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(item.id);
                        setMobilePane('detail');
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded border px-3 py-2 text-left text-sm transition ${
                        isSelected
                          ? 'border-brass-500 bg-ink-950 font-semibold text-paper-100 shadow'
                          : 'border-transparent text-ink-950 hover:bg-paper-300/70'
                      }`}
                    >
                      <span className="truncate">✦ {item.entry.name}</span>
                      <span
                        className={`shrink-0 font-mono text-base ${
                          isSelected ? 'text-spotlight-300' : 'text-ink-600'
                        }`}
                      >
                        {item.entry.base_points}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Page: Illuminated Entry or Darkened Sealed Page */}
          <div
            className={`${
              mobilePane === 'detail' ? 'flex' : 'hidden'
            } min-h-0 flex-1 flex-col justify-between overflow-y-auto overscroll-contain p-4 sm:p-6 md:col-span-7 md:flex ${
              isUndiscoveredActive
                ? 'bg-velvet-950 text-paper-300/75'
                : 'bg-paper-100 text-ink-950'
            }`}
          >
            <div>
              <button
                type="button"
                onClick={() => setMobilePane('list')}
                className={`mb-3 inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-semibold md:hidden ${
                  isUndiscoveredActive
                    ? 'border-velvet-700 bg-velvet-900 text-paper-200'
                    : 'border-paper-400 bg-paper-200 text-ink-800'
                }`}
              >
                ← Back to Index
              </button>

              {activeItem === null ? (
                <div className="my-auto py-8 text-center">
                  <h3 className="font-serif text-2xl font-bold text-ink-950">
                    No Discovered Entries Yet
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-600">
                    No discovered fallacies match this filter yet. Use new bad arguments in court to
                    discover them!
                  </p>
                </div>
              ) : activeItem.status === 'undiscovered' ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded border border-velvet-700 bg-velvet-900 px-2.5 py-0.5 font-pixel text-xs text-paper-300/55">
                      ENTRY #{formatSlotNumber(activeItem.slotNumber)} • ???
                    </span>
                    <span className="rounded border border-velvet-800 bg-velvet-900/80 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-paper-300/55">
                      Undiscovered
                    </span>
                  </div>

                  <h3 className="mt-4 font-serif text-2xl font-bold text-paper-200/70 sm:text-3xl">
                    Undiscovered Fallacy
                  </h3>
                  <p className="mt-1 font-serif text-base italic text-paper-300/50">
                    Identity concealed in shadow
                  </p>

                  <p className="mt-4 text-sm leading-relaxed text-paper-300/70 sm:text-base">
                    This page remains darkened until you commit this fallacy in a debate. Once the
                    Judge catches you using it in court, its name, rarity, point value, definition,
                    example, and stealth tip will be permanently revealed here.
                  </p>

                  <div className="mt-5 rounded border-l-4 border-velvet-700 bg-velvet-900/70 px-4 py-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-paper-300/45">
                      Courtroom Example
                    </div>
                    <p className="mt-1 font-serif text-sm italic text-paper-300/40">
                      Hidden until discovered in court.
                    </p>
                  </div>

                  <div className="mt-4 rounded border border-velvet-800 bg-velvet-900/50 px-4 py-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-paper-300/45">
                      Stealth Tip
                    </div>
                    <p className="mt-1 text-sm text-paper-300/40">
                      Hidden until discovered in court.
                    </p>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded border px-2.5 py-0.5 font-pixel text-xs ${RARITY_BADGE_CLASS[activeItem.entry.rarity]}`}
                    >
                      {RARITY_LABEL[activeItem.entry.rarity]} • {activeItem.entry.base_points} BASE
                      PTS
                    </span>
                    <span className="rounded bg-wax-500/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-wax-700">
                      Discovered
                    </span>
                  </div>

                  <h3 className="mt-4 font-serif text-2xl font-bold text-ink-950 sm:text-3xl">
                    {activeItem.entry.name}
                  </h3>
                  {activeItem.entry.latin_or_alias && (
                    <p className="mt-1 font-serif text-base italic text-ink-600">
                      {activeItem.entry.latin_or_alias}
                    </p>
                  )}

                  <p className="mt-4 text-sm leading-relaxed text-ink-950 sm:text-base">
                    {activeItem.entry.short_def}
                  </p>

                  <div className="mt-5 rounded border-l-4 border-wax-500 bg-paper-200/80 px-4 py-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-wax-700">
                      Courtroom Example
                    </div>
                    <p className="mt-1 font-serif text-sm italic text-ink-950 sm:text-base">
                      &ldquo;{activeItem.entry.example}&rdquo;
                    </p>
                  </div>

                  <div className="mt-4 rounded border border-paper-300 bg-velvet-950 px-4 py-3 text-paper-100">
                    <div className="text-xs font-bold uppercase tracking-wider text-spotlight-300">
                      Stealth Tip (Cleverness 7+ = ×1.15 Bonus)
                    </div>
                    <p className="mt-1 text-sm text-paper-200">{activeItem.entry.subtle_tip}</p>
                  </div>
                </div>
              )}
            </div>

            <div
              className={`mt-6 border-t pt-3 text-xs ${
                isUndiscoveredActive
                  ? 'border-velvet-800 text-paper-300/50'
                  : 'border-paper-300 text-ink-600'
              }`}
            >
              Tip: Naming a fallacy out loud does not count—weave the flawed reasoning directly into
              your argument!
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
