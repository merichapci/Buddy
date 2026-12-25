// Shared-token login for a private, single-user BUDDY deployment.
const KEY = "buddy-server-token";
export function getServerToken(ask = false) {
  let token = localStorage.getItem(KEY) || "";
  if (!token && ask) {
    token = (prompt("Enter your private BUDDY access token (the BUDDY_TOKEN value you set in Railway):") || "").trim();
    if (token) localStorage.setItem(KEY, token);
  }
  return token;
}
export function authHeaders(extra = {}) {
  const token = getServerToken(false);
  return token ? { ...extra, "X-Buddy-Token": token } : { ...extra };
}
