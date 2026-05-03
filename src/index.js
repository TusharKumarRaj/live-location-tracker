import http from "node:http";
import path from "node:path";
import "dotenv/config";

import express from "express";
import { Server } from "socket.io";

import { initSocketService } from "./services/socket.services.js";
import { fetchJWKS, verifyToken, startJWKSRefresh } from "./services/auth.services.js";

const OIDC_ISSUER = process.env.OIDC_ISSUER || "http://localhost:8000";
const OIDC_CLIENT_ID = process.env.OIDC_CLIENT_ID;
const OIDC_CLIENT_SECRET = process.env.OIDC_CLIENT_SECRET;

async function main() {
  const PORT = process.env.PORT ?? 9000;

  const app = express();
  const server = http.createServer(app);
  const io = new Server();

  app.use(express.json());

  app.use(express.static(path.resolve("./public")));
  
  app.get("/health", (req, res) => res.json({ healthy: true }));

  await fetchJWKS();
  startJWKSRefresh();

  app.get("/auth/callback", async (req, res) => {
    const { code } = req.query;

    if (!code) {
      return res.status(400).send("Missing authorization code.");
    }

    try {
      const tokenRes = await fetch(`${OIDC_ISSUER}/o/token-info`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          client_secret: OIDC_CLIENT_SECRET,
        }),
      });

      const tokenData = await tokenRes.json();

      if (!tokenRes.ok || !tokenData.token) {
        return res.status(401).send("Failed to exchange authorization code.");
      }

      res.type("html").send(`
<!DOCTYPE html>
<html>
<head><title>Signing in</title></head>
<body>
    <p>Signing you in...</p>
    <script>
        localStorage.setItem('auth_token', '${tokenData.token}');
        window.location.href = '/';
    </script>
</body>
</html>
      `);
    } catch (err) {
      console.error("Token exchange error:", err);
      res.status(500).send("Authentication failed.");
    }
  });

  app.get("/auth/me", (req, res) => {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const token = authHeader.slice(7);
    const claims = verifyToken(token);

    if (!claims) {
      return res.status(401).json({ message: "Invalid or expired token" });
    }

    res.json({
      name: claims.name || claims.given_name || "User",
      email: claims.email,
    });
  });

  app.get("/auth/config", (req, res) => {
    res.json({
      authorizeUrl: `${OIDC_ISSUER}/o/authenticate?client_id=${OIDC_CLIENT_ID}`,
    });
  });

  io.attach(server);
  await initSocketService(io);

  server.listen(PORT, () =>
    console.log(`Server running on http://localhost:${PORT}`),
  );
}

main();
