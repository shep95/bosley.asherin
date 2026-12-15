import { useWalletLive } from "./holdings";
import { money, START } from "./trade";

/** The play wallet at a glance: what it's worth and how far from the $50 it started with. Opens the wallet. */
export function WalletPill() {
  const { value } = useWalletLive();
  const ch = value / START - 1;
  return (
    <a href="/global/wallet" className="wallet-pill" title="your play wallet: $50 of play money, kept on this device">
      <span className="wallet-pill-k">play</span>
      <span className="font-mono">{money(value)}</span>
      {Math.abs(ch) >= 0.0005 && <span className={`font-mono move-pct ${ch < 0 ? "down" : "up"} !text-[12px]`}>{ch > 0 ? "+" : "−"}{Math.abs(ch * 100).toFixed(1)}%</span>}
    </a>
  );
}
