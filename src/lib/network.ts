import { create } from "zustand";

interface NetworkState {
  /** `true` depois de um erro de rede/CORS (status 0), até o próximo sucesso. */
  offline: boolean;
  setOffline: (offline: boolean) => void;
}

export const useNetwork = create<NetworkState>((set) => ({
  offline: false,
  setOffline: (offline) => set({ offline }),
}));
