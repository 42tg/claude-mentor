import * as readline from "readline";

export interface Terminal {
  prompt(): Promise<string>;
  confirm(question: string): Promise<boolean>;
  write(text: string): void;
  writeLine(text: string): void;
  close(): void;
}

const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const CYAN = "\x1b[36m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";

export const colors = {
  bold: (s: string) => `${BOLD}${s}${RESET}`,
  dim: (s: string) => `${DIM}${s}${RESET}`,
  cyan: (s: string) => `${CYAN}${s}${RESET}`,
  green: (s: string) => `${GREEN}${s}${RESET}`,
  yellow: (s: string) => `${YELLOW}${s}${RESET}`,
};

/**
 * Convert literal ANSI escape sequences (e.g. the text "\x1b[31m") into
 * real escape characters that the terminal interprets as colors.
 * LLMs output text tokens, not raw bytes, so this post-processing is needed.
 */
export function resolveAnsi(text: string): string {
  return text.replace(/\\x1b\[/g, "\x1b[");
}

/**
 * Stateful ANSI resolver for streaming. Buffers partial "\x1b[" sequences
 * that may be split across token boundaries.
 */
export function createAnsiResolver() {
  let pending = "";
  const target = "\\x1b["; // the 5-char literal we're looking for

  return {
    push(chunk: string): string {
      const raw = pending + chunk;
      pending = "";

      // Check if raw ends with a partial match of "\x1b[" (longest first)
      for (let i = target.length - 1; i >= 1; i--) {
        if (raw.endsWith(target.slice(0, i))) {
          pending = target.slice(0, i);
          return raw.slice(0, -i).replace(/\\x1b\[/g, "\x1b[");
        }
      }

      return raw.replace(/\\x1b\[/g, "\x1b[");
    },

    flush(): string {
      const rest = pending;
      pending = "";
      return rest;
    },
  };
}

export function createTerminal(): Terminal {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return {
    prompt(): Promise<string> {
      return new Promise((resolve) => {
        rl.question(`${GREEN}> ${RESET}`, (answer) => {
          resolve(answer);
        });
      });
    },

    confirm(question: string): Promise<boolean> {
      return new Promise((resolve) => {
        rl.question(question, (answer) => {
          resolve(answer.trim().toLowerCase().startsWith("y"));
        });
      });
    },

    write(text: string) {
      process.stdout.write(text);
    },

    writeLine(text: string) {
      console.log(text);
    },

    close() {
      rl.close();
    },
  };
}
