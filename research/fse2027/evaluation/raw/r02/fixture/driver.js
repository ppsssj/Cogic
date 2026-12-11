import { run } from "./src/app.js";
import { samples } from "./src/probe.js";
await run();
console.log(JSON.stringify(samples));
