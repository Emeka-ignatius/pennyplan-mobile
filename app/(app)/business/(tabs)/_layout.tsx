import { BusinessTabs } from "@/components/business/business-tabs";
import { RouteError } from "@/components/shell/route-error";

/** The business tabs (B1-BusinessHome, B2-BusinessOnlyHome): drawn in components/business/business-tabs.tsx. */
export const ErrorBoundary = RouteError;

export default function BusinessTabsLayout() {
  return <BusinessTabs />;
}
