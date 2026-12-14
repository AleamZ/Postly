import { db, encrypt, decrypt, requireThat, httpsUrl } from "./db.js";
import { providers } from "./providers.js";
import { z } from "zod";
db.exec(
  "CREATE TABLE IF NOT EXISTS oauth_config(provider TEXT PRIMARY KEY, value BLOB)",
);
export function clientConfig(provider) {
  requireThat(Object.hasOwn(providers, provider), "Nền tảng không hợp lệ.");
  const prefix = providers[provider].prefix;
  const env = (key) => process.env[prefix + "_" + key]?.trim() || "";
  const row = db
    .prepare("SELECT value FROM oauth_config WHERE provider=?")
    .get(provider);
  if (row) return decrypt(row.value);
  return {
    id: env("APP_ID"),
    appSecret: env("APP_SECRET"),
    configId: env("CONFIG_ID"),
    redirect: env("REDIRECT_URI"),
  };
}
export function callback(origin, provider) {
  return origin + "/oauth/callback/" + provider;
}
export function configList(origin) {
  const list = {};
  for (const [key, spec] of Object.entries(providers)) {
    const { id, appSecret, configId, redirect } = clientConfig(key);
    const local = callback(origin, key);
    list[key] = {
      platforms: spec.platforms,
      id,
      configId,
      redirect: redirect || local,
      local,
      ready: !!(id && appSecret),
    };
  }
  return list;
}
export function configure(body, origin) {
  const { provider, id, appSecret, configId, redirect } = z
    .object({
      provider: z.enum(Object.keys(providers)),
      id: z.string().trim().min(1).max(512),
      appSecret: z.string().trim().max(4096).default(""),
      configId: z.string().trim().regex(/^\d*$/).max(100).default(""),
      redirect: z.string().trim().max(510).default(""),
    })
    .parse(body);
  const old = clientConfig(provider);
  const secret = appSecret || (old.id === id ? old.appSecret : "");
  requireThat(secret, "Nhập khóa bí mật của ứng dụng.");
  const external = redirect && redirect !== callback(origin, provider);
  if (external) {
    requireThat(
      httpsUrl.safeParse(redirect).success && !/[?#]/.test(redirect),
      "URL chuyển tiếp cần dùng HTTPS, không có tham số hay đoạn neo.",
    );
  }
  db.prepare("INSERT OR REPLACE INTO oauth_config VALUES(?,?)").run(
    provider,
    encrypt({
      id,
      appSecret: secret,
      configId,
      redirect: external ? redirect : "",
    }),
  );
}
