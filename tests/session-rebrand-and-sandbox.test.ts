import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runPromptInSandbox } from "../src/lib";
import { replaceResumeCommandPi } from "../src/rebrands/resume-command";
import { resolveSessionPath } from "../src/session";
import { resolveDefaultModelArg, TSCIRCUIT_AI_GATEWAY_MODEL_REF } from "../src/tscircuit-ai-gateway";
import { startFakeLlmApiServer } from "./fixtures/fake-llm-api/server";
import { writeTestModelsJson } from "./fixtures/getTestCli";

test("resolveSessionPath rejects blank session args and matches session id prefixes strictly", async () => {
  const dir = await mkdtemp(join(tmpdir(), "tsci-agent-session-guard-"));
  try {
    await writeFile(join(dir, "2026-12-20T00-00-00-000Z_alpha_midtoken.jsonl"), '{"type":"session","cwd":"/tmp"}\n');

    expect(await resolveSessionPath("", dir, dir)).toEqual({ type: "not_found", arg: "" });
    expect(await resolveSessionPath("   ", dir, dir)).toEqual({ type: "not_found", arg: "   " });
    // "midtoken" appears after a second underscore inside the id, not as the id prefix
    expect(await resolveSessionPath("midtoken", dir, dir)).toEqual({ type: "not_found", arg: "midtoken" });
    // True prefix matches
    expect(await resolveSessionPath("alpha", dir, dir)).toEqual({
      type: "local",
      path: join(dir, "2026-12-20T00-00-00-000Z_alpha_midtoken.jsonl"),
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("replaceResumeCommandPi respects word boundaries and replaces all occurrences", () => {
  expect(replaceResumeCommandPi("api --session abc")).toBe("api --session abc");
  expect(replaceResumeCommandPi("Run pi --session abc or pi --session def")).toBe(
    "Run tsci agent --session abc or tsci agent --session def",
  );
});

test("resolveDefaultModelArg falls back to gateway default for blank strings", () => {
  expect(resolveDefaultModelArg("")).toBe(TSCIRCUIT_AI_GATEWAY_MODEL_REF);
  expect(resolveDefaultModelArg("   ")).toBe(TSCIRCUIT_AI_GATEWAY_MODEL_REF);
  expect(resolveDefaultModelArg("  openai/gpt-5  ")).toBe("openai/gpt-5");
});

test("SandboxFiles rejects path traversal outside sandboxDir", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "tsci-agent-sandbox-guard-cwd-"));
  const agentDir = await mkdtemp(join(tmpdir(), "tsci-agent-sandbox-guard-agent-"));
  const fakeLlmApi = await startFakeLlmApiServer();
  const previousAgentDir = process.env.PI_CODING_AGENT_DIR;
  const previousOffline = process.env.PI_OFFLINE;
  const previousSkipVersionCheck = process.env.PI_SKIP_VERSION_CHECK;
  const previousTelemetry = process.env.PI_TELEMETRY;

  try {
    await writeTestModelsJson(agentDir, fakeLlmApi.url);
    process.env.PI_CODING_AGENT_DIR = agentDir;
    process.env.PI_OFFLINE = "1";
    process.env.PI_SKIP_VERSION_CHECK = "1";
    process.env.PI_TELEMETRY = "0";

    await writeFile(join(cwd, "index.circuit.tsx"), `export default function Circuit() {\n  return <board width={10} height={10} />\n}\n`);

    await using result = await runPromptInSandbox(
      "Review this tscircuit project. First inspect the current directory with a tool and base your response only on those files.",
      {
        dir: cwd,
        piArgs: ["--model", "fake/fake-model"],
      },
    );

    expect(() => result.files.path("../escape.txt")).toThrow();
    expect(() => result.files.path("/etc/hosts")).toThrow();
    expect(result.files.path("index.circuit.tsx")).toBe(join(result.sandboxDir, "index.circuit.tsx"));
  } finally {
    if (previousAgentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
    else process.env.PI_CODING_AGENT_DIR = previousAgentDir;
    if (previousOffline === undefined) delete process.env.PI_OFFLINE;
    else process.env.PI_OFFLINE = previousOffline;
    if (previousSkipVersionCheck === undefined) delete process.env.PI_SKIP_VERSION_CHECK;
    else process.env.PI_SKIP_VERSION_CHECK = previousSkipVersionCheck;
    if (previousTelemetry === undefined) delete process.env.PI_TELEMETRY;
    else process.env.PI_TELEMETRY = previousTelemetry;
    await fakeLlmApi.stop();
    await rm(cwd, { recursive: true, force: true });
    await rm(agentDir, { recursive: true, force: true });
  }
}, 60_000);
