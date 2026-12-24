import { ACTIVE_NETWORK } from "@/lib/network";
import { useWallet } from "@/lib/wallet/WalletProvider";

/** Pure check behind `useNetworkGuard` — an unknown (not-yet-connected) network counts as correct. */
export function isExpectedNetwork(network: string | null, networkPassphrase: string | null): boolean {
  if (network === null && networkPassphrase === null) return true;
  if (networkPassphrase !== null) return networkPassphrase === ACTIVE_NETWORK.networkPassphrase;
  return network?.toUpperCase() === ACTIVE_NETWORK.id.toUpperCase();
}

/** Whether the connected wallet is on the network this app transacts against. */
export function useNetworkGuard(): { isCorrectNetwork: boolean; expectedNetwork: string; currentNetwork: string | null } {
  const { network, networkPassphrase } = useWallet();
  return {
    isCorrectNetwork: isExpectedNetwork(network, networkPassphrase),
    expectedNetwork: ACTIVE_NETWORK.id.toUpperCase(),
    currentNetwork: network,
  };
}
