import { readFileSync, writeFileSync } from "node:fs";
const path = name => new URL(name, import.meta.url);
const read = name => readFileSync(path(name), "utf8");
const example = name => JSON.stringify(JSON.parse(read(name))).replaceAll("<","\\u003c");
const parts = {
  CORE: read("delta.mjs").replace(/^export /gm,""),
  SAMPLES: "const sampleA = " + example("before.json") + ", sampleB = " + example("after.json") + ";",
  APP: read("viewer.js")
};
const html = read("review.html.in").replace(/\/\* (CORE|SAMPLES|APP) \*\//g, (_,key)=>parts[key]);
if (process.argv.includes("--check")) {
  if (html !== read("review.html")) throw new Error("Run node build.mjs to regenerate review.html");
} else writeFileSync(path("review.html"), html);
