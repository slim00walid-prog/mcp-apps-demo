#!/usr/bin/env node
// MCP Apps pattern demo: a search-rooms tool whose result renders as an
// interactive widget inside the agent (ui:// HTML resource), with strict
// separation between model-visible structuredContent and display-only
// _meta widgetData.
import express from "express";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WIDGET_HTML = readFileSync(path.join(__dirname, "widget.html"), "utf8");
const WIDGET_URI = "ui://demo-hotel/rooms.html";

// Fake inventory — generic demo data, deterministic per (checkIn, nights).
const ROOMS = [
  { id: "std", name: "Standard Queen", base: 120, cancellation: "Free until 24h before check-in" },
  { id: "dlx", name: "Deluxe King", base: 185, cancellation: "Free until 48h before check-in" },
  { id: "ste", name: "Skyline Suite", base: 320, cancellation: "Non-refundable" },
];
// Display-only payload: never enters the model's context window.
const WIDGET_DATA = {
  emoji: { std: "🛏️", dlx: "🌇", ste: "✨" },
  blurbs: {
    std: "22 m² · city view · rain shower",
    dlx: "31 m² · corner view · bathtub + shower",
    ste: "58 m² · top floor · terrace & espresso bar",
  },
};

function buildServer() {
  const server = new McpServer({ name: "mcp-apps-demo", version: "0.1.0" });

  // The UI itself is an MCP resource: hosts fetch it once and sandbox it.
  server.resource("room-picker-ui", WIDGET_URI, { mimeType: "text/html" }, async () => ({
    contents: [{ uri: WIDGET_URI, mimeType: "text/html", text: WIDGET_HTML }],
  }));

  server.tool(
    "search-rooms",
    "Search available rooms at the Demo Hotel. Returns offers and renders an interactive room-picker widget.",
    {
      checkIn: z.string().describe("Check-in date, YYYY-MM-DD"),
      nights: z.number().int().min(1).max(30).default(1),
      guests: z.number().int().min(1).max(4).default(2),
    },
    {
      readOnlyHint: true,
      idempotentHint: true,
      openWorldHint: false,
      // Both host conventions, side by side — the widget handles either:
      "openai/outputTemplate": WIDGET_URI, // OpenAI Apps host
      ui: { resourceUri: WIDGET_URI },     // MCP Apps host
    },
    async ({ checkIn, nights, guests }) => {
      const offers = ROOMS.map((r) => ({
        id: r.id,
        name: r.name,
        price: r.base + (guests > 2 ? 25 : 0),
        currency: "EUR",
        cancellation: r.cancellation,
      }));
      return {
        // The model reasons over THIS — prices, policies, ids:
        structuredContent: { checkIn, nights, guests, offers },
        content: [
          {
            type: "text",
            text:
              `${offers.length} rooms available from ${offers[0].price} EUR/night ` +
              `(check-in ${checkIn}, ${nights} night(s), ${guests} guest(s)).`,
          },
        ],
        // The widget renders THIS — emoji, marketing blurbs. Zero model tokens:
        _meta: {
          widgetData: WIDGET_DATA,
          ui: { resourceUri: WIDGET_URI },
          "openai/outputTemplate": WIDGET_URI,
        },
      };
    }
  );

  return server;
}

const app = express();
app.use(express.json());

app.post("/mcp", async (req, res) => {
  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

// Standalone preview of the widget (same file the resource serves):
app.get("/widget", (_req, res) => res.type("html").send(WIDGET_HTML));
app.get("/health", (_req, res) => res.json({ status: "ok", mcp: "POST /mcp", widget: "GET /widget" }));

const port = process.env.PORT || 3040;
app.listen(port, () =>
  console.log(`mcp-apps-demo: MCP at POST :${port}/mcp · widget preview at GET :${port}/widget`)
);
