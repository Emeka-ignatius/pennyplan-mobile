/**
 * Icons the Budgets and My Debts screens need that components/ui/icons.ts does not carry yet. `Gauge` is DESIGN.md's
 * "Safe to spend" icon (the "All spending" tile, as on the web). Reported to the lead for the map: `ChevronLeft` (back, the
 * same one the Settings screens carry) and `EllipsisVertical` (the debt page's "More options", P4-DebtDetail).
 * One deep import each, so only these are bundled. They move to components/ui/icons.ts when the lead takes them.
 */
export { default as ChevronLeft } from "lucide-react-native/icons/chevron-left";
export { default as EllipsisVertical } from "lucide-react-native/icons/ellipsis-vertical";
export { default as Gauge } from "lucide-react-native/icons/gauge";
