import { formatUnits, getAddress, parseUnits } from "ethers";
import {
  CULT_ADDRESS,
  USDC_ADDRESS,
  type CurrencyId,
  currencyById,
  isCurrencyId,
} from "@/data/market";
import {
  isNativeList,
  isOpenList,
  isPublicList,
  type ScatterMintList,
} from "@/lib/scatter";

export function formatPrice(id: CurrencyId, raw: string): string {
  const c = currencyById(id);
  if (c.kind === "invoice") return `${raw} ${id}`;
  return `${formatUnits(raw, c.decimals)} ${id}`;
}

export function parsePrice(id: CurrencyId, text: string): string {
  const t = text.trim();
  const c = currencyById(id);
  if (c.kind === "invoice") {
    const re = id === "BTC" ? /^\d+(\.\d{1,8})?$/ : /^\d+(\.\d{1,12})?$/;
    if (!re.test(t) || Number(t) <= 0) throw new Error("Enter a price above zero.");
    return t;
  }
  let raw: bigint;
  try {
    raw = parseUnits(t, c.decimals);
  } catch {
    throw new Error("Enter a plain decimal price.");
  }
  if (raw <= BigInt(0)) throw new Error("Enter a price above zero.");
  return raw.toString();
}

export function payAddressOk(id: CurrencyId, value: string): boolean {
  const v = value.trim();
  if (id === "BTC") return /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(v);
  if (id === "XMR") return /^[48][0-9A-Za-z]{94}([0-9A-Za-z]{11})?$/.test(v);
  try {
    getAddress(v);
    return true;
  } catch {
    return false;
  }
}

/** Open Scatter lists that take ETH, USDC, or CULT. Includes extra public roots such as the Mialien CULT list. */
export function listSettlement(list: ScatterMintList): CurrencyId | null {
  if (!isOpenList(list)) return null;
  if (isNativeList(list)) return "ETH";
  const a = (list.currencyAddress || "").toLowerCase();
  if (a === USDC_ADDRESS.toLowerCase()) return "USDC";
  if (a === CULT_ADDRESS.toLowerCase()) return "CULT";
  return null;
}

export function openPayableLists(lists: ScatterMintList[]): ScatterMintList[] {
  const rank = (id: CurrencyId) => (id === "CULT" ? 0 : id === "ETH" ? 1 : 2);
  return lists
    .filter((L) => listSettlement(L))
    .sort((a, b) => rank(listSettlement(a) as CurrencyId) - rank(listSettlement(b) as CurrencyId));
}

export function settlementLabel(list: ScatterMintList): string {
  const id = listSettlement(list);
  if (!id || !isCurrencyId(id)) return list.currency || "ETH";
  return id;
}

const UNLIMITED = 0xffffffff;

export function finiteCap(n: number | undefined): number | null {
  if (n == null || !Number.isFinite(n) || n <= 0 || n >= UNLIMITED) return null;
  return n;
}

export type PricePhase = "OPEN" | "SOON" | "ENDED";

export interface MintPricePoint {
  id: string;
  currency: string;
  amount: string;
  name: string;
  phase: PricePhase;
  selectable: boolean;
  access: "PUBLIC" | "LIST";
  walletCap: number | null;
  listMax: number | null;
}

function currencyOf(list: ScatterMintList): string {
  if (isNativeList(list)) return "ETH";
  const address = (list.currencyAddress || "").toLowerCase();
  if (address === USDC_ADDRESS.toLowerCase()) return "USDC";
  if (address === CULT_ADDRESS.toLowerCase()) return "CULT";
  const symbol = list.currency && list.currency !== "Ξ" ? list.currency : "ETH";
  return symbol.toUpperCase();
}

function amountOf(tokenPrice: string): string {
  const n = Number(tokenPrice);
  return Number.isFinite(n) ? String(n) : tokenPrice;
}

export function listPhase(list: ScatterMintList, now = Date.now()): PricePhase {
  const start = list.startTime ? Date.parse(list.startTime) : 0;
  const end = list.endTime ? Date.parse(list.endTime) : Infinity;
  if (Number.isFinite(start) && start > now) return "SOON";
  if (Number.isFinite(end) && end < now) return "ENDED";
  return "OPEN";
}

/** Every Scatter list, open prices first, grouped later by currency. */
export function mintPricePoints(lists: ScatterMintList[], now = Date.now()): MintPricePoint[] {
  const rank = (currency: string) => (currency === "ETH" ? 0 : currency === "CULT" ? 1 : currency === "USDC" ? 2 : 3);
  return lists
    .filter((list) => list.id)
    .map((list) => {
      const phase = listPhase(list, now);
      const currency = currencyOf(list);
      const known = currency === "ETH" || currency === "USDC" || currency === "CULT";
      return {
        id: list.id,
        currency,
        amount: amountOf(list.tokenPrice),
        name: (list.name || "LIST").toUpperCase(),
        phase,
        selectable: phase === "OPEN" && known,
        access: isPublicList(list) ? "PUBLIC" : "LIST",
        walletCap: finiteCap(list.walletLimit),
        listMax: finiteCap(list.listLimit),
      } satisfies MintPricePoint;
    })
    .sort((a, b) => {
      if (a.selectable !== b.selectable) return a.selectable ? -1 : 1;
      const currency = rank(a.currency) - rank(b.currency);
      if (currency) return currency;
      if (a.access !== b.access) return a.access === "PUBLIC" ? -1 : 1;
      return Number(a.amount) - Number(b.amount);
    });
}

export function pricePointNote(point: MintPricePoint, withPhase = true): string {
  const bits: string[] = [point.access];
  if (point.walletCap != null) bits.push(`${point.walletCap} / WALLET`);
  if (point.listMax != null) bits.push(`${point.listMax} MAX`);
  if (withPhase && point.phase !== "OPEN") bits.push(point.phase);
  return bits.join(" · ");
}

export function scaleListPrice(list: ScatterMintList, qty: number): string {
  const id = listSettlement(list);
  if (!id) return list.tokenPrice;
  const c = currencyById(id);
  if (c.kind === "invoice") return list.tokenPrice;
  try {
    const raw = parseUnits(String(list.tokenPrice), c.decimals) * BigInt(Math.max(1, qty));
    return formatUnits(raw, c.decimals);
  } catch {
    return list.tokenPrice;
  }
}
