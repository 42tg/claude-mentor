import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { executeCommand } from "../src/tools.js";
import { mkdtempSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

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
    expect(result.output).toBe("hello");
    expect(result.isError).toBe(false);
  });

  test("captures stderr on failing command", () => {
    const result = executeCommand("ls /nonexistent-dir-12345", tmpDir);
    expect(result.isError).toBe(true);
    expect(result.output.length).toBeGreaterThan(0);
  });

  test("returns isError true on non-zero exit", () => {
    const result = executeCommand("exit 1", tmpDir);
    expect(result.isError).toBe(true);
  });

  test("respects cwd parameter", () => {
    const result = executeCommand("pwd", tmpDir);
    expect(result.output).toContain(tmpDir);
  });
});
