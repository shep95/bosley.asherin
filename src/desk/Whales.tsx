import { useFeed } from "./api";
import { compactUsd, exact, pct } from "./format";
import { useBrief } from "./report";
import { LiveBadge, Panel, Skeleton, SortTable, Unavailable, type Column } from "./kit";

export interface Whale {
  chain: "BTC" | "ETH";
  address: string;
  who: string | null;
  note: string;
  balance: number;
  usd: number;
  received: number | null;
  kept: number | null;
  sends: number;
  moving: boolean;
  habit: "never sent" | "rarely sends" | "sends often";
  explorer: string;
  kind?: string;
  deposits?: number | null;
  txs?: number | null;
  unspent?: number | null;
}
interface WhalesData { wallets: Whale[]; prices: { BTC: number; ETH: number }; watched: number; source: string }

const short = (a: string) => `${a.slice(0, 8)}…${a.slice(-6)}`;

/** Very large wallets, read live from public nodes, with how seldom each one sends. */
export default function Whales({ i = 0 }: { i?: number }) {
  const feed = useFeed<WhalesData>("whales");
  const d = feed.data?.data;
  const holders = d?.wallets.filter((w) => w.habit !== "sends often") ?? [];
  const total = d ? d.wallets.reduce((s, w) => s + w.usd, 0) : 0;
  useBrief(d ? {
    subject: "Very large crypto wallets, read live from public nodes",
    findings: [
      `${d.wallets.length} of ${d.watched} watched wallets hold at least $1M, together about ${compactUsd(total)}.`,
      `${holders.length} of them rarely or never send.`,
      `Largest: ${d.wallets.slice().sort((a, b) => b.usd - a.usd).slice(0, 3).map((w) => `${w.who ?? "owner not known"} (${w.chain}, ${compactUsd(w.usd)})`).join(", ")}.`,
    ],
    limits: ["Owners are named only where they have said so publicly or a public record ties the address to them; the rest are 'owner not known'.", "Dollar values use the price at the time of reading."],
  } : null);
  const cols: Column<Whale>[] = [
    {
      key: "who", label: "Wallet", sort: (w) => w.who ?? "~",
      render: (w) => (
        <span className="block min-w-[180px]">
          <span className="block">{w.who ?? <span className="text-foreground/60">Owner not known</span>}</span>
          <a href={w.explorer} target="_blank" rel="noopener noreferrer" className="font-mono text-[11.5px] text-foreground/60 hover:text-foreground" title={w.address}>{short(w.address)}</a>
          <span className="block text-[11.5px] text-foreground/60">{w.note}</span>
          {w.kind && <span className="block font-mono text-[11px] text-foreground/60">{[w.kind, w.deposits != null && `${exact(w.deposits)} deposits`, w.unspent != null && `${exact(w.unspent)} unspent`, w.txs != null && `${exact(w.txs)} transactions`].filter(Boolean).join(" · ")}</span>}
        </span>
      ),
    },
    { key: "bal", label: "Holds", right: true, sort: (w) => w.usd, render: (w) => (<span className="font-mono"><span className="block">{exact(w.balance, w.balance < 1000 ? 2 : 0)} {w.chain}</span><span className="block text-[11.5px] text-foreground/60">{compactUsd(w.usd)}</span></span>) },
    { key: "kept", label: "Still held", right: true, sort: (w) => w.kept ?? -1, render: (w) => <span className="font-mono">{w.kept == null ? "–" : pct(w.kept * 100, w.kept > 0.999 ? 2 : 1)}</span> },
    { key: "sends", label: "Times sent", right: true, sort: (w) => w.sends, render: (w) => <span className="font-mono">{exact(w.sends)}</span> },
    {
      key: "habit", label: "Habit", sort: (w) => w.habit,
      render: (w) => (
        <span className="whitespace-nowrap">
          <span className={w.habit === "sends often" ? "text-foreground/60" : ""}>{w.habit}</span>
          {w.moving && <span className="ml-2 font-mono text-[11px] text-[#D14D41]">moving now</span>}
        </span>
      ),
    },
  ];
  return (
    <Panel
      i={i}
      title="Whale wallets"
      sub={d ? `${d.wallets.length} of the largest known wallets, read from the chains this minute. ${holders.length} of them have never or rarely sent coins out, holding ${compactUsd(holders.reduce((s, w) => s + w.usd, 0))} between them.` : "The largest known wallets, and how seldom each one sends."}
      actions={<LiveBadge at={feed.data?.at} fetching={feed.isFetching} />}
    >
      {d ? (
        <>
          <SortTable rows={d.wallets} columns={cols} exportName="whale wallets" exportSource={d.source} rowKey={(w) => w.address} initial={{ key: "bal", dir: -1 }} page={12} />
          <p className="mt-4 text-[12px] leading-relaxed text-foreground/60">
            "Still held" is what the wallet holds now against everything it ever received (Bitcoin only). "Times sent" counts every coin the wallet has spent on Bitcoin, and every transaction it has signed on Ethereum. Under each wallet: the kind of address, how many deposits it has received, how many of those are still unspent, and how many transactions it appears in. "Moving now" means a send is waiting to confirm. The list of wallets is kept by hand, because no public source gives the full ranking without a key, so it is not every large wallet; every figure beside a wallet is live. Source: {d.source}.
          </p>
        </>
      ) : feed.error ? (
        <Unavailable error={feed.error} onRetry={feed.refetch} />
      ) : (
        <Skeleton rows={8} />
      )}
    </Panel>
  );
}
