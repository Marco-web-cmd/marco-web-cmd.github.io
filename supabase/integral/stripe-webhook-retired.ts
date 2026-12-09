// BatiPilot Integral: retired legacy endpoint. Never mutates billing state.
// Production webhook: billing-integral-webhook (signature verified there).
Deno.serve((_req: Request) =>
  Response.json({ error: "Ancien webhook désactivé", replacement: "billing-integral-webhook" }, {
    status: 410,
    headers: { "Cache-Control": "no-store" },
  })
);
