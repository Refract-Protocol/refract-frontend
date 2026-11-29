# Store

Thin wrapper around Zustand. See [`createStore.ts`](./createStore.ts) for the full API and [`index.ts`](./index.ts) for the public exports.

## Exports

## `setState` semantics

`createStore` exposes `setState` as a **shallow merge**, not a replace. Only the keys you pass are updated; every other field keeps its current value.

```ts
const useCounterStore = createStore({ count: 0, label: 'idle' });

// Updates `count` only — `label` stays 'idle'.
useCounterStore.getState().setState({ count: 1 });
```

To clear a field, pass its reset value explicitly (e.g. `setState({ count: 0, label: 'idle' })`). This merge behaviour is what `notificationStore.ts` relies on when it updates a single notification field without rebuilding the whole state.

`walletPreferencesStore.ts` is the reference implementation. It persists the remembered adapter and Ledger UI preference while `WalletProvider` continues to own Freighter/WalletConnect async connection state.

## Example

```ts
// src/lib/store/counterStore.ts
import { createAppStore } from "@/lib/store";   // ← import from the barrel, not @/lib/store/createStore

interface CounterState {
  count: number;
  increment: () => void;
}

export const counterStore = createAppStore<CounterState>(
  (set) => ({
    count: 0,
    increment: () => set((s) => ({ count: s.count + 1 })),
  }),
  "counter",
);
```

```tsx
// src/components/CounterButton.tsx
import { useStoreSelector } from "@/lib/store";
import { counterStore } from "@/lib/store/counterStore";

export function CounterButton() {
  // Select one field — avoids re-renders when unrelated state changes.
  const count = useStoreSelector(counterStore, (s) => s.count);
  const increment = useStoreSelector(counterStore, (s) => s.increment);
  return <button type="button" onClick={increment}>{count}</button>;
}
```
