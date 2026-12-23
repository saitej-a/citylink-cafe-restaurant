import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { MENU_ITEMS, type MenuItemConfig } from '@/data/citylink';
import type { MenuItemId } from '@/i18n/types';

export interface ShortlistEntry {
  item: MenuItemConfig;
  quantity: number;
}

interface TableShortlistContextValue {
  quantities: Partial<Record<MenuItemId, number>>;
  entries: ShortlistEntry[];
  totalCount: number;
  estimatedSubtotal: number;
  getQuantity: (id: MenuItemId) => number;
  addItem: (id: MenuItemId) => void;
  decrementItem: (id: MenuItemId) => void;
  setQuantity: (id: MenuItemId, quantity: number) => void;
  clearAll: () => void;
}

const STORAGE_KEY = 'citylink_table_note_v1';

const TableShortlistContext = createContext<TableShortlistContextValue | null>(null);

function readInitialQuantities(): Partial<Record<MenuItemId, number>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const validIds = new Set<string>(MENU_ITEMS.map((m) => m.id));
    const clean: Partial<Record<MenuItemId, number>> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (validIds.has(key) && typeof val === 'number' && val > 0 && Number.isFinite(val)) {
        clean[key as MenuItemId] = Math.min(20, Math.floor(val));
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function TableShortlistProvider({ children }: { children: ReactNode }) {
  const [quantities, setQuantities] = useState<Partial<Record<MenuItemId, number>>>(
    readInitialQuantities,
  );

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(quantities));
    } catch {
      // Ignore storage access errors
    }
  }, [quantities]);

  const addItem = useCallback((id: MenuItemId) => {
    setQuantities((prev) => {
      const current = prev[id] ?? 0;
      return { ...prev, [id]: Math.min(20, current + 1) };
    });
  }, []);

  const decrementItem = useCallback((id: MenuItemId) => {
    setQuantities((prev) => {
      const current = prev[id] ?? 0;
      if (current <= 1) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: current - 1 };
    });
  }, []);

  const setQuantity = useCallback((id: MenuItemId, quantity: number) => {
    setQuantities((prev) => {
      if (quantity <= 0) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: Math.min(20, Math.floor(quantity)) };
    });
  }, []);

  const clearAll = useCallback(() => {
    setQuantities({});
  }, []);

  const getQuantity = useCallback(
    (id: MenuItemId) => quantities[id] ?? 0,
    [quantities],
  );

  const entries = useMemo<ShortlistEntry[]>(() => {
    const list: ShortlistEntry[] = [];
    for (const item of MENU_ITEMS) {
      const qty = quantities[item.id] ?? 0;
      if (qty > 0) {
        list.push({ item, quantity: qty });
      }
    }
    return list;
  }, [quantities]);

  const totalCount = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.quantity, 0),
    [entries],
  );

  const estimatedSubtotal = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.item.priceInr * entry.quantity, 0),
    [entries],
  );

  const value = useMemo<TableShortlistContextValue>(
    () => ({
      quantities,
      entries,
      totalCount,
      estimatedSubtotal,
      getQuantity,
      addItem,
      decrementItem,
      setQuantity,
      clearAll,
    }),
    [
      quantities,
      entries,
      totalCount,
      estimatedSubtotal,
      getQuantity,
      addItem,
      decrementItem,
      setQuantity,
      clearAll,
    ],
  );

  return (
    <TableShortlistContext.Provider value={value}>
      {children}
    </TableShortlistContext.Provider>
  );
}

export function useTableShortlist(): TableShortlistContextValue {
  const ctx = useContext(TableShortlistContext);
  if (!ctx) {
    throw new Error('useTableShortlist must be used within a TableShortlistProvider');
  }
  return ctx;
}
