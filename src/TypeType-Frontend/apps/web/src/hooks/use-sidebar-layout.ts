import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchSidebarLayout,
  type SidebarLayout,
  type SidebarLayoutItem,
  saveSidebarLayout,
} from "../lib/sidebar-layout";
import { useAuth } from "./use-auth";

const EMPTY: SidebarLayoutItem[] = [];
const STORAGE_PREFIX = "typetype-sidebar-layout:";

// The copy kept in the browser shows the chosen order on the first paint, before the account's answer.
function readStored(userId: string | undefined): SidebarLayout | undefined {
  if (!userId) return undefined;
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_PREFIX + userId) ?? "null");
    return Array.isArray(parsed?.items) ? (parsed as SidebarLayout) : undefined;
  } catch {
    return undefined;
  }
}

function store(userId: string | undefined, layout: SidebarLayout): SidebarLayout {
  if (userId) {
    try {
      localStorage.setItem(STORAGE_PREFIX + userId, JSON.stringify(layout));
    } catch {}
  }
  return layout;
}

/** The sidebar layout of the signed-in account; a guest keeps the default order. */
export function useSidebarLayout() {
  const { isAuthed, me } = useAuth();
  const client = useQueryClient();
  const key = ["sidebar-layout", me?.id];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => store(me?.id, await fetchSidebarLayout()),
    placeholderData: () => readStored(me?.id),
    enabled: isAuthed,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const save = useMutation({
    mutationFn: async (layout: SidebarLayout) => store(me?.id, await saveSidebarLayout(layout)),
    onMutate: (layout: SidebarLayout) => {
      const previous = client.getQueryData<SidebarLayout>(key);
      client.setQueryData(key, layout);
      return { previous };
    },
    onError: (_error, _layout, context) => client.setQueryData(key, context?.previous),
  });
  return { layout: query.data?.items ?? EMPTY, canEdit: isAuthed, save: save.mutate };
}
