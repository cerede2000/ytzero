import type { ReactNode } from "react";
import { useCardTurn } from "../hooks/use-card-turn";
import { VideoCardSkeleton } from "./video-card-skeleton";

/** The place of a card in a grid: a skeleton until its turn comes. */
export function CardSlot({ index, children }: { index: number; children: ReactNode }) {
  const { drawn, first } = useCardTurn(index);
  if (!drawn) return <VideoCardSkeleton still />;
  if (!first) return <div className="relative">{children}</div>;
  return (
    <div
      className="relative animate-card-pop-in"
      style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
    >
      {children}
    </div>
  );
}
