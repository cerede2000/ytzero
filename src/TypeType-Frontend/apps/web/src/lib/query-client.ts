import { QueryClient } from "@tanstack/react-query";
import { apiRetryDelay, shouldRetryApiError } from "./api-retry";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetryApiError,
      retryDelay: apiRetryDelay,
    },
  },
});
