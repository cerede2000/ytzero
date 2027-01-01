import { readdirSync, readFileSync } from "node:fs";

/**
 * Kills what a dead token service left behind: its own process group, then the browsers started from our directory,
 * which Playwright puts in groups of their own. No other process is touched.
 */
export function killLeftoverBrowsers(tokenPid: number, browsersPath: string): void {
  kill(-tokenPid);
  let entries: string[];
  try {
    entries = readdirSync("/proc");
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      if (readFileSync(`/proc/${entry}/cmdline`, "utf8").startsWith(`${browsersPath}/`)) kill(Number(entry));
    } catch {
      // The process ended while we were looking.
    }
  }
}

function kill(pid: number): void {
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    // Already gone.
  }
}
