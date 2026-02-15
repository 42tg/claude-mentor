import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { executeCommand, stripAnsi } from "../src/tools.js";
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
