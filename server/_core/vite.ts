import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { brotliCompressSync, createBrotliCompress, createGzip, gzipSync } from "node:zlib";
import { promisify } from "node:util";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";

const stat = promisify(fs.stat);
const readFile = promisify(fs.readFile);

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".txt": "text/plain",
};

/**
 * Serve build output with gzip/brotli compression and immutable cache headers
 * for hashed assets. Much smaller wire payload than plain express.static.
 */
function compressStatic(distPath: string) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const url = req.url.split("?")[0];
    const safePath = path.normalize(url);
    const filePath = path.resolve(distPath, safePath === "/" ? "index.html" : safePath.slice(1));
    if (filePath !== distPath && !filePath.startsWith(distPath + path.sep)) return next();

    let st: fs.Stats;
    try {
      st = await stat(filePath);
    } catch {
      return next();
    }
    if (!st.isFile()) return next();

    const ext = path.extname(filePath).toLowerCase();
    const type = CONTENT_TYPES[ext] || "application/octet-stream";
    const acceptEncoding = (req.headers["accept-encoding"] || "").toString();
    const encoding = acceptEncoding.includes("br") ? "br" : acceptEncoding.includes("gzip") ? "gzip" : null;

    let body: Buffer;
    try {
      body = await readFile(filePath);
    } catch {
      return next();
    }

    if (encoding && body.length > 0) {
      body = encoding === "br" ? brotliCompressSync(body) : gzipSync(body);
    }

    res.set("Content-Type", type);
    res.set("Content-Length", String(body.length));
    if (encoding) {
      res.set("Content-Encoding", encoding);
      res.set("Vary", "Accept-Encoding");
    }
    const immutable = /\/assets\//.test(url) || /\.[0-9a-f]{8}\.(js|css)$/i.test(url);
    res.set("Cache-Control", immutable ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate");
    res.end(body);
  };
}

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    // Keep the file-serving limits of vite.config.ts; only the options above differ here.
    server: { ...viteConfig.server, ...serverOptions },
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  // Build output always lands at dist/public (see vite.config.ts outDir),
  // in development and production alike. Resolve from cwd so it works no matter
  // where the bundled server entry point ends up (e.g. Render's /opt/render/project).
  const distPath = path.resolve(process.cwd(), "dist", "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  app.use(compressStatic(distPath));

  // the app's not-found page keeps a real 404 status for crawlers
  app.get("/404", (_req, res) => {
    res.status(404).sendFile(path.resolve(distPath, "index.html"));
  });

  // fall through to index.html if the file doesn't exist
  app.use("*", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
