import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  fetchSponsorBlockSegments,
  fetchSponsorBlockUserId,
  saveSponsorBlockUserId,
} from "../lib/api-sponsorblock";
import {
  type SponsorBlockDraft,
  type SponsorBlockVote,
  submitSponsorBlockSegment,
  voteSponsorBlockSegment,
} from "../lib/sponsorblock-direct";
import { withSentSegments } from "../lib/sponsorblock-segments";
import { useSponsorBlockEditorStore } from "../stores/sponsorblock-editor-store";
import { useInstance } from "./use-instance";

const IDENTITY_KEY = ["sponsorblock", "identity"];
const identityQuery = {
  queryKey: IDENTITY_KEY,
  queryFn: fetchSponsorBlockUserId,
  staleTime: 5 * 60_000,
};

export function useSponsorBlockIdentity(enabled = true) {
  const client = useQueryClient();
  const identity = useQuery({ ...identityQuery, enabled });
  const save = useMutation({
    mutationFn: saveSponsorBlockUserId,
    onSuccess: (userId) => client.setQueryData(IDENTITY_KEY, userId),
  });
  return { identity, save };
}

export function useSponsorBlockEditor(videoUrl: string, videoId: string, durationSeconds: number) {
  const client = useQueryClient();
  const version = useInstance().data?.version;
  const segmentsKey = ["sponsorblock", "segments", videoId];
  const segments = useQuery({
    queryKey: segmentsKey,
    queryFn: () => fetchSponsorBlockSegments(videoId),
    staleTime: 60_000,
  });
  const sent = useSponsorBlockEditorStore((state) => state.sent[videoUrl]);
  const addSent = useSponsorBlockEditorStore((state) => state.addSent);
  const [votes, setVotes] = useState<Record<string, SponsorBlockVote>>({});

  const submit = useMutation({
    mutationFn: async (draft: SponsorBlockDraft) =>
      submitSponsorBlockSegment({
        videoId,
        userId: await client.fetchQuery(identityQuery),
        userAgent: `TypeType/${version ?? "web"}`,
        durationSeconds,
        draft,
      }),
    onSuccess: (segment) => {
      if (segment) addSent(videoUrl, segment);
      // The server keeps what it read for hours: asked again now, the next page already has the new segment.
      void fetchSponsorBlockSegments(videoId, true)
        .then((fresh) => client.setQueryData(segmentsKey, fresh))
        .catch(() => undefined);
    },
  });

  const vote = useMutation({
    mutationFn: async ({ uuid, choice }: { uuid: string; choice: SponsorBlockVote }) =>
      voteSponsorBlockSegment({ uuid, videoId }, await client.fetchQuery(identityQuery), choice),
    onMutate: ({ uuid, choice }) => {
      const before = votes[uuid] ?? "none";
      setVotes((current) => ({ ...current, [uuid]: choice }));
      return { before };
    },
    onError: (_error, { uuid }, context) =>
      setVotes((current) => ({ ...current, [uuid]: context?.before ?? "none" })),
  });

  return {
    segments: withSentSegments(segments.data, sent) ?? [],
    loading: segments.isLoading,
    votes,
    vote,
    submit,
  };
}
