import { platform } from "os";

export interface ToolResult {
  output: string;
  isError: boolean;
}

/**
 * Strip ANSI escape codes from a string so Claude gets clean text.
 */
export function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
}

export function executeCommand(command: string, cwd: string): ToolResult {
  try {
    // Wrap with `script` to allocate a PTY so commands output ANSI colors.
    // macOS: script -q /dev/null sh -c "cmd"
    // Linux: script -qc "cmd" /dev/null
    const args =
      platform() === "linux"
        ? ["script", "-qc", command, "/dev/null"]
        : ["script", "-q", "/dev/null", "sh", "-c", command];

    const result = Bun.spawnSync(args, {
      cwd,
      timeout: 30_000,
      env: {
        ...process.env,
        TERM: process.env.TERM || "xterm-256color",
      },
    });

    const stdout = result.stdout.toString();
    const stderr = result.stderr.toString();
    // script outputs \r\n line endings and artifacts (^D + backspaces) — clean up
    const output = (stdout + stderr)
      .replace(/\r\n/g, "\n")
      .replace(/\^D[\b]*/g, "")
      .replace(/\x04/g, "")
      .replace(/\x08/g, "")
      .trim();

    return {
      output: output || "(no output)",
      isError: result.exitCode !== 0,
    };
  } catch (err) {
    return {
      output: `Error executing command: ${err}`,
      isError: true,
    };
  }
}
