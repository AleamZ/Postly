import { createHash } from "node:crypto";
import { requireThat, secret, updateGrant } from "./db.js";

export const providers = {
  instagram: {
    platforms: ["Instagram"],
    prefix: "INSTAGRAM",
    authorize: "https://www.instagram.com/oauth/authorize",
    token: "https://api.instagram.com/oauth/access_token",
    scope: "instagram_business_basic,instagram_business_content_publish",
  },
  google: {
    platforms: ["YouTube"],
    prefix: "GOOGLE",
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "https://www.googleapis.com/auth/youtube.force-ssl",
  },
  meta: {
    platforms: ["Facebook", "Instagram"],
    prefix: "META",
    authorize:
      "https://www.facebook.com/" +
      (process.env.META_VERSION || "v27.0") +
      "/dialog/oauth",
    token:
      "https://graph.facebook.com/" +
      (process.env.META_VERSION || "v27.0") +
      "/oauth/access_token",
  },
  zalo: {
    platforms: ["Zalo OA"],
    prefix: "ZALO",
    authorize: "https://oauth.zaloapp.com/v4/oa/permission",
    token: "https://oauth.zaloapp.com/v4/oa/access_token",
  },
  tiktok: {
    platforms: ["TikTok"],
    prefix: "TIKTOK",
    authorize: "https://www.tiktok.com/v2/auth/authorize/",
    token: "https://open.tiktokapis.com/v2/oauth/token/",
    scope: "user.info.basic,video.upload",
  },
  threads: {
    platforms: ["Threads"],
    prefix: "THREADS",
    authorize: "https://threads.com/oauth/authorize",
    token: "https://graph.threads.com/oauth/access_token",
    scope: "threads_basic,threads_content_publish",
  },
  linkedin: {
    platforms: ["LinkedIn"],
    prefix: "LINKEDIN",
    authorize: "https://www.linkedin.com/oauth/v2/authorization",
    token: "https://www.linkedin.com/oauth/v2/accessToken",
    scope: "openid profile w_member_social",
  },
  x: {
    platforms: ["X"],
    prefix: "X",
    authorize: "https://x.com/i/oauth2/authorize",
    token: "https://api.x.com/2/oauth2/token",
    scope: "tweet.read tweet.write users.read media.write offline.access",
  },
};
const graph =
  "https://graph.facebook.com/" + (process.env.META_VERSION || "v27.0") + "/";
const threads = "https://graph.threads.com/";
const instagram = "https://graph.instagram.com/";
const query = (url, args) => url + "?" + new URLSearchParams(args);
export function authorize({ provider, platform, config, verifier, state }) {
  const { id, redirect, configId } = config;
  const spec = providers[provider];
  const args = { redirect_uri: redirect, state };
  const code_challenge = createHash("sha256")
    .update(verifier)
    .digest("base64url");
  if (provider === "zalo")
    return query(spec.authorize, { ...args, app_id: id, code_challenge });
  args.response_type = "code";
  args[provider === "tiktok" ? "client_key" : "client_id"] = id;
  if (provider === "meta") {
    if (configId) args.config_id = configId;
    else
      args.scope =
        platform === "Instagram"
          ? "pages_show_list,pages_read_engagement,instagram_basic,instagram_content_publish"
          : "pages_show_list,pages_read_engagement,pages_manage_posts";
  } else args.scope = spec.scope;
  if (provider === "x")
    Object.assign(args, { code_challenge, code_challenge_method: "S256" });
  if (provider === "google")
    Object.assign(args, {
      code_challenge,
      code_challenge_method: "S256",
      access_type: "offline",
      prompt: "consent select_account",
    });
  return query(spec.authorize, args);
}
export async function json(
  request,
  url,
  options = {},
  label = "Không thể kết nối với nền tảng",
) {
  let res, data;
  try {
    res = await request(url, {
      ...options,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) data = await res.json();
  } catch {
    throw Error(label + ". Kiểm tra kết nối mạng và thử lại.");
  }
  requireThat(
    res.ok && data && (!data.error || data.error.code === "ok"),
    label +
      " (HTTP " +
      res.status +
      "). Kiểm tra cấu hình ứng dụng và quyền đã cấp.",
  );
  return data;
}
export const bearer = (token) => ({ Authorization: "Bearer " + token });
const form = (args, headers = {}) => ({
  method: "POST",
  headers,
  body: new URLSearchParams(args),
});
const tokenError = "Không lấy được quyền truy cập";
function grant(data, refresh) {
  requireThat(
    typeof data.access_token === "string" && data.access_token.length > 0,
    tokenError,
  );
  const lifetime = Number(data.expires_in);
  return {
    token: data.access_token,
    refresh: data.refresh_token || refresh,
    expiresAt: lifetime > 0 ? Date.now() + lifetime * 1000 : null,
  };
}
async function exchange(
  { provider, config, verifier },
  request,
  { code, refresh },
) {
  const { id, appSecret, redirect } = config;
  const endpoint = providers[provider].token;
  const call = (url, options) => json(request, url, options, tokenError);
  const args = refresh
    ? { grant_type: "refresh_token", refresh_token: refresh }
    : { grant_type: "authorization_code", code, redirect_uri: redirect };
  if (provider === "zalo") {
    delete args.redirect_uri;
    if (!refresh) args.code_verifier = verifier;
    const response = await call(
      endpoint,
      form({ ...args, app_id: id }, { secret_key: appSecret }),
    );
    requireThat(response.refresh_token, "Zalo OA chưa cấp quyền gia hạn.");
    return grant(response);
  }
  if (provider === "x") {
    if (!refresh) args.code_verifier = verifier;
    const basic = Buffer.from(id + ":" + appSecret).toString("base64");
    return grant(
      await call(endpoint, form(args, { Authorization: "Basic " + basic })),
      refresh,
    );
  }
  if (provider === "tiktok")
    return grant(
      await call(
        endpoint,
        form({ ...args, client_key: id, client_secret: appSecret }),
      ),
      refresh,
    );
  const client = { client_id: id, client_secret: appSecret };
  if (provider === "instagram") {
    const body = new FormData();
    for (const [k, v] of Object.entries({ ...client, ...args }))
      body.append(k, v);
    const short = grant(await call(endpoint, { method: "POST", body }));
    return grant(
      await call(
        query(instagram + "access_token", {
          grant_type: "ig_exchange_token",
          client_secret: appSecret,
          access_token: short.token,
        }),
      ),
    );
  }
  if (provider === "google") {
    if (!refresh) args.code_verifier = verifier;
    return grant(await call(endpoint, form({ ...client, ...args })), refresh);
  }
  if (provider === "meta") {
    const short = grant(
      await call(query(endpoint, { ...client, code, redirect_uri: redirect })),
    );
    return grant(
      await call(
        query(endpoint, {
          ...client,
          grant_type: "fb_exchange_token",
          fb_exchange_token: short.token,
        }),
      ),
    );
  }
  const short = grant(await call(endpoint, form({ ...client, ...args })));
  if (provider === "threads")
    return grant(
      await call(
        query(threads + "access_token", {
          grant_type: "th_exchange_token",
          client_secret: appSecret,
          access_token: short.token,
        }),
      ),
    );
  return short;
}
export async function profile(provider, token, request = fetch) {
  const get = (url, headers = bearer(token)) =>
    json(request, url, { headers }, "Không đọc được thông tin tài khoản");
  let target, name;
  if (provider === "instagram") {
    const me = await get(
      instagram +
        (process.env.META_VERSION || "v27.0") +
        "/me?fields=id,user_id,username",
    );
    target = me.user_id || me.id;
    name = me.username && "@" + me.username;
  }
  if (provider === "google") {
    const { items } = await get(
      "https://youtube.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
    );
    target = items?.[0]?.id;
    name = items?.[0]?.snippet?.title;
  }
  if (provider === "zalo") {
    const { data } = await get("https://openapi.zalo.me/v2.0/oa/getoa", {
      access_token: token,
    });
    target = data?.oaid;
    name = data?.name;
  } else if (provider === "threads") {
    const me = await get(threads + "v1.0/me?fields=id,username");
    target = me.id;
    name = me.username;
  } else if (provider === "x") {
    const { data } = await get("https://api.x.com/2/users/me");
    target = data?.id;
    name = data?.username;
  } else if (provider === "tiktok") {
    const { data } = await get(
      "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name",
    );
    target = data?.user?.open_id;
    name = data?.user?.display_name;
  } else if (provider === "linkedin") {
    const me = await get("https://api.linkedin.com/v2/userinfo");
    target = me.sub;
    name = me.name;
  }
  requireThat(
    target && typeof name === "string" && name.trim(),
    "Nền tảng chưa trả về tên và mã tài khoản.",
  );
  return {
    target: String(target),
    name: ["threads", "x"].includes(provider) ? "@" + name : name,
  };
}
async function pages(platform, credentials, request) {
  const headers = bearer(credentials.token);
  const isIG = platform === "Instagram";
  const scope = isIG ? "instagram_content_publish" : "pages_manage_posts";
  const perms = await json(request, graph + "me/permissions", { headers });
  requireThat(
    perms.data?.some((p) => p.permission === scope && p.status === "granted"),
    "Chưa cấp quyền " + scope + ". Hãy đăng nhập lại và cấp quyền đăng.",
  );
  const fields = isIG
    ? "id,name,instagram_business_account{id,username}"
    : "id,name,access_token,tasks";
  const choices = new Map();
  let after = "";
  for (let page = 0; page < 25; page++) {
    const url = query(graph + "me/accounts", {
      fields,
      limit: 100,
      ...(after ? { after } : {}),
    });
    const result = await json(
      request,
      url,
      { headers },
      "Không lấy được danh sách Trang",
    );
    for (const item of result.data || []) {
      const account = isIG ? item.instagram_business_account : item;
      if (!account?.id || !/^\d+$/.test(account.id)) continue;
      if (
        !isIG &&
        (!item.access_token ||
          (item.tasks?.length &&
            !item.tasks.some((t) =>
              [
                "CREATE_CONTENT",
                "MANAGE",
                "PROFILE_PLUS_CREATE_CONTENT",
                "PROFILE_PLUS_FULL_CONTROL",
                "PROFILE_PLUS_MANAGE",
              ].includes(t),
            )))
      )
        continue;
      const name =
        isIG && account.username ? "@" + account.username : item.name;
      if (name)
        choices.set(account.id, {
          target: String(account.id),
          name,
          ...(isIG ? credentials : { token: item.access_token }),
        });
    }
    const cursor = result.paging?.cursors?.after;
    if (!result.paging?.next || !cursor || after === cursor) break;
    after = cursor;
  }
  requireThat(
    choices.size,
    isIG
      ? "Không có Instagram chuyên nghiệp liên kết với các Trang đã cấp quyền."
      : "Không có Trang nào được cấp quyền tạo nội dung.",
  );
  return [...choices.values()];
}
export async function discover(flow, code, request = fetch) {
  const { platform, provider, config } = flow;
  const auth = await exchange(flow, request, { code });
  const choices =
    provider === "meta"
      ? await pages(platform, auth, request)
      : [{ ...auth, ...(await profile(provider, auth.token, request)) }];
  return choices.map((c) => ({ ...c, platform, provider, appId: config.id }));
}
const refreshing = new Map();
export async function credentials(id, request = fetch) {
  const current = secret(id);
  const { provider, expiresAt, refresh, token } = current;
  const windowMs = ["threads", "instagram"].includes(provider)
    ? 7 * 86400000
    : 300000;
  if (!provider || !expiresAt || expiresAt > Date.now() + windowMs)
    return current;
  if (refreshing.has(id)) return refreshing.get(id);
  const pending = (async () => {
    let result;
    if (provider === "threads" || provider === "instagram") {
      const ig = provider === "instagram";
      result = grant(
        await json(
          request,
          query((ig ? instagram : threads) + "refresh_access_token", {
            grant_type: ig ? "ig_refresh_token" : "th_refresh_token",
            access_token: token,
          }),
        ),
      );
    } else if (refresh) {
      const { clientConfig } = await import("./oauth-config.js");
      const config = clientConfig(provider);
      requireThat(
        config.id === current.appId,
        "Hãy đăng nhập lại với ứng dụng hiện tại.",
      );
      result = await exchange({ provider, config }, request, { refresh });
    } else {
      requireThat(
        expiresAt > Date.now(),
        "Phiên đã hết hạn. Hãy đăng nhập lại.",
      );
      return current;
    }
    const next = { ...current, ...result };
    updateGrant(id, current, next);
    return next;
  })();
  refreshing.set(id, pending);
  try {
    return await pending;
  } finally {
    refreshing.delete(id);
  }
}
