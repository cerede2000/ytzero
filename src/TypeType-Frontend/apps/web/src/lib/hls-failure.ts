import Hls, { type ErrorData } from "hls.js";
import { isDeadMediaLink } from "./dead-media-link";

const PASSING_ERROR: string = Hls.ErrorDetails.FRAG_PARSING_ERROR;

/** Whether an hls.js error ends playback. A piece that cannot be parsed is fetched anew by usePassingDecodeError. */
export function isHlsFailure(
  data: Pick<ErrorData, "fatal" | "response"> & { details: string },
): boolean {
  if (isDeadMediaLink(data.response?.url, data.response?.code)) return true;
  return data.fatal && data.details !== PASSING_ERROR;
}
