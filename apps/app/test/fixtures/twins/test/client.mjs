export function browserClient(origin) {
  let cookie;
  return async (url, options = {}) => {
    if (new URL(url).origin !== origin) throw new Error("Unexpected emulator origin");
    const headers = new Headers(options.headers);
    if (cookie) headers.set("Cookie", cookie);
    const response = await fetch(url, { ...options, redirect: "manual", headers });
    const next = response.headers.get("set-cookie");
    if (next) cookie = next.split(";")[0];
    return response;
  };
}

export function sitePost(visit, origin, name) {
  return (path, data = {}) => visit(`${origin}/api/${name}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(data),
  });
}
