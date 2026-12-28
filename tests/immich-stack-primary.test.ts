import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { updateStackPrimary } from "../src/lib/immich";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

// A documentation address: it is neither loopback nor private, so the fetch guard lets it through.
const BASE = "http://203.0.113.7:2283";
const STACK = "11111111-1111-4111-8111-111111111111";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const URL_STACK = `${BASE}/api/stacks/${STACK}`;
const BODY = JSON.stringify({ primaryAssetId: B });

function record(status: (method: string) => number) {
  const calls: unknown[][] = [];
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push([method, String(input), init?.body]);
    const code = status(method);
    if (code !== 200) return Response.json({ message: "no" }, { status: code });
    return Response.json({ id: STACK, primaryAssetId: B, assets: [{ id: A, originalPath: "/a.jpg" }, { id: B, originalPath: "/b.jpg" }] });
  }) as typeof fetch;
  return calls;
}

test("updateStackPrimary sets the cover with PATCH", async () => {
  const calls = record(() => 200);
  const stack = await updateStackPrimary(BASE, "key", STACK, B);
  assert.equal(stack?.primaryAssetId, B);
  assert.deepEqual(calls, [["PATCH", URL_STACK, BODY]]);
});

test("updateStackPrimary falls back to PUT on an Immich without the PATCH route", async () => {
  const calls = record((method) => (method === "PATCH" ? 404 : 200));
  const stack = await updateStackPrimary(BASE, "key", STACK, B);
  assert.equal(stack?.primaryAssetId, B);
  assert.deepEqual(calls, [
    ["PATCH", URL_STACK, BODY],
    ["PUT", URL_STACK, BODY],
  ]);
});

test("updateStackPrimary reports other errors without trying PUT", async () => {
  const calls = record(() => 400);
  await assert.rejects(updateStackPrimary(BASE, "key", STACK, B), /stack primary failed \(400\)/);
  assert.deepEqual(calls, [["PATCH", URL_STACK, BODY]]);
});
