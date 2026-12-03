// Notification: desktop alert when Claude is waiting on you (permission prompt, idle, etc.).
import { readInput, run } from "./_lib.mjs";

const input = await readInput();
const title = "Claude Code · ClearPath";
const body = String(input.message || "Needs your attention")
  .replace(/["\\]/g, "'")
  .slice(0, 200);

if (process.platform === "darwin") {
  run(
    "osascript",
    ["-e", `display notification "${body}" with title "${title}" sound name "Glass"`],
    { timeout: 5000 },
  );
} else if (
  process.platform === "linux" &&
  run("which", ["notify-send"], { timeout: 2000 }).code === 0
) {
  run("notify-send", [title, body], { timeout: 5000 });
} else {
  // Terminals that read OSC 777 (Ghostty, Warp, etc.) show this as a notification.
  process.stdout.write(
    JSON.stringify({ terminalSequence: `\u001b]777;notify;${title};${body}\u0007` }),
  );
}
process.exit(0);
