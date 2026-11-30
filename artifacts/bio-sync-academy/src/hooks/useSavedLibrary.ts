import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "../lib/api";

export type SavedItemKind = "drug" | "skill" | "quiz_explanation" | "maia_response";

export interface SavedItem {
  id: string;
  kind: SavedItemKind | string;
  title: string;
  content: string;
  savedAt: string;
}

const QUERY_KEY = ["saved-library"];

const itemKey = (kind: string, title: string) => `${kind}::${title}`;

/**
 * Saved-library hook: fetches the user's saved items, exposes save/unsave with
 * optimistic updates, and fast saved-state lookup keyed by kind + title.
 */
export function useSavedLibrary() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api.library.list(),
    staleTime: 60_000,
  });

  const items: SavedItem[] = data?.items ?? [];

  const savedIdByKey = new Map<string, string>();
  for (const item of items) savedIdByKey.set(itemKey(item.kind, item.title), item.id);

  const isSaved = useCallback(
    (kind: string, title: string) => savedIdByKey.has(itemKey(kind, title)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data]
  );

  const getSavedId = useCallback(
    (kind: string, title: string) => savedIdByKey.get(itemKey(kind, title)) ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data]
  );

  const setItems = (updater: (prev: SavedItem[]) => SavedItem[]) => {
    queryClient.setQueryData(QUERY_KEY, (old: { items: SavedItem[] } | undefined) => ({
      items: updater(old?.items ?? []),
    }));
  };

  const save = useCallback(
    async (input: { kind: SavedItemKind; title: string; content: string }) => {
      const tempId = `optimistic-${Date.now()}`;
      const optimistic: SavedItem = {
        id: tempId,
        kind: input.kind,
        title: input.title,
        content: input.content,
        savedAt: new Date().toISOString(),
      };
      setItems(prev => [
        optimistic,
        ...prev.filter(i => itemKey(i.kind, i.title) !== itemKey(input.kind, input.title)),
      ]);
      try {
        const { item } = await api.library.save(input);
        setItems(prev => prev.map(i => (i.id === tempId ? item : i)));
      } catch {
        setItems(prev => prev.filter(i => i.id !== tempId));
        toast.error("Couldn't save that item. Please try again.");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient]
  );

  const unsave = useCallback(
    async (id: string) => {
      const snapshot = queryClient.getQueryData<{ items: SavedItem[] }>(QUERY_KEY);
      setItems(prev => prev.filter(i => i.id !== id));
      try {
        await api.library.remove(id);
      } catch {
        if (snapshot) queryClient.setQueryData(QUERY_KEY, snapshot);
        toast.error("Couldn't remove that item. Please try again.");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient]
  );

  return { items, isLoading, isSaved, getSavedId, save, unsave };
}
