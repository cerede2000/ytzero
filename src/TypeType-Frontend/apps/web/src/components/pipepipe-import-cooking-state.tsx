import { m } from "../paraglide/messages.js";
import { ImportMascotLoop } from "./import-mascot-loop";

export function PipePipeImportCookingState() {
  return (
    <div className="rounded-2xl border border-danger/35 bg-gradient-to-br from-surface via-surface to-danger/40 p-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
        <ImportMascotLoop
          primarySrc="/reactions/import-dudu-cooking.webp"
          secondarySrc="/reactions/import-cooking-chef.webp"
          className="h-32 w-full object-contain sm:h-28"
        />
        <div>
          <p className="text-base font-medium text-fg">{m.ui_restoring_your_backup()}</p>
          <p className="mt-1 text-sm text-fg-muted/80">{m.ui_we_are_plating_your_data_now()}</p>
        </div>
      </div>
    </div>
  );
}
