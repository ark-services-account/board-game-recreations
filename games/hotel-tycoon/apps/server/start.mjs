import {readFileSync,existsSync} from "node:fs";
const data = new URL("../../web/dist/edition/data.json",import.meta.url);
if (existsSync(data)) globalThis.hotelEdition=JSON.parse(readFileSync(data,"utf8"));
else if(process.env.REQUIRE_EDITION==="1") throw new Error("Missing edition/data.json");
await import("./dist/index.js");
