import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.post("/api/mercadopago/webhook", async (req, res) => {
    const webhookSecret = process.env.MP_WEBHOOK_SECRET;
    if (webhookSecret) {
      const signature = String(req.header("x-signature") || "");
      const requestId = String(req.header("x-request-id") || "");
      const dataId = String(req.query["data.id"] || req.body?.data?.id || "");
      const parts = Object.fromEntries(signature.split(",").map(part => {
        const [key, ...value] = part.trim().split("=");
        return [key, value.join("=")];
      }));
      const manifest = `id:${dataId};request-id:${requestId};ts:${parts.ts};`;
      const expected = crypto.createHmac("sha256", webhookSecret).update(manifest).digest("hex");
      if (!parts.v1 || !crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected))) {
        return res.sendStatus(401);
      }
    }
    console.log("Airbnb Pay webhook received", { type: req.query.type || req.body?.type, dataId: req.query["data.id"] || req.body?.data?.id });
    return res.sendStatus(200);
  });
  app.post("/api/checkout", async (req, res) => {
    const { checkIn, checkOut, guests, total } = req.body ?? {};
    const accessToken = process.env.MP_ACCESS_TOKEN;
    if (!accessToken) return res.status(503).json({ error: "Pagamento indisponível: configure MP_ACCESS_TOKEN no servidor." });
    try {
      const origin = process.env.PUBLIC_APP_URL || `${req.protocol}://${req.get("host")}`;
      const isLocalOrigin = /localhost|127\.0\.0\.1|0\.0\.0\.0/.test(origin);
      const preference = {
        items: [{ title: "Reserva Airbnb", quantity: 1, currency_id: "BRL", unit_price: Number(total) || 0 }],
        payer: {
          name: "Hóspede Airbnb",
          email: "hospede@exemplo.com",
          identification: { type: "CPF", number: "19119119100" },
          phone: { area_code: "11", number: "999999999" },
          address: { zip_code: "11730000", street_name: "Rua João Lourenço", street_number: "150" },
        },
        payment_methods: {
          excluded_payment_types: [{ id: "ticket" }, { id: "atm" }],
          excluded_payment_methods: [],
          installments: 12,
          default_payment_method_id: undefined,
        },
        ...(isLocalOrigin ? {} : {
          back_urls: { success: `${origin}/?payment=success`, failure: `${origin}/?payment=failure`, pending: `${origin}/?payment=pending` },
          auto_return: "approved",
          notification_url: `${origin}/api/mercadopago/webhook`,
        }),
        metadata: { checkIn, checkOut, guests },
      };
      const mpResponse = await fetch("https://api.mercadopago.com/checkout/preferences", { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify(preference) });
      const mpResponseText = await mpResponse.text();
      console.log("Mercado Pago response:", mpResponse.status, mpResponseText);
      if (!mpResponse.ok) {
        console.error("Airbnb Pay preference rejected", mpResponse.status, mpResponseText.slice(0, 500));
        return res.status(502).json({ error: "Pagamento recusado", mp_status: mpResponse.status, detail: mpResponseText.slice(0, 500) });
      }
      const data = JSON.parse(mpResponseText) as { init_point?: string; sandbox_init_point?: string };
      const initPoint = data.init_point ?? data.sandbox_init_point;
      console.log("Checkout init_point:", initPoint);
      return res.json({ init_point: initPoint });
    } catch (error) {
      console.error("Checkout error", error);
      return res.status(500).json({ error: "Não foi possível criar o checkout" });
    }
  });
  registerOAuthRoutes(app);
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server); else serveStatic(app);
  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
