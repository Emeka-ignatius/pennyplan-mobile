import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useToast } from "@/components/ui/toast";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { activityCopy } from "@/lib/messages-native/activity-copy";
import { formatNaira } from "@/lib/money";
import { deleteEntry, undoDelete } from "@/lib/queries/activity";
import { keys } from "@/lib/query/keys";

/**
 * Delete, then Undo (DESIGN.md: undo beats "Are you sure?"; P3-Deleted). The deletion is saved on the phone and queued
 * through the outbox at once; the toast offers Undo for as long as `TOAST_UNDO_MS` (components/ui/pending-decisions.ts),
 * which brings the entry back the same way. Returns true when the entry was deleted.
 */
export function useDeleteWithUndo(lang: Lang) {
  const toast = useToast();
  const queryClient = useQueryClient();
  return useCallback(
    async (entry: { id: string; amountKobo: number }, title: string): Promise<boolean> => {
      const words = activityCopy(lang);
      const refresh = () => queryClient.invalidateQueries({ queryKey: keys.derived });
      try {
        await deleteEntry(entry.id);
      } catch {
        toast.show({ message: words.deleteProblem });
        return false;
      }
      void refresh();
      toast.show({
        message: words.entryDeleted(title, formatNaira(entry.amountKobo)),
        action: {
          label: homeCopy(lang).undo,
          onPress: () => {
            void undoDelete(entry.id)
              .then(refresh)
              .catch(() => toast.show({ message: words.undoProblem }));
          },
        },
      });
      return true;
    },
    [lang, queryClient, toast],
  );
}
