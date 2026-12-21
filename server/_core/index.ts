import "dotenv/config";
import express from "express";
import { securityHeaders } from "./securityHeaders";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerDemoLogin } from "./demoLogin";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { assertProductionConfig } from "./env";
import { serveStatic, setupVite } from "./vite";

function isPortAvailable(port: number, host?: string): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    // Check the same address we'll listen on: a port taken on 127.0.0.1 can
    // still look free when tested on all addresses.
    server.listen({ port, host }, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000, host?: string): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port, host)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  assertProductionConfig();
  const app = express();
  // Railway (and most PaaS) terminate TLS at one proxy hop; trust it so
  // req.protocol / secure cookies reflect the original https request.
  app.set("trust proxy", 1);
  const server = createServer(app);
  app.disable("x-powered-by");
  app.use(securityHeaders(process.env.NODE_ENV === "production"));
  // Image uploads arrive as base64 in JSON (5 MB file -> ~7 MB body). Every
  // other request is small, so it gets a tight limit.
  app.use("/api/trpc/assets.upload", express.json({ limit: "8mb" }));
  app.use(express.json({ limit: "200kb" }));
  registerStorageProxy(app);
  // Local demo only (DEMO_LOGIN=1, never in production); must come before OAuth.
  registerDemoLogin(app);
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000", 10);
  let port = preferredPort;
  if (process.env.NODE_ENV === "production") {
    // The platform routes traffic to PORT exactly; never pick another port.
    if (!Number.isInteger(preferredPort) || preferredPort <= 0) {
      throw new Error("PORT must be a positive integer");
    }
  } else {
    port = await findAvailablePort(preferredPort, process.env.HOST?.trim() || undefined);
    if (port !== preferredPort) {
      console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
    }
  }

  // HOST=127.0.0.1 keeps a local demo reachable from this computer only.
  const host = process.env.HOST?.trim();
  const onListening = () => console.log(`Server listening on port ${port}${host ? ` (${host})` : ""}`);
  if (host) server.listen(port, host, onListening);
  else server.listen(port, onListening);
}

startServer().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
