// SPDX-License-Identifier: MIT
// A small Streamable HTTP client for SIP.ONE.FIVE's stateless JSON responses.
const site = "https://siponefive.com";
const endpoint = site + "/mcp";
const drinks = new Map([
  ["coldBrew", "Cold brew"],
  ["cortado", "Cortado"],
  ["overall", "Overall"],
]);
const args = process.argv.slice(2);
const discover = args[0] === "--discover";
if (discover) args.shift();
const drink = args[0] ?? "coldBrew";
if (args.length > 1 || !drinks.has(drink)) {
  console.error("Usage: node demo.mjs [--discover] [coldBrew|cortado|overall]");
  process.exit(1);
}

let version = "2025-11-25";
let nextId = 1;

async function rpc(method, params, notification = false) {
  const id = notification ? undefined : nextId++;
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(method === "initialize" ? {} : { "MCP-Protocol-Version": version }),
    },
    body: JSON.stringify({ jsonrpc: "2.0", method, params, id }),
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 429)
    throw new Error("Rate limited. Try again in a minute.");
  if (!response.ok)
    throw new Error(method + " returned HTTP " + response.status);
  if (notification) return;
  const reply = await response.json();
  if (reply.id !== id || reply.error || reply.result?.isError) {
    throw new Error(method + " failed. Try again later.");
  }
  return reply.result;
}

async function call(name, args) {
  const result = await rpc("tools/call", { name, arguments: args });
  return result.structuredContent.results;
}

function score(value) {
  return value === null ? "unrated" : value.toFixed(1);
}

// Keep control characters from remote text out of terminal output.
const print = (line) => console.log(line.replace(/[\p{Cc}\p{Cf}]/gu, ""));

async function metadata(url, type) {
  const response = await fetch(url, {
    headers: { Accept: type },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(url + " returned HTTP " + response.status);
  if (response.headers.get("content-type")?.split(";")[0] !== type)
    throw new Error("Unexpected document type at " + url);
  return response.json();
}

// This demo only follows SIP.ONE.FIVE's own public discovery chain.
async function discoverServer() {
  const catalogUrl = site + "/.well-known/ai-catalog.json";
  const catalog = await metadata(catalogUrl, "application/ai-catalog+json");
  print("AI Catalog " + catalog.specVersion + "  ·  " + catalogUrl);
  const entry = catalog.entries.find(
    (item) =>
      item.type === "application/mcp-server-card+json" &&
      item.identifier === "urn:air:siponefive.com:coffee:mcp",
  );
  if (entry?.url !== endpoint + "/server-card")
    throw new Error("Expected the SIP.ONE.FIVE server card in the catalog.");
  const card = await metadata(entry.url, entry.type);
  print("Server card  ·  " + entry.url);
  const remote = card.remotes.find((item) => item.type === "streamable-http");
  if (remote?.url !== endpoint)
    throw new Error("Unexpected Streamable HTTP endpoint.");
  return card;
}

async function main() {
  const card = discover ? await discoverServer() : null;
  const hello = await rpc("initialize", {
    protocolVersion: version,
    capabilities: {},
    clientInfo: { name: "siponefive-demo", version: "1.0.0" },
  });
  if (card) {
    const { name, version: serverVersion } = hello.serverInfo;
    if (card.name !== name || card.version !== serverVersion)
      throw new Error(
        "Server identity changed. Try again after the cache refreshes.",
      );
    print(name + "  ·  " + serverVersion);
  }
  version = hello.protocolVersion;
  await rpc("notifications/initialized", {}, true);
  const { tools } = await rpc("tools/list", {});
  print(`${endpoint}  ·  ${tools.length} tools`);
  print(tools.map((tool) => tool.name).join("  "));

  const shops = await call("get_top_rated", { drink, limit: 3 });
  if (!shops.length) return print("No rated shops for this drink yet.");
  print("");
  print(drinks.get(drink) + "  /  Nashville area");
  for (const [i, shop] of shops.entries()) {
    print(
      `0${i + 1}   ${score(shop[drink])}   ${shop.name.padEnd(30)} ${shop.area}`,
    );
  }

  const [top] = await call("get_review", { id: shops[0].id });
  if (!top) return print("The top review changed. Run again to refresh.");
  print("");
  print(`${top.name}  ·  ${top.address}`);
  print(
    `Overall ${score(top.overall)}   Cold brew ${score(top.coldBrew)}   Cortado ${score(top.cortado)}`,
  );
  print(
    `Last visit ${top.lastVisit}  ·  ${top.visits.length} visit${top.visits.length === 1 ? "" : "s"}`,
  );
  print(top.reviewUrl);
}

main().catch((error) => {
  console.error("Demo failed.", error.message);
  process.exitCode = 1;
});

/*
MIT License

Copyright (c) 2026 Matt Trombley

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
