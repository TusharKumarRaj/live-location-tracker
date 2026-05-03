import JWT from "jsonwebtoken";
import jose from "node-jose";

const OIDC_ISSUER = process.env.OIDC_ISSUER || "http://localhost:8000";

let cachedPublicKey = null;

export async function fetchJWKS() {
  try {
    const res = await fetch(`${OIDC_ISSUER}/.well-known/jwks.json`);
    const jwks = await res.json();
    const keyStore = await jose.JWK.asKeyStore(jwks);
    const key = keyStore.all()[0];
    cachedPublicKey = key.toPEM();
    console.log("JWKS public key fetched and cached");
  } catch (err) {
    console.error("Failed to fetch JWKS:", err.message);
  }
}

export function verifyToken(token) {
  if (!cachedPublicKey) return null;
  try {
    return JWT.verify(token, cachedPublicKey, { algorithms: ["RS256"] });
  } catch {
    return null;
  }
}

export function startJWKSRefresh() {
  const retryInterval = setInterval(async () => {
    await fetchJWKS();
    if (cachedPublicKey) clearInterval(retryInterval);
  }, 30000);
}
