import { expect, test } from "bun:test";
import { getTestCli } from "./fixtures/getTestCli";

test("skips tsci login check for unprefixed custom provider models", async () => {
  await using cli = await getTestCli();

  const withoutTsciResult = await cli.do("Say hello from the tscircuit agent.", {
    model: "fake-model",
  });
  expect(withoutTsciResult.exitCode).toBe(0);
}, 30_000);

test("applies --api-key to resolved provider for unprefixed model IDs", async () => {
  await using cli = await getTestCli();

  await cli.auth.writeToken("ambient-token");
  const overrideResult = await cli.do("Say hello from the tscircuit agent.", {
    model: "fake-model",
    args: ["--api-key", "override-token"],
  });
  expect(overrideResult.exitCode).toBe(0);

  const headers = await cli.getLastLlmRequestHeaders();
  expect(headers?.authorization).toBe("Bearer override-token");
}, 30_000);
