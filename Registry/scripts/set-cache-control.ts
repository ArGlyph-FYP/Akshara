// One-off: sets Cache-Control on scans uploaded before the app did it on upload, so browsers keep a scan
// they downloaded instead of fetching it again from Storage (less Storage download, faster pages).
//   npm run cache-headers:prod             (add -- --dry to only count)
import { arg, bucket, target } from "./admin-app";

const CACHE_CONTROL = "private, max-age=86400, immutable"; // same as app/admin/dataset/upload-actions.ts

async function main() {
  const dry = arg("dry") === "true";
  const [files] = await bucket.getFiles({ prefix: "scans/" });
  const todo = files.filter((f) => f.metadata.cacheControl !== CACHE_CONTROL);
  console.log(`${target()}: ${files.length} files under scans/, ${todo.length} without the cache header`);
  if (dry) return;
  let done = 0;
  for (let i = 0; i < todo.length; i += 20) {
    await Promise.all(todo.slice(i, i + 20).map((f) => f.setMetadata({ cacheControl: CACHE_CONTROL })));
    done += Math.min(20, todo.length - i);
    process.stdout.write(`\r${done}/${todo.length}`);
  }
  console.log(`\n✓ Cache-Control set on ${done} files`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
