# SIP.ONE.FIVE MCP

I order a cold brew and a cortado at coffee shops around Nashville and score each drink out of ten. I built [SIP.ONE.FIVE](https://siponefive.com/) to keep track of my favorites. Now you can ask an AI assistant which ones are worth the drive.

**[Website guide](https://siponefive.com/mcp)** · **[Connect your assistant](#connect-your-assistant)** · **[Run the demo](#run-the-demo)** · **[How it works](#how-it-works)**

![The demo ranks Nashville cold brews, finds Living Waters Coffee Bar at 9.2 out of 10 and follows the link to the original review.](assets/cold-brew-demo.gif)

[Read the featured review](https://siponefive.com/#shop-living-waters-coffee-bar-chijnxed4t5pzigrk7vg5lrsu2c) · [View the demo code](demo.mjs)

## Connect your assistant

Add `siponefive` as a remote [Model Context Protocol](https://modelcontextprotocol.io/) server using **Streamable HTTP**. No account or API key required.

```text
https://siponefive.com/mcp
```

If your assistant can add connectors through chat, try this prompt.

> Add a remote MCP server called siponefive at https://siponefive.com/mcp using Streamable HTTP with no authentication. List the available tools.

**[Codex CLI](https://developers.openai.com/codex/mcp/)**

```sh
codex mcp add siponefive --url https://siponefive.com/mcp
```

**[Claude Code](https://code.claude.com/docs/en/mcp)**

```sh
claude mcp add --transport http siponefive https://siponefive.com/mcp
```

Once you see four tools, try asking one of these questions.

> Which three shops in Franklin would Matt recommend for cold brew? Include the review links.

> Compare the cold brew and cortado scores at Sump Coffee. How much did they change between visits?

> I’m at the Ryman Auditorium in Nashville. Where’s the closest cortado? Would I get a better one if I went up to a mile farther?

## Run the demo

With Node.js 22 or later, you can try the live server without an AI client or any npm packages.

```sh
git clone https://github.com/iamdatamatt/siponefive-mcp.git
cd siponefive-mcp
node demo.mjs
```

The demo discovers the tools, ranks three cold brews and fetches the winning shop’s review. Follow the printed link to see the original visit. Try `node demo.mjs cortado` or `node demo.mjs overall` to change the ranking.

## How it works

![An MCP client calls four tools on the SIP.ONE.FIVE Cloudflare Worker. The tools read the cached public directory, backed by Cloudflare D1, and return scores and review links.](assets/worker-architecture.svg)

The server runs inside the same Cloudflare Worker as the website. The tools read the [public directory](https://siponefive.com/map.json) through an internal request. When I publish a review, it appears in both places after the cache refreshes. This repo contains the client and guide. The server code lives with the website.

### How assistants find the server

Run `node demo.mjs --discover` to follow the discovery path before ranking cold brews. Try `node demo.mjs --discover cortado` for cortados.

1. The website advertises its [AI Catalog](https://siponefive.com/.well-known/ai-catalog.json) in the HTTP `Link` header and an HTML `<link rel="ai-catalog">`. The demo starts at the well-known catalog URL.
2. The catalog points to the [MCP Server Card](https://siponefive.com/mcp/server-card), which identifies the Streamable HTTP endpoint.
3. The demo checks the endpoint, compares the card with the live server’s name and version, then calls `tools/list` to see what it can do.

The server identifies itself as `com.siponefive/coffee`. The shorter `siponefive` is the name you give the connection in your assistant. Discovery support varies by client. You can always [add the URL directly](#connect-your-assistant) in a client that supports remote MCP servers.

### Four read-only tools

| Tool                 | Inputs                                                                                | Result                                                    |
| -------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `get_top_rated`      | Optional `drink`, `area`, `limit`                                                     | Highest-rated shops for the selected drink                |
| `find_nearby_coffee` | `latitude`, `longitude`. Optional `drink`, `radiusMiles`, `sortBy`, `limit`, `offset` | One result per shop, using its nearest branch             |
| `search_shops`       | `query`. Optional `area`, `limit`                                                     | Partial shop, branch or address matches, ignoring accents |
| `get_review`         | Exact `id` from another result                                                        | Branches, directions and dated scores, newest visit first |

- **Drink** defaults to `overall`. Choose `coldBrew` or `cortado` for a single drink.
- **Area** accepts `Nashville`, `Franklin` or `Murfreesboro`. Omit it to search all three.
- **Lists** return up to five shops by default, with a maximum of ten. Nearby searches default to a 15-mile radius and accept up to 50 miles.

### When is a better cup worth the drive?

That’s up to you. Tell your assistant whether you’re in a hurry or happy to go a little farther. SIP.ONE.FIVE returns my scores and the straight-line distance to each shop’s nearest branch. Distance never changes a score.

For example, here’s how an assistant can find the highest-rated cortados within two miles of a point in downtown Nashville.

```json
{
  "latitude": 36.16,
  "longitude": -86.78,
  "radiusMiles": 2,
  "drink": "cortado",
  "sortBy": "rating",
  "limit": 3
}
```

Use `"sortBy": "distance"` (the default) for the closest shops. If two shops tie, the other measure breaks the tie. To compare convenience and quality, your assistant can run both searches.

Each nearby response includes `results`, the total number of matching shops (`total`) and `nextOffset`. To fetch the next page, repeat the same search with `offset` set to that number. Stop when `nextOffset` is `null`.

### How the ratings work

Each visit counts equally toward the overall score. If I only tried one drink, the other gets no score and stays out of that drink’s rankings. Branches share a shop’s ratings, even if I’ve only visited one. Check the map link for current hours and travel time.

### Location and privacy

For a named place, your assistant needs a reliable location source. It should clarify ambiguous names and ask before sending coordinates to SIP.ONE.FIVE. If it can’t look up a place, you can supply a map pin or coordinates. The server uses them for that request without saving them or caching the answer. An approximate starting point works. For a recommendation without coordinates, ask for a ranking by area.

<details>
<summary>Troubleshooting</summary>

- **HTTP 405** can occur when a client requests a standalone event stream. Use Streamable HTTP with POST requests. Opening the URL in a browser shows the setup guide.
- **HTTP 429** means you reached the rate limit. Wait a minute before trying again.
- **No matches** can mean I haven’t reviewed that drink nearby yet. Try a larger radius or an overall ranking.

</details>

## License

The [Node.js demo](demo.mjs) is available under the MIT License. The license text is in the source file. The documentation, artwork and demo recording are outside its scope.
