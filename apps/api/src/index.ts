import { createApp } from "./app.js";
import { runMigrations } from "./db/migrate.js";
import { port } from "./env.js";
import { warmEmbedder } from "./ingest/embed.js";
import { failInterruptedJobs } from "./ingest/indexer.js";

await runMigrations();
await failInterruptedJobs();

createApp().listen(port, () => {
  console.log(`api listening on http://localhost:${port}`);
});

warmEmbedder()
  .then(() => console.log("embedding model ready"))
  .catch((err) => console.error("embedding model failed to load", err));
