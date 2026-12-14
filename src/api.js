export async function api(route, data) {
  const response = await fetch(
    "/api/" + route,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const body = await response.json();
  if (!response.ok) throw Error(body.error || "Lỗi kết nối");
  return body;
}
