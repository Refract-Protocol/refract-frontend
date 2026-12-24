"use client";

import { useState } from "react";
import { useTransactionStore, type TransactionEntry } from "@/lib/store/useTransactionStore";
import { formatUsd } from "@/lib/format";
import { stellarExpertTxUrl } from "@/lib/stellar";
import { truncateAddress } from "@/lib/wallet/WalletProvider";
import { VirtualList } from "@/components/ui/VirtualList";
import { TxErrorMessage } from "@/components/wallet/TxErrorMessage";

const VISIBLE = 5;
const ROW_HEIGHT = 44;

const TYPE_LABEL: Record<TransactionEntry["type"], string> = {
  buy: "Buy cover",
  provide: "Provide",
  withdraw: "Withdraw",
};

const STATUS_CLASS: Record<TransactionEntry["status"], string> = {
  pending: "text-pm-text/50",
  signing: "text-pm-violet",
  confirmed: "text-pm-green",
  failed: "text-pm-red",
  cancelled: "text-pm-text/50",
};

const STATUS_LABEL: Record<TransactionEntry["status"], string> = {
  pending: "pending",
  signing: "signing",
  confirmed: "confirmed",
  failed: "failed",
  cancelled: "cancelled",
};

/** Corner widget listing this session's most recent transactions across every page. */
export function TransactionTray() {
  const transactions = useTransactionStore((s) => s.transactions);
  const [open, setOpen] = useState(false);

  if (transactions.length === 0) return null;
  const inFlight = transactions.filter(
    (t) => t.status === "pending" || t.status === "signing"
  ).length;
  const failed = transactions.filter((t) => t.status === "failed");
  const succeeded = transactions.filter((t) => t.status === "confirmed");
  const hasMixedOutcome = failed.length > 0 && succeeded.length > 0;

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[min(320px,calc(100vw-2rem))]">
      {open && (
        <div
          id="transaction-tray"
          className="mb-2 rounded-lg border border-pm-border bg-pm-bg/95 p-3 shadow-lg"
        >
          {hasMixedOutcome && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded border border-pm-border/60 px-2 py-1 text-[11px]">
              <span className="text-pm-green">{succeeded.length} succeeded</span>
              <span className="text-pm-red">{failed.length} failed</span>
            </div>
          )}
          <VirtualList
            items={transactions}
            itemHeight={ROW_HEIGHT}
            height={VISIBLE * ROW_HEIGHT}
            getKey={(t) => t.id}
            renderItem={(t) => (
              <div className="flex h-full items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-pm-text">
                    {TYPE_LABEL[t.type]} · {formatUsd(t.amount)}
                  </div>
                  <div className="text-[11px] text-pm-text/40">
                    {new Date(t.timestamp).toLocaleTimeString()}
                    {t.txHash && (
                      <>
                        {" · "}
                        <a
                          href={stellarExpertTxUrl(t.txHash) ?? undefined}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono underline"
                        >
                          {truncateAddress(t.txHash)}
                        </a>
                      </>
                    )}
                    {t.demo && " · demo"}
                  </div>
                </div>
                {t.status === "cancelled" ? (
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className={`capitalize ${STATUS_CLASS[t.status]}`}>cancelled</span>
                    {t.onRetry && (
                      <button
                        type="button"
                        onClick={t.onRetry}
                        className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-pm-violet hover:bg-pm-violet/10"
                      >
                        Retry
                      </button>
                    )}
                    {t.onDismiss && (
                      <button
                        type="button"
                        onClick={t.onDismiss}
                        className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-pm-text/50 hover:bg-pm-text/10"
                      >
                        Dismiss
                      </button>
                    )}
                  </span>
                ) : (
                  <span className={`shrink-0 capitalize ${STATUS_CLASS[t.status]}`} title={t.error}>
                    {STATUS_LABEL[t.status]}
                  </span>
                )}
              </div>
            )}
          />
          {failed.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-pm-border/60 pt-2">
              <div className="text-[11px] font-semibold text-pm-red">Failed items</div>
              {failed.map((t) => (
                <div key={t.id} className="text-[11px] text-pm-text/70">
                  <span className="font-semibold text-pm-text">
                    {TYPE_LABEL[t.type]} · {formatUsd(t.amount)}
                  </span>
                  <TxErrorMessage error={t.error} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="transaction-tray"
        className="ml-auto block rounded-full border border-pm-violet/30 bg-pm-bg/95 px-4 py-2 text-xs font-semibold text-pm-violet shadow-lg"
      >
        Recent transactions ({transactions.length}){inFlight > 0 && ` · ${inFlight} in progress`}
      </button>
    </div>
  );
}
