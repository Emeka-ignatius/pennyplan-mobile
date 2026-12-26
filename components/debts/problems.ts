import type { HomeCopy } from "@/lib/messages/copy";
import type { DebtsCopy } from "@/lib/messages/debts-copy";
import type { DebtsNativeCopy } from "@/lib/messages-native/debts-copy";
import { DebtInputError } from "@/lib/offline-sync/debts";

/**
 * The words for a change the phone could not save: what happened, then what to do. A problem the diary names (a short name, too
 * many debts, a debt that is gone) gets its own line; anything else gets the calm "please try again". Never a code.
 */
export function debtProblemText(error: unknown, d: DebtsCopy, n: Pick<DebtsNativeCopy, "saveProblem">, app: Pick<HomeCopy, "amountUnreadable">): string {
  if (!(error instanceof DebtInputError)) return n.saveProblem;
  switch (error.problem) {
    case "name":
      return d.problems.name;
    case "tooMany":
      return d.problems.tooMany;
    case "tooBig":
      return d.problems.tooBig;
    case "gone":
      return d.problems.gone;
    case "date":
      return d.problems.date;
    default:
      return app.amountUnreadable;
  }
}
