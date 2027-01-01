import { defaultStringifySearch } from "@tanstack/react-router";

// A query string may carry "/" and ":" as they are, so plugin watch links read framatube.org/w/eJnnfc8qq5 instead of
// framatube.org%2Fw%2FeJnnfc8qq5; parsing decodes both forms the same way.
export function stringifyReadableSearch(search: Record<string, unknown>): string {
  return defaultStringifySearch(search).replace(/%2F/gi, "/").replace(/%3A/gi, ":");
}
