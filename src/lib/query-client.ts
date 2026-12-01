import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { isApiError } from "@/api/client";
import { isNetworkError } from "@/api/errors";
import { useNetwork } from "./network";

function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  return isApiError(error) && (error.status === 0 || error.status >= 500);
}

function trackNetwork(error: unknown) {
  if (isNetworkError(error)) useNetwork.getState().setOffline(true);
}

function markOnline() {
  if (useNetwork.getState().offline) useNetwork.getState().setOffline(false);
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: trackNetwork, onSuccess: markOnline }),
    mutationCache: new MutationCache({ onError: trackNetwork, onSuccess: markOnline }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        retry: shouldRetry,
      },
      mutations: { retry: false },
    },
  });
}
