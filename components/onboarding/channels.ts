/**
 * The "Where does your money live?" choices and their rules: a mirror of the web's `app/app/_lib/onboarding.ts` (the
 * channel half). A place someone keeps money is a label for tagging spends, never a bank link: PennyPlan holds and moves
 * nothing.
 */
export type AccountType = "BANK" | "WALLET" | "CASH" | "AJO" | "OTHER";

export interface Channel {
  /** what is saved as the account's name */
  name: string;
  /** what the chip shows, when it reads better than the name */
  label: string;
  type: AccountType;
  group: "WALLET" | "BANK" | "OFF";
}

const channel = (name: string, type: AccountType, group: Channel["group"], label = name): Channel => ({ name, label, type, group });

/** The channels offered, in the order shown. */
export const CHANNELS: Channel[] = [
  channel("OPay", "WALLET", "WALLET"),
  channel("PalmPay", "WALLET", "WALLET"),
  channel("Moniepoint", "WALLET", "WALLET"),
  channel("Kuda", "WALLET", "WALLET"),
  channel("GTBank", "BANK", "BANK"),
  channel("Access", "BANK", "BANK"),
  channel("Zenith", "BANK", "BANK"),
  channel("First Bank", "BANK", "BANK"),
  channel("UBA", "BANK", "BANK"),
  channel("Cash", "CASH", "OFF"),
  channel("Ajo", "AJO", "OFF", "Ajo / Esusu"),
];

/** The places offered first on the one-screen money step (Both); the rest open with "Show more places". */
export const QUICK_CHANNELS = CHANNELS.filter((c) => c.group === "WALLET" || c.name === "Cash");

export const MAX_CHANNEL_NAME = 40;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What a channel typed into each section is filed as: a bank in Banks, a wallet in Wallets, anything else off the app. */
const TYPE_OF_GROUP: Record<Channel["group"], AccountType> = { WALLET: "WALLET", BANK: "BANK", OFF: "OTHER" };

/**
 * A channel the person typed in themselves, filed by the section they typed it in, so a bank they add is saved as a
 * bank. If what they typed is one we already list ("gtbank"), that one is used, with its right kind. Null when it is
 * too short or too long to be a name.
 */
export function customChannel(typed: string, group: Channel["group"] = "OFF"): Channel | null {
  const name = typed.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > MAX_CHANNEL_NAME) return null;
  const known = CHANNELS.find((c) => same(c.name, name) || same(c.label, name));
  return known ?? channel(name, TYPE_OF_GROUP[group], group);
}

/** True for a channel the person typed in, rather than one of ours. */
export const isCustom = (c: Channel): boolean => !CHANNELS.some((k) => same(k.name, c.name));

/** Adding a channel the person already picked (or typed twice) changes nothing. */
export const withChannel = (picked: Channel[], next: Channel): Channel[] => (picked.some((c) => same(c.name, next.name)) ? picked : [...picked, next]);
export const withoutChannel = (picked: Channel[], name: string): Channel[] => picked.filter((c) => !same(c.name, name));
export const isPicked = (picked: Channel[], name: string): boolean => picked.some((c) => same(c.name, name));
export const toggleChannel = (picked: Channel[], c: Channel): Channel[] => (isPicked(picked, c.name) ? withoutChannel(picked, c.name) : withChannel(picked, c));

/** What still has to be created: skips any the person already has, so finishing twice (a retry) never duplicates one. */
export const channelsToCreate = (picked: Channel[], existing: { name: string }[]): Channel[] => picked.filter((c) => !existing.some((e) => same(e.name, c.name)));
