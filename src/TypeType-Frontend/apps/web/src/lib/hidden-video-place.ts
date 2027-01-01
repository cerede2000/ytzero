import { createContext } from "react";
import type { HiddenVideoPlace } from "../types/user";

/** The row the video menus below belong to, when it is one a video can be hidden from. */
export const HiddenVideoPlaceContext = createContext<HiddenVideoPlace | null>(null);
