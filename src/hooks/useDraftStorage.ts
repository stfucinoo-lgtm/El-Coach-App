import { useCallback, useEffect, useRef, useState } from 'react';

const DRAFTS_STORAGE_KEY = 'el_coach_drafts_v1';

type DraftMap = Record<string, unknown>;

function readAllDrafts(): DraftMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as DraftMap) : {};
  } catch {
    return {};
  }
}

function writeDraftValue(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readAllDrafts();
    const isEmpty =
      value === '' ||
      value === null ||
      value === undefined ||
      (Array.isArray(value) && value.length === 0) ||
      (typeof value === 'object' &&
        !Array.isArray(value) &&
        Object.values(value as Record<string, unknown>).every(
          (v) => v === '' || (Array.isArray(v) && v.length === 0)
        ));

    if (isEmpty) {
      delete current[key];
    } else {
      current[key] = value;
    }
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota / private browsing failures silently
  }
}

/**
 * Auto-saves form drafts in localStorage (debounced slightly so keystrokes stay instant
 * and mobile virtual keyboards never drop focus).
 */
export function useDraftStorage<T>(
  draftKey: string,
  initialValue: T
): [T, (next: T | ((prev: T) => T)) => void, () => void, boolean] {
  const [value, setValue] = useState<T>(() => {
    const all = readAllDrafts();
    if (draftKey in all && all[draftKey] !== undefined) {
      return all[draftKey] as T;
    }
    return initialValue;
  });
  const [hasSavedDraft, setHasSavedDraft] = useState<boolean>(() => {
    const all = readAllDrafts();
    return draftKey in all && all[draftKey] !== undefined;
  });

  const initialRef = useRef(initialValue);
  initialRef.current = initialValue;

  // Re-load when draftKey changes (e.g. switching seat)
  const prevKeyRef = useRef(draftKey);
  useEffect(() => {
    if (prevKeyRef.current === draftKey) return;
    prevKeyRef.current = draftKey;
    const all = readAllDrafts();
    if (draftKey in all && all[draftKey] !== undefined) {
      setValue(all[draftKey] as T);
      setHasSavedDraft(true);
    } else {
      setValue(initialRef.current);
      setHasSavedDraft(false);
    }
  }, [draftKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      writeDraftValue(draftKey, value);
      const isEmpty =
        value === '' ||
        value === null ||
        value === undefined ||
        (Array.isArray(value) && value.length === 0);
      setHasSavedDraft(!isEmpty);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [draftKey, value]);

  const clearDraft = useCallback(() => {
    setValue(initialRef.current);
    setHasSavedDraft(false);
    writeDraftValue(draftKey, initialRef.current);
  }, [draftKey]);

  return [value, setValue, clearDraft, hasSavedDraft];
}
