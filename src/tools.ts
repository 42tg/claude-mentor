export interface ToolResult {
  output: string;
  isError: boolean;
}

export function executeCommand(command: string, cwd: string): ToolResult {
  try {
    const result = Bun.spawnSync(["sh", "-c", command], {
      cwd,
      timeout: 30_000,
    });

    const stdout = result.stdout.toString();
    const stderr = result.stderr.toString();
    const output = (stdout + stderr).trim();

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
