import { useEffect, useMemo } from "react";
import { useFeed } from "./api";
import type { Market } from "./predict";
import { act, settleBets, settleOrders, total, useWallet, type Quote } from "./trade";

/**
 * The wallet, priced: asks the relay for today's price of every share and
 * coin held or waiting, and of every market bet on (only those, by ticker or
 * market id: nothing about the reader goes with it). Waiting orders fill and
 * resolved bets pay out here, as soon as the prices say they should.
 */
export function useWalletLive() {
  const w = useWallet();
  const syms = useMemo(() => [...new Set([...w.holdings.filter((h) => h.kind !== "pred").map((h) => h.key), ...w.orders.map((o) => o.key)])].sort(), [w.holdings, w.orders]);
  const bets = useMemo(() => [...new Set(w.holdings.filter((h) => h.kind === "pred").map((h) => h.key))].sort(), [w.holdings]);
  const q = useFeed<{ quotes: Quote[] }>("quote", { s: syms.join(",") }, syms.length > 0);
  const m = useFeed<{ markets: Market[] }>("market", { ids: bets.join(",") }, bets.length > 0);
  const quotes = useMemo(() => new Map((q.data?.data.quotes ?? []).map((x) => [x.symbol, x])), [q.data]);
  const markets = useMemo(() => new Map((m.data?.data.markets ?? []).map((x) => [x.id, x])), [m.data]);

  useEffect(() => {
    if (w.orders.length && quotes.size) act((x) => settleOrders(x, [...quotes.values()]));
  }, [quotes, w.orders.length]);
  useEffect(() => {
    if ([...markets.values()].some((x) => x.closed && x.result)) act((x) => settleBets(x, [...markets.values()]));
  }, [markets]);

  const sum = total(w, quotes, markets);
  return { w, quotes, markets, ...sum, loading: (syms.length > 0 && q.isLoading) || (bets.length > 0 && m.isLoading) };
}
