import * as readline from "readline";

export interface Terminal {
  prompt(): Promise<string>;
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
