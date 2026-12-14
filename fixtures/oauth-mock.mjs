// Loaded only by the isolated browser tests. Never pass through to a network.
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  if (u.origin + u.pathname === "https://oauth.zaloapp.com/v4/oa/access_token")
    return Response.json({
      access_token: "zalo-secret",
      refresh_token: "zalo-refresh-secret",
      expires_in: 5000,
    });
  if (u.origin + u.pathname === "https://openapi.zalo.me/v2.0/oa/getoa")
    return Response.json({ data: { oaid: "987654", name: "OA thử nghiệm" } });
  if (u.hostname !== "graph.facebook.com") throw Error("Unexpected hostname");
  if (u.pathname.endsWith("/oauth/access_token"))
    return Response.json({ access_token: "fb-secret-user", expires_in: 5000 });
  if (u.pathname.endsWith("/me/permissions"))
    return Response.json({
      data: [{ permission: "pages_manage_posts", status: "granted" }],
    });
  if (u.pathname.endsWith("/me/accounts"))
    return Response.json({
      data: [
        {
          id: "123456",
          name: "Kênh thử",
          tasks: ["CREATE_CONTENT"],
          access_token: "fb-1-secret",
        },
        {
          id: "789",
          name: "Kênh khác",
          tasks: ["MANAGE"],
          access_token: "fb-2-secret",
        },
      ],
    });
  throw Error("Unexpected request");
};
