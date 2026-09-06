import { test } from "node:test";
import assert from "node:assert/strict";
import { openaiChatUrl, ranOutOfRoom, parseFailure } from "./ai-fetch";

test("the openai slot is the real API until OPENAI_BASE_URL says otherwise", () => {
  const original = process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_BASE_URL;
  assert.equal(openaiChatUrl(), "https://api.openai.com/v1/chat/completions");

  process.env.OPENAI_BASE_URL = "http://127.0.0.1:8642/v1/chat/completions";
  assert.equal(openaiChatUrl(), "http://127.0.0.1:8642/v1/chat/completions");

  // Read on every call, so a value that arrives late still counts.
  process.env.OPENAI_BASE_URL = "";
  assert.equal(openaiChatUrl(), "https://api.openai.com/v1/chat/completions");

  if (original === undefined) delete process.env.OPENAI_BASE_URL;
  else process.env.OPENAI_BASE_URL = original;
});

test("a cut off answer is recognised in all 3 provider shapes", () => {
  assert.equal(ranOutOfRoom({ choices: [{ finish_reason: "length" }] }), true);
  assert.equal(ranOutOfRoom({ stop_reason: "max_tokens" }), true);
  assert.equal(ranOutOfRoom({ candidates: [{ finishReason: "MAX_TOKENS" }] }), true);
});

test("a complete answer is not mistaken for a cut off one", () => {
  assert.equal(ranOutOfRoom({ choices: [{ finish_reason: "stop" }] }), false);
  assert.equal(ranOutOfRoom({ stop_reason: "end_turn" }), false);
  assert.equal(ranOutOfRoom({ candidates: [{ finishReason: "STOP" }] }), false);
  assert.equal(ranOutOfRoom({}), false);
  assert.equal(ranOutOfRoom(null), false);
  assert.equal(ranOutOfRoom(undefined), false);
  assert.equal(ranOutOfRoom({ choices: [] }), false);
});

test("the failure names the reason the answer would not parse", () => {
  assert.match(parseFailure({ choices: [{ finish_reason: "length" }] }).message, /stopped before it finished/);
  assert.match(parseFailure({ choices: [{ finish_reason: "stop" }] }).message, /not valid JSON/);
});
