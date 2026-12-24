import { describe, it, expect, vi, beforeEach } from "vitest";
import { useTransactionFlow } from "./useTransactionFlow";
import * as walletProvider from "@/lib/wallet/WalletProvider";
import * as walletSubmission from "@/lib/wallet/signAndSubmit";
import { renderHook, act } from "@testing-library/react";

vi.mock("@/lib/wallet/WalletProvider");
vi.mock("@/lib/wallet/signAndSubmit");

describe("useTransactionFlow", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("initializes in idle state and provides execute/reset handlers", () => {
    vi.mocked(walletProvider.useWallet).mockReturnValue({
      status: "connected",
      address: "GADDR...",
      networkPassphrase: "Test SDF Network ; September 2015",
      connect: vi.fn(),
      disconnect: vi.fn(),
      network: "testnet",
      ready: true,
      installed: true,
      error: null,
    } as unknown as ReturnType<typeof walletProvider.useWallet>);

    const { result } = renderHook(() => useTransactionFlow<{ id: string }>());
    expect(result.current.state).toEqual({ status: "idle" });
    expect(result.current.execute).toBeTypeOf("function");
  });

  it("moves wallet signature rejections to a terminal rejected state without retrying", async () => {
    vi.mocked(walletProvider.useWallet).mockReturnValue({
      status: "connected",
      address: "GADDR...",
      networkPassphrase: "Test SDF Network ; September 2015",
      connect: vi.fn(),
      disconnect: vi.fn(),
      network: "testnet",
      ready: true,
      installed: true,
      error: null,
    } as unknown as ReturnType<typeof walletProvider.useWallet>);
    const rejected = new Error("User rejected the request");
    vi.mocked(walletSubmission.signAndSubmit).mockRejectedValue(rejected);
    const onError = vi.fn();
    const { result } = renderHook(() => useTransactionFlow<{ id: string }>({ onError }));

    await act(async () => {
      await result.current.execute(
        async () => ({ result: { id: "tx-1" }, txXdr: "xdr" }),
        () => ({ id: "demo" }),
      );
    });

    expect(result.current.state).toMatchObject({ status: "rejected" });
    expect(walletSubmission.signAndSubmit).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });
});
