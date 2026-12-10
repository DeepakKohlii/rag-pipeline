import { createApp } from "./app.js";
import { runMigrations } from "./db/migrate.js";
import { port } from "./env.js";

await runMigrations();

createApp().listen(port, () => {
  console.log(`api listening on http://localhost:${port}`);
});
