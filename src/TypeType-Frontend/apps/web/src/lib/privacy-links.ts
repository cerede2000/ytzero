// Every claim on the privacy page links to the code that does it, pinned to the commit the text was checked against.
// Move a ref only after checking that the linked lines still say the same thing.
const SERVER_REF = "2415655a390f3374081e0833bac8e0c26547f8f2";
const WEB_REF = "964ad4147c2452f2ca8b7ccff415262a10add02a";
// What came later is pinned on its own, so the older links keep the lines they were checked against.
const SERVER_NEW_REF = "897b5d46d9bf1bf194a5753704c0020328afa11b";
const WEB_NEW_REF = "8c2a7893f622e765d83dfad585aed35b4dfcb29e";
const SERVER_DISLIKES_REF = "79445f72d7316acb856197f4e79b04ac5c543702";
const SERVER_AI_LABELS_REF = "aca71095879256590d7890ec7ae753c0eee3e6da";
const SERVER_SHORTS_REF = "bd5e103a67fdaf49cbba607356e9721cf9112cbe";
const SERVER_MUSIC_REF = "04c488741eaad423253a09a3b959773725af3c26";
const SERVER_TV_REF = "d35966cdcde52c8ad07941d33c4152409e3f9463";
const SERVER_PLUGINS_REF = "7424942b41c20b495b85fee3dced06bb831e085c";
const LIVE_REF = "09204c166941524bd4a361f32bb70fde936e3935";
const DOWNLOADER_REF = "3f17dbadf0b36519fcec538ecd4c1ad480b01601";

const GITHUB = "https://github.com/TypeType-Video";

export const serverCode = (path: string) => `${GITHUB}/TypeType-Server/blob/${SERVER_REF}/${path}`;
export const webCode = (path: string) => `${GITHUB}/TypeType-Frontend/blob/${WEB_REF}/${path}`;
export const newServerCode = (path: string) =>
  `${GITHUB}/TypeType-Server/blob/${SERVER_NEW_REF}/${path}`;
export const dislikesServerCode = (path: string) =>
  `${GITHUB}/TypeType-Server/blob/${SERVER_DISLIKES_REF}/${path}`;
export const aiLabelsServerCode = (path: string) =>
  `${GITHUB}/TypeType-Server/blob/${SERVER_AI_LABELS_REF}/${path}`;
export const shortsServerCode = (path: string) =>
  `${GITHUB}/TypeType-Server/blob/${SERVER_SHORTS_REF}/${path}`;
export const musicServerCode = (path: string) =>
  `${GITHUB}/TypeType-Server/blob/${SERVER_MUSIC_REF}/${path}`;
export const newWebCode = (path: string) =>
  `${GITHUB}/TypeType-Frontend/blob/${WEB_NEW_REF}/${path}`;
export const serverTvCode = (path: string) =>
  `${GITHUB}/TypeType-Server/blob/${SERVER_TV_REF}/${path}`;
export const pluginsServerCode = (path: string) =>
  `${GITHUB}/TypeType-Server/blob/${SERVER_PLUGINS_REF}/${path}`;
export const liveCode = (path: string) => `${GITHUB}/TypeType-Live/blob/${LIVE_REF}/${path}`;
export const downloaderCode = (path: string) =>
  `${GITHUB}/TypeType-Downloader/blob/${DOWNLOADER_REF}/${path}`;

export const schema = (line: number) => serverCode(`internal/db/schema.sql#L${line}`);

export const INSTALL_COMMAND = "curl -fsSL https://watch.typetype.video/install | sh";
export const INSTALL_SCRIPT = `${GITHUB}/TypeType/blob/main/scripts/install-stack.sh`;

export const LICENSES = [
  { repo: "TypeType-Server", spdx: "AGPL-3.0" },
  { repo: "TypeType-Live", spdx: "AGPL-3.0" },
  { repo: "TypeType-Downloader", spdx: "GPL-3.0-or-later" },
  { repo: "TypeType-Frontend", spdx: "MIT" },
  { repo: "TypeType-Token", spdx: "MIT" },
  { repo: "TypeType-Player", spdx: "MIT" },
  { repo: "TypeType", spdx: "MIT" },
] as const;

export const repoUrl = (repo: string) => `${GITHUB}/${repo}`;
