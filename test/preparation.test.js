import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { once } from "node:events";

test("preparation survives a disconnect and serves retries and ranges from one file", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "adlp-prep-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const binary = path.join(root, "fake-downloader");
  await fs.writeFile(binary, `#!/bin/sh
echo run >> "$APPDATA_DIR/runs"
while [ "$1" != -o ]; do shift || exit 1; done
sleep 1
printf abcdef > "$2"
`, { mode: 0o700 });
  Object.assign(process.env, {
    APPDATA_DIR: root, TEMP_DIR: root, YTDLP_BINARY: binary, BASE_URL: "",
    AUTH_USERNAME: "", AUTH_PASSWORD: "", ALLOW_PRIVATE_URLS: "true"
  });
  const { app, resolveEntryPlan } = await import("../server.js");
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const { item } = resolveEntryPlan({
    title: "clip", webpage_url: "https://youtu.be/JUCP4Y_ukec",
    formats: [{ format_id: "18", url: "https://example.org/video.mp4",
      ext: "mp4", acodec: "aac", vcodec: "h264" }]
  }, "video", 1);
  assert.equal(item.requiresPreparation, true);
  const url = "http://127.0.0.1:" + server.address().port + item.downloadUrl;
  const poll = () => fetch(url + "&prepare=1");
  assert.equal((await poll()).status, 202);
  await assert.rejects(fetch(url, { signal: AbortSignal.timeout(100) }), { name: "TimeoutError" });
  assert.equal(await (await fetch(url)).text(), "abcdef");
  assert.deepEqual(await (await poll()).json(), { status: "ready" });
  const retry = await fetch(url, { headers: { Range: "bytes=2-4" } });
  assert.equal(retry.status, 206);
  assert.equal(await retry.text(), "cde");
  assert.equal(await fs.readFile(path.join(root, "runs"), "utf8"), "run\n");
});
