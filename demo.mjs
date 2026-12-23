// A small Streamable HTTP client for SIP.ONE.FIVE's stateless JSON responses.
const endpoint = "https://siponefive.com/mcp";
const drinks = new Map([
  ["coldBrew", "Cold brew"],
  ["cortado", "Cortado"],
  ["overall", "Overall"],
]);
const drink = process.argv[2] ?? "coldBrew";
if (!drinks.has(drink)) {
  console.error("Usage: node demo.mjs [coldBrew|cortado|overall]");
  process.exit(1);
}

let version = "2025-11-25";
let nextId = 1;

async function rpc(method, params, notification = false) {
  const id = notification ? undefined : nextId++;
  const response = await fetch(endpoint, {
    method: "POST",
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

async function main() {
  const hello = await rpc("initialize", {
    protocolVersion: version,
    capabilities: {},
    clientInfo: { name: "siponefive-demo", version: "1.0.0" },
  });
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
