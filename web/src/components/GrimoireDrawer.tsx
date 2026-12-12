import { useEffect, useMemo, useState } from 'react';
import type { FallacyEntry, Rarity } from '../schemas';
import { RARITY_BADGE_CLASS, RARITY_LABEL, RARITY_ORDER } from '../rarityStyles';

interface GrimoireDrawerProps {
  open: boolean;
  fallacies: FallacyEntry[];
  unlockedIds: Set<string>;
  onClose: () => void;
}

export function GrimoireDrawer({ open, fallacies, unlockedIds, onClose }: GrimoireDrawerProps) {
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState<Rarity | 'all'>('all');
  const [unlockedOnly, setUnlockedOnly] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fallacies.filter((f) => {
      if (rarityFilter !== 'all' && f.rarity !== rarityFilter) return false;
      if (unlockedOnly && !unlockedIds.has(f.id)) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.latin_or_alias.toLowerCase().includes(q) ||
        f.short_def.toLowerCase().includes(q) ||
        f.example.toLowerCase().includes(q)
      );
    });
  }, [fallacies, rarityFilter, unlockedOnly, unlockedIds, search]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-velvet-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Fallacy Grimoire"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l-2 border-brass-500 bg-velvet-900 shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-mahogany-700 bg-mahogany-950 px-5 py-4">
          <div>
            <h2 className="font-pixel text-sm text-brass-300">FALLACY GRIMOIRE</h2>
            <p className="mt-1 font-mono text-lg text-parchment-200">
              {unlockedIds.size} / {fallacies.length} Logical Fallacies Landed in Court
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-brass-500 bg-velvet-900 px-3 py-1.5 font-pixel text-xs text-parchment-100 hover:bg-mahogany-800"
          >
            ESC
          </button>
        </div>

        <div className="space-y-3 border-b border-velvet-700 bg-velvet-950 px-5 py-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, Latin alias, or definition..."
            className="w-full rounded border border-mahogany-600 bg-velvet-900 px-3 py-2 text-sm text-parchment-100 placeholder:text-parchment-300/60 focus:border-brass-400 focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRarityFilter('all')}
              className={`rounded border px-2.5 py-1 font-pixel text-xs ${
                rarityFilter === 'all'
                  ? 'border-brass-300 bg-brass-500 text-velvet-950'
                  : 'border-velvet-700 bg-velvet-900 text-parchment-200 hover:border-brass-500'
              }`}
            >
              ALL
            </button>
            {RARITY_ORDER.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRarityFilter(r)}
                className={`rounded border px-2.5 py-1 font-pixel text-xs ${
                  rarityFilter === r
                    ? 'border-brass-300 bg-brass-500 text-velvet-950'
                    : `${RARITY_BADGE_CLASS[r]} hover:border-brass-400`
                }`}
              >
                {RARITY_LABEL[r]}
              </button>
            ))}
            <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-parchment-200">
              <input
                type="checkbox"
                checked={unlockedOnly}
                onChange={(e) => setUnlockedOnly(e.target.checked)}
                className="h-4 w-4 accent-brass-400"
              />
              Unlocked only
            </label>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {filtered.length === 0 ? (
            <div className="rounded border border-velvet-700 bg-velvet-950 p-6 text-center text-sm text-parchment-300">
              No fallacies match your current filter.
            </div>
          ) : (
            filtered.map((item) => {
              const unlocked = unlockedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className={`rounded border p-4 ${
                    unlocked
                      ? 'border-brass-500/80 bg-mahogany-950/70'
                      : 'border-velvet-700 bg-velvet-950/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded border px-2 py-0.5 font-pixel text-xs ${RARITY_BADGE_CLASS[item.rarity]}`}
                      >
                        {RARITY_LABEL[item.rarity]} • {item.base_points}
                      </span>
                      <h3 className="text-base font-bold text-parchment-100">{item.name}</h3>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 font-pixel text-xs ${
                        unlocked
                          ? 'bg-rarity-uncommon/20 text-rarity-uncommon'
                          : 'bg-velvet-800 text-parchment-300'
                      }`}
                    >
                      {unlocked ? 'UNLOCKED' : 'UNSEEN'}
                    </span>
                  </div>

                  {item.latin_or_alias && (
                    <div className="mt-1 text-xs italic text-brass-300">{item.latin_or_alias}</div>
                  )}

                  <p className="mt-2 text-sm text-parchment-100">{item.short_def}</p>

                  <div className="mt-2 rounded border border-velvet-700 bg-velvet-900/90 px-3 py-2 text-xs text-parchment-200">
                    <span className="font-semibold text-brass-400">Example: </span>
                    &ldquo;{item.example}&rdquo;
                  </div>

                  <div className="mt-2 text-xs text-logic-200">
                    <span className="font-semibold text-logic-400">Stealth Tip: </span>
                    {item.subtle_tip}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
