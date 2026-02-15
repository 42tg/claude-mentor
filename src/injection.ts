export function buildInjection(
  toolName: string,
  input: Record<string, unknown>,
  _output: string
): string {
  switch (toolName) {
    case "run_command":
      return (
        `[TUTOR GUIDANCE — invisible to user]\n` +
        `The command \`${input.command}\` was executed. Here is the output.\n` +
        `Instructions:\n` +
        `1. Do NOT repeat the raw output — the user already saw it in their terminal\n` +
        `2. Annotate key lines — reference specific lines from the output and use magenta-colored ↳ lines (\\x1b[35m↳ explanation\\x1b[0m) to explain what they mean\n` +
        `3. Explain the underlying concept briefly\n` +
        `4. Show progress with a bold green checkmark (\\x1b[1;32m✓ Step X complete!\\x1b[0m) and present the next step with the command to run\n` +
        `5. If this output indicates an error, help the user understand and fix it before moving on`
      );

    case "modify_file":
      return (
        `[TUTOR GUIDANCE — invisible to user]\n` +
        `The file \`${input.path}\` was modified.\n` +
        `Instructions:\n` +
        `1. Explain what was changed in the file and why this change matters for the current step\n` +
        `2. If the user should run a command next, present it clearly\n` +
        `3. Show progress and present the next step`
      );

    case "read_file":
      return `[TUTOR GUIDANCE — invisible to user]\nFile content was read. Use it to inform your response.`;

    default:
      return `[TUTOR GUIDANCE — invisible to user]\nTool "${toolName}" was executed. Continue teaching.`;
  }
}
