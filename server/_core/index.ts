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
  // ---------- Pixou Pay: criar cobrança PIX ----------
  app.post("/api/pixou-pay/charge", async (req, res) => {
    const { checkIn, checkOut, guests, total, payer } = req.body ?? {};
    const secretToken = process.env.PIXOU_PAY_SECRET_TOKEN;
    if (!secretToken) {
      return res.status(503).json({ error: "Pixou Pay não configurado: defina PIXOU_PAY_SECRET_TOKEN no servidor." });
    }

    const baseUrl = (process.env.PIXOU_PAY_BASE_URL || "https://api.pixoupay.com").replace(/\/+$/, "");

    // Validação básica dos dados do pagador (obrigatórios para PIX)
    if (!payer?.name || !payer?.email || !payer?.cpf || !payer?.phone) {
      return res.status(400).json({ error: "Dados do hóspede obrigatórios: nome, e-mail, CPF e telefone" });
    }

    const cpfClean = payer.cpf.replace(/\D/g, "");
    const phoneClean = payer.phone.replace(/\D/g, "");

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

    // Valor em centavos (Pixou trabalha com integer em centavos)
    const amountCents = Math.round(Number(total) * 100);
    if (amountCents < 600) {
      return res.status(400).json({ error: "Valor mínimo para PIX é R$ 6,00" });
    }
    if (amountCents > 300000) {
      return res.status(400).json({ error: "Valor máximo para PIX é R$ 3.000,00" });
    }

    // external_id único por vendedor
    const externalId = `reserva-${checkIn}-${checkOut}-${Date.now()}`;

    // Telefone: Pixou quer 12-13 caracteres apenas números.
    // Se tiver 11 (DDD + número nacional), adiciona código do país 55.
    let phoneFormatted = phoneClean;
    if (phoneFormatted.length === 11) {
      phoneFormatted = `55${phoneFormatted}`;
    }

    const origin = process.env.PUBLIC_APP_URL || `${req.protocol}://${req.get("host")}`;
    const postbackUrl = `${origin}/api/pixou-pay/webhook`;

    try {
      const chargePayload = {
        external_id: externalId,
        payment_method: "pix",
        amount: amountCents,
        buyer: {
          name: payer.name,
          email: payer.email,
          document: cpfClean,
          phone: phoneFormatted,
        },
        product: {
          name: "Reserva de hospedagem",
        },
        postbackUrl,
      };

      const chargeResponse = await fetch(`${baseUrl}/charge`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chargePayload),
      });

      const chargeText = await chargeResponse.text();
      console.log("Pixou Pay charge response:", chargeResponse.status, chargeText);

      if (!chargeResponse.ok) {
        let errorMsg = "Pixou Pay recusou a cobrança";
        try {
          const errData = JSON.parse(chargeText);
          if (errData.error?.message) errorMsg = errData.error.message;
          if (errData.error?.detail) errorMsg += ` - ${errData.error.detail}`;
        } catch {}
        return res.status(502).json({
          error: errorMsg,
          detail: chargeText.slice(0, 500),
        });
      }

      const data = JSON.parse(chargeText);
      const transaction = data.data;

      console.log("Pixou Pay transaction created:", transaction.id, transaction.status);

      return res.json({
        transaction_id: transaction.id,
        external_id: externalId,
        status: transaction.status,
        pix_code: transaction.pix?.code,
        qr_code_base64: transaction.pix?.qrcode_base64,
        total_amount: transaction.total_amount,
        net_amount: transaction.net_amount,
        created_at: transaction.created_at,
      });
    } catch (error) {
      console.error("Pixou Pay charge error", error);
      return res.status(500).json({ error: "Não foi possível criar a cobrança PIX" });
    }
  });

  // ---------- Pixou Pay: consultar transação ----------
  app.get("/api/pixou-pay/transaction", async (req, res) => {
    const { external_id, id } = req.query;
    const secretToken = process.env.PIXOU_PAY_SECRET_TOKEN;
    if (!secretToken) {
      return res.status(503).json({ error: "Pixou Pay não configurado." });
    }

    const baseUrl = (process.env.PIXOU_PAY_BASE_URL || "https://api.pixoupay.com").replace(/\/+$/, "");

    if (!external_id && !id) {
      return res.status(400).json({ error: "Informe external_id ou id da transação" });
    }

    try {
      const query = external_id ? `?external_id=${encodeURIComponent(String(external_id))}` : `?id=${encodeURIComponent(String(id))}`;
      const statusResponse = await fetch(`${baseUrl}/transaction${query}`, {
        headers: {
          Authorization: `Bearer ${secretToken}`,
        },
      });

      const statusText = await statusResponse.text();
      if (!statusResponse.ok) {
        return res.status(statusResponse.status).json({ error: "Erro ao consultar transação na Pixou Pay", detail: statusText.slice(0, 500) });
      }

      const data = JSON.parse(statusText);
      return res.json(data);
    } catch (error) {
      console.error("Pixou Pay transaction query error", error);
      return res.status(500).json({ error: "Não foi possível consultar a transação" });
    }
  });

  // ---------- Pixou Pay: webhook ----------
  app.post("/api/pixou-pay/webhook", async (req, res) => {
    const event = req.body?.event;
    const data = req.body?.data;

    console.log("🔔 Pixou Pay webhook received:", { event, dataId: data?.id, status: data?.status });

    if (event === "transaction.processed" && data?.status === "paid") {
      console.log("✅ Pixou Pay: transação paga confirmada", {
        transactionId: data.id,
        externalId: data.external_id,
        totalAmount: data.total_amount,
        netAmount: data.net_amount,
      });
      // Aqui você pode atualizar seu banco de dados, enviar e-mail de confirmação, etc.
    }

    return res.sendStatus(200);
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
