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

// Validação de CPF (algoritmo módulo 11)
function isValidCPF(cpf: string): boolean {
  if (cpf.length !== 11) return false;
  if (/^(\d)\1+$/.test(cpf)) return false; // Todos dígitos iguais

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(cpf[i]) * (10 - i);
  }
  let digit1 = (sum * 10) % 11;
  if (digit1 === 10) digit1 = 0;
  if (digit1 !== parseInt(cpf[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(cpf[i]) * (11 - i);
  }
  let digit2 = (sum * 10) % 11;
  if (digit2 === 10) digit2 = 0;
  if (digit2 !== parseInt(cpf[10])) return false;

  return true;
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  // Debug: consultar status de pagamento pelo ID
  app.get("/api/mercadopago/payment/:id", async (req, res) => {
    const accessToken = process.env.MP_ACCESS_TOKEN;
    if (!accessToken) return res.status(503).json({ error: "MP_ACCESS_TOKEN não configurado" });
    try {
      const response = await fetch(`https://api.mercadopago.com/v1/payments/${req.params.id}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const data = await response.json();
      return res.json(data);
    } catch (error) {
      return res.status(500).json({ error: "Erro ao consultar pagamento" });
    }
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
    const webhookType = req.query.type || req.body?.type;
    const dataId = req.query["data.id"] || req.body?.data?.id;
    console.log("🔔 Airbnb Pay webhook received", {
      type: webhookType,
      dataId,
      query: req.query,
      body: req.body,
      headers: { "x-signature": req.header("x-signature"), "x-request-id": req.header("x-request-id") }
    });

    // Se for notificação de pagamento, buscar detalhes
    if ((webhookType === "payment" || webhookType === "merchant_order") && dataId) {
      try {
        const accessToken = process.env.MP_ACCESS_TOKEN;
        if (accessToken) {
          const paymentResponse = await fetch(`https://api.mercadopago.com/v1/payments/${dataId}`, {
            headers: { Authorization: `Bearer ${accessToken}` }
          });
          const paymentData = await paymentResponse.json();
          console.log("💰 Payment details:", JSON.stringify(paymentData, null, 2));
        }
      } catch (e) {
        console.error("Erro ao buscar detalhes do pagamento:", e);
      }
    }
    return res.sendStatus(200);
  });
  app.post("/api/checkout", async (req, res) => {
    const { checkIn, checkOut, guests, total, payer } = req.body ?? {};
    const accessToken = process.env.MP_ACCESS_TOKEN;
    if (!accessToken) return res.status(503).json({ error: "Pagamento indisponível: configure MP_ACCESS_TOKEN no servidor." });

    // Aviso se estiver usando token de sandbox (TEST-...) - PIX não funciona bem no sandbox
    const isSandbox = accessToken.startsWith("TEST-") || accessToken.startsWith("APP_USR-") === false;
    if (isSandbox) {
      console.warn("⚠️ ATENÇÃO: Token de sandbox detectado. PIX pode não funcionar no sandbox do Mercado Pago. Use token de produção (APP_USR-...)");
    }

    try {
      const origin = process.env.PUBLIC_APP_URL || `${req.protocol}://${req.get("host")}`;
      const isLocalOrigin = /localhost|127\.0\.0\.1|0\.0\.0\.0/.test(origin);

      // Validação básica dos dados do pagador (obrigatórios para PIX)
      if (!payer?.name || !payer?.email || !payer?.cpf || !payer?.phone) {
        return res.status(400).json({ error: "Dados do hóspede obrigatórios: nome, e-mail, CPF e telefone" });
      }

      const cpfClean = payer.cpf.replace(/\D/g, "");
      const phoneClean = payer.phone.replace(/\D/g, "");
      const zipClean = payer.zipCode?.replace(/\D/g, "") || "";

      // Validações de formato
      if (cpfClean.length !== 11) {
        return res.status(400).json({ error: "CPF inválido: deve ter 11 dígitos", field: "cpf" });
      }
      // Validação do algoritmo do CPF (mod 11)
      if (!isValidCPF(cpfClean)) {
        return res.status(400).json({ error: "CPF inválido: número não passa na validação", field: "cpf" });
      }
      if (phoneClean.length < 10) {
        return res.status(400).json({ error: "Telefone inválido: deve ter DDD + número (ex: 11999999999)", field: "phone" });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payer.email)) {
        return res.status(400).json({ error: "E-mail inválido", field: "email" });
      }

      const preference = {
        items: [{ title: "Reserva Airbnb", quantity: 1, currency_id: "BRL", unit_price: Number(total) || 0 }],
        payer: {
          name: payer.name,
          email: payer.email,
          identification: { type: "CPF", number: cpfClean },
          phone: { area_code: phoneClean.slice(0, 2) || "11", number: phoneClean.slice(2) || "999999999" },
          address: {
            zip_code: zipClean || "11730000",
            street_name: payer.street || "Rua João Lourenço",
            street_number: payer.number || "150",
          },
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
        let mpError = "Pagamento recusado pelo Mercado Pago";
        try {
          const errData = JSON.parse(mpResponseText);
          if (errData.message) mpError = errData.message;
          if (errData.cause && errData.cause.length > 0) {
            mpError += " - " + errData.cause.map((c: any) => c.description || c.code).join(", ");
          }
        } catch {}
        return res.status(502).json({
          error: mpError,
          mp_status: mpResponse.status,
          detail: mpResponseText.slice(0, 500),
          is_sandbox_token: isSandbox
        });
      }
      const data = JSON.parse(mpResponseText) as { init_point?: string; sandbox_init_point?: string };
      const initPoint = data.init_point ?? data.sandbox_init_point;
      console.log("Checkout init_point:", initPoint);
      return res.json({ init_point: initPoint, is_sandbox_token: isSandbox });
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
