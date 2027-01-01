import { m } from "../paraglide/messages.js";

export function DownloaderStorageError() {
  return (
    <div className="mt-3 flex items-center gap-3 rounded-xl border border-danger/20 bg-app/60 p-2">
      <img
        src="/reactions/downloader-waiting.webp"
        alt=""
        className="h-20 w-20 object-contain motion-reduce:hidden"
      />
      <p className="text-xs leading-relaxed text-fg-muted">
        {m.ui_downloader_insufficient_storage_help()}
      </p>
    </div>
  );
}
