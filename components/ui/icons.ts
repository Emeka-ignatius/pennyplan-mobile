/**
 * The approved icons (DESIGN.md "Iconography": lucide, the stand-in until the custom set is drawn), from
 * `lucide-react-native`, the same set the web uses through `lucide-react`. One icon per meaning.
 *
 * Each icon is imported from its own file (`lucide-react-native/icons/<name>`), never from the package root: Metro
 * doesn't tree-shake, and the root would put all ~1,700 icons in the bundle. Add an icon here before using it, and only
 * from DESIGN.md's approved map.
 */
export type { LucideIcon, LucideProps } from "lucide-react-native";

// Categories (the same keys as the web's components/category-icons.tsx)
export { default as CookingPot } from "lucide-react-native/icons/cooking-pot";
export { default as Route } from "lucide-react-native/icons/route";
export { default as BusFront } from "lucide-react-native/icons/bus-front";
export { default as CarTaxiFront } from "lucide-react-native/icons/car-taxi-front";
export { default as Bike } from "lucide-react-native/icons/bike";
export { default as MapPinned } from "lucide-react-native/icons/map-pinned";
export { default as SmartphoneCharging } from "lucide-react-native/icons/smartphone-charging";
export { default as HandCoins } from "lucide-react-native/icons/hand-coins";
export { default as UsersRound } from "lucide-react-native/icons/users-round";
export { default as Gift } from "lucide-react-native/icons/gift";
export { default as HandHeart } from "lucide-react-native/icons/hand-heart";
export { default as BadgePercent } from "lucide-react-native/icons/badge-percent";
export { default as Handshake } from "lucide-react-native/icons/handshake";
export { default as KeyRound } from "lucide-react-native/icons/key-round";
export { default as PlugZap } from "lucide-react-native/icons/plug-zap";
export { default as Pill } from "lucide-react-native/icons/pill";
export { default as Backpack } from "lucide-react-native/icons/backpack";
export { default as Boxes } from "lucide-react-native/icons/boxes";
export { default as ShoppingBasket } from "lucide-react-native/icons/shopping-basket";
export { default as CircleEllipsis } from "lucide-react-native/icons/circle-ellipsis";
export { default as Briefcase } from "lucide-react-native/icons/briefcase";
export { default as Store } from "lucide-react-native/icons/store";
export { default as HeartHandshake } from "lucide-react-native/icons/heart-handshake";
export { default as CirclePlus } from "lucide-react-native/icons/circle-plus";

// App
export { default as LayoutDashboard } from "lucide-react-native/icons/layout-dashboard";
export { default as NotebookText } from "lucide-react-native/icons/notebook-text";
export { default as ChartLine } from "lucide-react-native/icons/chart-line";
export { default as ChartNoAxesCombined } from "lucide-react-native/icons/chart-no-axes-combined";
export { default as SquareChartGantt } from "lucide-react-native/icons/square-chart-gantt";
export { default as SlidersHorizontal } from "lucide-react-native/icons/sliders-horizontal";
export { default as Plus } from "lucide-react-native/icons/plus";
export { default as WifiOff } from "lucide-react-native/icons/wifi-off";
export { default as CloudOff } from "lucide-react-native/icons/cloud-off";
export { default as RefreshCw } from "lucide-react-native/icons/refresh-cw";
export { default as CircleCheckBig } from "lucide-react-native/icons/circle-check-big";
export { default as TriangleAlert } from "lucide-react-native/icons/triangle-alert";
export { default as X } from "lucide-react-native/icons/x";
export { default as Undo2 } from "lucide-react-native/icons/undo-2";
export { default as Trash2 } from "lucide-react-native/icons/trash-2";
export { default as Pencil } from "lucide-react-native/icons/pencil";
export { default as ChevronRight } from "lucide-react-native/icons/chevron-right";
export { default as Check } from "lucide-react-native/icons/check";
export { default as Delete } from "lucide-react-native/icons/delete";
export { default as Sparkle } from "lucide-react-native/icons/sparkle";
export { default as Mic } from "lucide-react-native/icons/mic";
export { default as Search } from "lucide-react-native/icons/search";
export { default as Languages } from "lucide-react-native/icons/languages";
export { default as ListFilter } from "lucide-react-native/icons/list-filter";
export { default as ArrowLeftRight } from "lucide-react-native/icons/arrow-left-right";
export { default as FileText } from "lucide-react-native/icons/file-text";

// Approved in DESIGN.md's map; added when the screens first needed them (Settings, quick add, Insights, onboarding).
export { default as Lightbulb } from "lucide-react-native/icons/lightbulb"; // Tip
export { default as CalendarDays } from "lucide-react-native/icons/calendar-days"; // Date
export { default as Banknote } from "lucide-react-native/icons/banknote"; // Cash
export { default as Landmark } from "lucide-react-native/icons/landmark"; // Bank
export { default as Smartphone } from "lucide-react-native/icons/smartphone"; // Wallet app
export { default as LifeBuoy } from "lucide-react-native/icons/life-buoy"; // Help
export { default as Coins } from "lucide-react-native/icons/coins"; // Streak
export { default as Gauge } from "lucide-react-native/icons/gauge"; // Safe to spend
export { default as ClipboardPaste } from "lucide-react-native/icons/clipboard-paste"; // Paste alert
export { default as CircleUserRound } from "lucide-react-native/icons/circle-user-round"; // Profile
export { default as BellRing } from "lucide-react-native/icons/bell-ring"; // Notifications
export { default as FileDown } from "lucide-react-native/icons/file-down"; // Export
export { default as MessageCircle } from "lucide-react-native/icons/message-circle"; // WhatsApp
export { default as ShieldCheck } from "lucide-react-native/icons/shield-check"; // Privacy
export { default as SunMoon } from "lucide-react-native/icons/sun-moon"; // Appearance

// Sign-in (M5). Not in DESIGN.md's approved map yet (owner to approve): the web's sign-in uses it too.
export { default as MailCheck } from "lucide-react-native/icons/mail-check";

// Business mode (B1-AddCost tiles, B1-BusinessActivity rows, the add sheet). Drawn on the designer's artboards; to add to
// DESIGN.md's approved map (owner to approve).
export { default as Package } from "lucide-react-native/icons/package"; // Stock
export { default as ShoppingBag } from "lucide-react-native/icons/shopping-bag"; // Packaging
export { default as Truck } from "lucide-react-native/icons/truck"; // Transport (business)
export { default as Flame } from "lucide-react-native/icons/flame"; // Gas & fuel
export { default as Wrench } from "lucide-react-native/icons/wrench"; // Equipment
export { default as Megaphone } from "lucide-react-native/icons/megaphone"; // Marketing
export { default as CirclePercent } from "lucide-react-native/icons/circle-percent"; // Fees
// Added 30 Dec 2026 with the eight new cost categories (DESIGN.md's Business map; Delivery & dispatch reuses Bike above).
export { default as Zap } from "lucide-react-native/icons/zap"; // Light & power
export { default as Wifi } from "lucide-react-native/icons/wifi"; // Data & airtime (business)
export { default as Hammer } from "lucide-react-native/icons/hammer"; // Repairs
export { default as SprayCan } from "lucide-react-native/icons/spray-can"; // Supplies
export { default as Droplet } from "lucide-react-native/icons/droplet"; // Water
export { default as Ticket } from "lucide-react-native/icons/ticket"; // Levies & tax (not Landmark: that is Bank)
export { default as PackageX } from "lucide-react-native/icons/package-x"; // Spoilage (not Trash2: that is Delete)
export { default as ArrowDownToLine } from "lucide-react-native/icons/arrow-down-to-line"; // Money put in
export { default as ArrowUpFromLine } from "lucide-react-native/icons/arrow-up-from-line"; // Money taken out
export { default as Info } from "lucide-react-native/icons/info"; // Info box
export { default as Calendar } from "lucide-react-native/icons/calendar"; // When (the add sheet's date row)
export { default as Mail } from "lucide-react-native/icons/mail"; // Email the statement
export { default as ChevronLeft } from "lucide-react-native/icons/chevron-left"; // Back
