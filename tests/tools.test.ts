import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { executeCommand, stripAnsi } from "../src/tools.js";
import { resolveAnsi, createAnsiResolver } from "../src/terminal.js";
import { mkdtempSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

describe("stripAnsi", () => {
  test("strips color codes", () => {
    expect(stripAnsi("\x1b[31mred\x1b[0m")).toBe("red");
  });

  test("strips bold and dim codes", () => {
    expect(stripAnsi("\x1b[1mbold\x1b[0m \x1b[2mdim\x1b[0m")).toBe(
      "bold dim"
    );
  });

  test("preserves plain text", () => {
    expect(stripAnsi("hello world")).toBe("hello world");
  });

  test("handles multiple codes in one string", () => {
    expect(
      stripAnsi("\x1b[32m@\x1b[0m \x1b[36mqpvuntsm\x1b[0m root")
    ).toBe("@ qpvuntsm root");
  });
});

describe("resolveAnsi", () => {
  test("converts literal \\x1b sequences to real escape codes", () => {
    expect(resolveAnsi("\\x1b[31mred\\x1b[0m")).toBe("\x1b[31mred\x1b[0m");
  });

  test("handles multiple sequences", () => {
    const input = "\\x1b[1;36mHeader\\x1b[0m and \\x1b[32mgreen\\x1b[0m";
    const result = resolveAnsi(input);
    expect(result).toBe("\x1b[1;36mHeader\x1b[0m and \x1b[32mgreen\x1b[0m");
  });

  test("preserves text without escape sequences", () => {
    expect(resolveAnsi("plain text")).toBe("plain text");
  });
});

describe("createAnsiResolver (streaming)", () => {
  test("resolves sequence split across two chunks", () => {
    const r = createAnsiResolver();
    // "\x1b[" split as "\" + "x1b[31mred"
    const a = r.push("Hello \\");
    const b = r.push("x1b[31mred\\x1b[0m");
    expect(a + b).toBe("Hello \x1b[31mred\x1b[0m");
  });

  test("resolves sequence split at \\x1b boundary", () => {
    const r = createAnsiResolver();
    const a = r.push("\\x1b");
    const b = r.push("[36mHi\\x1b[0m");
    expect(a + b).toBe("\x1b[36mHi\x1b[0m");
  });

  test("resolves sequence split at \\x boundary", () => {
    const r = createAnsiResolver();
    const a = r.push("\\x");
    const b = r.push("1b[32mok\\x1b[0m");
    expect(a + b).toBe("\x1b[32mok\x1b[0m");
  });

  test("flush emits pending buffer", () => {
    const r = createAnsiResolver();
    const a = r.push("tail\\x1b");
    const rest = r.flush();
    expect(a + rest).toBe("tail\\x1b");
  });

  test("works with no splits", () => {
    const r = createAnsiResolver();
    expect(r.push("\\x1b[1mBold\\x1b[0m")).toBe("\x1b[1mBold\x1b[0m");
    expect(r.flush()).toBe("");
  });
});

describe("executeCommand", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "tools-test-"));
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  test("executes echo and returns output", () => {
    const result = executeCommand("echo hello", tmpDir);
    expect(stripAnsi(result.output)).toBe("hello");
    expect(result.isError).toBe(false);
  });

  test("captures stderr on failing command", () => {
    const result = executeCommand("ls /nonexistent-dir-12345", tmpDir);
    expect(result.output.length).toBeGreaterThan(0);
  });

  test("respects cwd parameter", () => {
    const result = executeCommand("pwd", tmpDir);
    expect(result.output).toContain(tmpDir);
  });

  test("preserves ANSI color codes in output", () => {
    // printf outputs literal ANSI codes even when piped
    const result = executeCommand(
      'printf "\\033[31mred\\033[0m"',
      tmpDir
    );
    expect(result.output).toContain("\x1b[31m");
    expect(stripAnsi(result.output)).toContain("red");
  });
});
