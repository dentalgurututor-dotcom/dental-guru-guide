import { useEffect, useState } from 'react';

export function useBookmarks(scopeKey, userId) {
  const storageKey = `dgg_saved_${scopeKey}_${userId || 'guest'}`;
  const [savedIds, setSavedIds] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setSavedIds(raw ? JSON.parse(raw) : []);
    } catch {
      setSavedIds([]);
    }
  }, [storageKey]);

  function toggle(id) {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  return {
    savedIds,
    isSaved: (id) => savedIds.includes(id),
    toggle,
    count: savedIds.length,
  };
}
