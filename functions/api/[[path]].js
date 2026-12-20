const COOKIE_NAME = "__Host-admin_session";
const SESSION_SECONDS = 30 * 60;
const ATTACHMENT_BUCKET = "report-attachments";
const MAX_ATTACHMENT_COUNT = 3;
const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;
const MAX_ATTACHMENT_TOTAL_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_URL_LENGTH = 500;

const ATTACHMENT_FORMATS = [
  {
    type: "image/jpeg",
    extension: "jpg",
    matches: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  {
    type: "image/png",
    extension: "png",
    matches: (bytes) =>
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a,
  },
  {
    type: "image/webp",
    extension: "webp",
    matches: (bytes) =>
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50,
  },
  {
    type: "application/pdf",
    extension: "pdf",
    matches: (bytes) =>
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d,
  },
  {
    type: "video/mp4",
    extension: "mp4",
    matches: (bytes) =>
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70,
  },
  {
    type: "video/webm",
    extension: "webm",
    matches: (bytes) =>
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3,
  },
];

function parseVideoLink(value, parentDomain) {
  const rawUrl = typeof value === "string" ? value.trim() : "";
  if (!rawUrl) return null;
  if (rawUrl.length > MAX_VIDEO_URL_LENGTH) return false;

  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port
  ) {
    return false;
  }

  const hostname = url.hostname.toLowerCase();
  let embedUrl;

  if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(hostname)) {
    let videoId = null;
    if (url.pathname === "/watch") {
      videoId = url.searchParams.get("v");
    } else {
      videoId = url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/)?.[1];
    }

    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return false;
    embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}`;
  } else if (["youtu.be", "www.youtu.be"].includes(hostname)) {
    const videoId = url.pathname.split("/").filter(Boolean)[0];
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return false;
    embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}`;
  } else if (["medal.tv", "www.medal.tv"].includes(hostname)) {
    const clipId =
      url.pathname.match(/^\/games\/[^/]+\/clips\/([A-Za-z0-9_-]{6,80})(?:\/|$)/)?.[1] ||
      url.pathname.match(/^\/clip\/([A-Za-z0-9_-]{6,80})(?:\/|$)/)?.[1];
    if (!clipId) return false;
    embedUrl = `https://medal.tv/clip/${clipId}`;
  } else if (["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(hostname)) {
    const videoId = url.pathname.match(/^\/@[^/]+\/video\/(\d{10,25})\/?$/)?.[1];
    if (!videoId) return false;
    embedUrl = `https://www.tiktok.com/player/v1/${videoId}`;
  } else if (["twitch.tv", "www.twitch.tv", "clips.twitch.tv"].includes(hostname)) {
    const clipId = hostname === "clips.twitch.tv"
      ? url.pathname.match(/^\/([A-Za-z0-9_-]{3,100})\/?$/)?.[1]
      : url.pathname.match(/^\/[^/]+\/clip\/([A-Za-z0-9_-]{3,100})\/?$/)?.[1];
    const videoId = hostname !== "clips.twitch.tv"
      ? url.pathname.match(/^\/videos\/(\d{1,20})\/?$/)?.[1]
      : null;

    if ((!clipId && !videoId) || !parentDomain) return false;
    const playerUrl = new URL(
      clipId ? "https://clips.twitch.tv/embed" : "https://player.twitch.tv/"
    );
    if (clipId) playerUrl.searchParams.set("clip", clipId);
    if (videoId) playerUrl.searchParams.set("video", `v${videoId}`);
    playerUrl.searchParams.set("parent", parentDomain);
    embedUrl = playerUrl.toString();
  } else if (["vimeo.com", "www.vimeo.com"].includes(hostname)) {
    const videoId = url.pathname.match(/^\/(?:video\/)?(\d{5,15})\/?$/)?.[1];
    if (!videoId) return false;
    embedUrl = `https://player.vimeo.com/video/${videoId}`;
  } else if (["streamable.com", "www.streamable.com"].includes(hostname)) {
    const videoId = url.pathname.match(/^\/(?:e\/)?([A-Za-z0-9]{4,20})\/?$/)?.[1];
    if (!videoId) return false;
    embedUrl = `https://streamable.com/e/${videoId}`;
  } else if (["instagram.com", "www.instagram.com", "m.instagram.com"].includes(hostname)) {
    const videoId = url.pathname.match(/^\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]{5,30})\/?$/)?.[1];
    if (!videoId) return false;
    const mediaPath = url.pathname.split("/").filter(Boolean)[0] === "p" ? "p" : "reel";
    embedUrl = `https://www.instagram.com/${mediaPath}/${videoId}/embed`;
  } else if (["dailymotion.com", "www.dailymotion.com", "dai.ly"].includes(hostname)) {
    const videoId = hostname === "dai.ly"
      ? url.pathname.match(/^\/([A-Za-z0-9]{5,20})\/?$/)?.[1]
      : url.pathname.match(/^\/video\/([A-Za-z0-9]{5,20})(?:_[^/]+)?\/?$/)?.[1];
    if (!videoId) return false;
    embedUrl = `https://www.dailymotion.com/embed/video/${videoId}`;
  } else if (["rumble.com", "www.rumble.com"].includes(hostname)) {
    const videoId = url.pathname.match(/^\/(v[A-Za-z0-9]+)(?:-[^/]+)?\.html$/)?.[1];
    if (!videoId) return false;
    embedUrl = `https://rumble.com/embed/${videoId}/`;
  } else if (["facebook.com", "www.facebook.com", "m.facebook.com", "fb.watch"].includes(hostname)) {
    const isVideoPage =
      hostname === "fb.watch" ||
      /^\/(?:watch|videos|reel|reels)(?:\/|$)/.test(url.pathname) ||
      url.searchParams.has("v");
    if (!isVideoPage) return false;
    embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url.toString())}&show_text=false`;
  } else {
    return false;
  }

  url.hash = "";
  return { url: url.toString(), embedUrl };
}

class SupabaseError extends Error {
  constructor(status, path) {
    super("Supabase request failed");
    this.status = status;
    this.path = path;
  }
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function base64UrlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);

  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function base64UrlDecode(value) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);

  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeText(value) {
  return base64UrlEncode(new TextEncoder().encode(value));
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signText(secret, value) {
  const key = await hmacKey(secret);

  return new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(value)
    )
  );
}

async function passwordMatches(input, expected, secret) {
  const [inputDigest, expectedDigest] = await Promise.all([
    signText(secret, `password:${input}`),
    signText(secret, `password:${expected}`),
  ]);

  if (inputDigest.length !== expectedDigest.length) return false;

  let difference = 0;
  for (let i = 0; i < inputDigest.length; i++) {
    difference |= inputDigest[i] ^ expectedDigest[i];
  }

  return difference === 0;
}

async function makeIpKey(request, secret) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = await signText(secret, `login-ip:${ip}`);

  return base64UrlEncode(digest);
}

function getCookie(request, name) {
  const prefix = `${name}=`;
  const cookies = request.headers.get("Cookie") || "";
  const cookie = cookies
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  return cookie ? cookie.slice(prefix.length) : null;
}

async function makeSession(secret) {
  const payload = encodeText(JSON.stringify({
    exp: Date.now() + SESSION_SECONDS * 1000,
  }));

  const signature = base64UrlEncode(await signText(secret, payload));

  return `${payload}.${signature}`;
}

async function validSession(request, secret) {
  const token = getCookie(request, COOKIE_NAME);
  if (!token || !secret) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;

  try {
    const key = await hmacKey(secret);
    const signatureIsValid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlDecode(parts[1]),
      new TextEncoder().encode(parts[0])
    );

    if (!signatureIsValid) return false;

    const payload = JSON.parse(
      new TextDecoder().decode(base64UrlDecode(parts[0]))
    );

    return Number.isFinite(payload.exp) && payload.exp > Date.now();
  } catch {
    return false;
  }
}

function sameOrigin(request) {
  return request.headers.get("Origin") === new URL(request.url).origin;
}

function supabaseUrl(env, path) {
  return `${env.SUPABASE_URL.replace(/\/+$/, "")}${path}`;
}

async function supabase(env, path, options = {}) {
  const response = await fetch(supabaseUrl(env, path), {
    ...options,
    headers: {
      apikey: env.SUPABASE_SECRET_KEY,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    console.error("Supabase request failed:", response.status, path);
    throw new SupabaseError(response.status, path);
  }

  // Supabase kann bei einer erfolgreichen Anfrage einen leeren Antworttext
  // zurückgeben, zum Beispiel bei Prefer: return=minimal.
  const text = await response.text();

  if (!text.trim()) {
    return null;
  }

  return JSON.parse(text);
}

async function rpc(env, functionName, key) {
  return supabase(env, `/rest/v1/rpc/${functionName}`, {
    method: "POST",
    body: JSON.stringify({ p_key: key }),
  });
}

function sessionCookie(value, maxAge) {
  return [
    `${COOKIE_NAME}=${value}`,
    "Path=/",
    "Secure",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAge}`,
  ].join("; ");
}

async function handleLogin(request, env) {
  if (!sameOrigin(request)) {
    return json({ error: "Anfrage abgelehnt." }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Ungültige Anfrage." }, 400);
  }

  if (typeof body.password !== "string" || body.password.length > 200) {
    return json({ error: "Ungültige Anfrage." }, 400);
  }

  const ipKey = await makeIpKey(request, env.SESSION_SECRET);
  const lockState = await rpc(env, "check_admin_lock", ipKey);

  if (lockState.locked) {
    return json(
      { error: "Zu viele Versuche. Bitte warte und versuche es später erneut." },
      429,
      { "Retry-After": String(lockState.wait_seconds) }
    );
  }

  const matches = await passwordMatches(
    body.password,
    env.ADMIN_PASSWORD,
    env.SESSION_SECRET
  );

  if (!matches) {
    const failureState = await rpc(env, "record_admin_failure", ipKey);

    if (failureState.locked) {
      return json(
        { error: "Zu viele Versuche. Bitte warte und versuche es später erneut." },
        429,
        { "Retry-After": String(failureState.wait_seconds) }
      );
    }

    return json({ error: "Passwort stimmt nicht." }, 401);
  }

  await rpc(env, "reset_admin_failures", ipKey);

  const token = await makeSession(env.SESSION_SECRET);

  return json(
    { ok: true },
    200,
    { "Set-Cookie": sessionCookie(token, SESSION_SECONDS) }
  );
}

async function handleSession(request, env) {
  if (!(await validSession(request, env.SESSION_SECRET))) {
    return json({ authenticated: false }, 401);
  }

  return json({ authenticated: true });
}

async function handleLogout(request) {
  if (!sameOrigin(request)) {
    return json({ error: "Anfrage abgelehnt." }, 403);
  }

  return json(
    { ok: true },
    200,
    { "Set-Cookie": sessionCookie("", 0) }
  );
}

async function handleCreateReport(request, env) {
  if (!sameOrigin(request)) {
    return json({ error: "Anfrage abgelehnt." }, 403);
  }

  let body;
  let files = [];
  try {
    if (request.headers.get("Content-Type")?.includes("multipart/form-data")) {
      const formData = await request.formData();
      body = {
        target_username: formData.get("target_username"),
        reason: formData.get("reason"),
        details: formData.get("details"),
        video_url: formData.get("video_url"),
      };
      const attachmentEntries = formData.getAll("attachments");

      if (attachmentEntries.some((entry) => typeof entry === "string")) {
        return json({ error: "Ungültiger Dateianhang." }, 400);
      }

      files = attachmentEntries.filter((file) => file.size > 0);
    } else if (request.headers.get("Content-Type")?.includes("application/json")) {
      body = await request.json();
    } else {
      return json({ error: "Ungültige Anfrage." }, 400);
    }
  } catch {
    return json({ error: "Ungültige Anfrage." }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "Ungültige Anfrage." }, 400);
  }

  const targetUsername =
    typeof body.target_username === "string"
      ? body.target_username.trim()
      : "";

  const reason =
    typeof body.reason === "string"
      ? body.reason
      : "";

  const details =
    typeof body.details === "string"
      ? body.details.trim()
      : "";

  const allowedReasons = new Set([
    "belastigung",
    "cheats",
    "andere-regel",
  ]);

  if (targetUsername.length < 3 || targetUsername.length > 50) {
    return json({ error: "Bitte prüfe den Roblox-Spielernamen." }, 400);
  }

  if (!allowedReasons.has(reason)) {
    return json({ error: "Bitte wähle einen Meldegrund aus." }, 400);
  }

  if (details.length < 10 || details.length > 1000) {
    return json(
      { error: "Die Beschreibung muss 10 bis 1000 Zeichen lang sein." },
      400
    );
  }

  if (body.video_url !== undefined && body.video_url !== null && typeof body.video_url !== "string") {
    return json({ error: "Bitte gib einen gültigen Link von einer unterstützten Video-Plattform ein." }, 400);
  }

  const videoLink = parseVideoLink(body.video_url, new URL(request.url).hostname);
  if (videoLink === false) {
    return json(
      { error: "Bitte gib einen gültigen Link von einer unterstützten Video-Plattform ein." },
      400
    );
  }

  if (files.length > MAX_ATTACHMENT_COUNT) {
    return json(
      { error: `Du kannst höchstens ${MAX_ATTACHMENT_COUNT} Dateien anhängen.` },
      400
    );
  }

  if (files.some((file) => file.size > MAX_ATTACHMENT_SIZE)) {
    return json({ error: "Eine Datei darf höchstens 10 MB groß sein." }, 400);
  }

  if (files.reduce((total, file) => total + file.size, 0) > MAX_ATTACHMENT_TOTAL_SIZE) {
    return json(
      { error: "Die Dateien dürfen zusammen höchstens 10 MB groß sein." },
      400
    );
  }

  const reportId = crypto.randomUUID();
  const uploadedObjects = [];
  const attachments = [];
  const validatedFiles = [];

  for (const file of files) {
    const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const format = ATTACHMENT_FORMATS.find((candidate) =>
      candidate.matches(signature)
    );

    if (!format || (file.type && file.type !== format.type)) {
      return json(
        { error: `Der Dateityp von „${file.name}“ wird nicht unterstützt.` },
        400
      );
    }

    validatedFiles.push({ file, format });
  }

  if (
    !videoLink &&
    !validatedFiles.some(({ format }) => format.type.startsWith("video/"))
  ) {
    return json(
      { error: "Zum Absenden brauchst du mindestens ein Video oder einen Video-Link. Ein Bild allein reicht nicht als Beweis." },
      400
    );
  }

  try {
    for (const [index, { file, format }] of validatedFiles.entries()) {
      const path = `${reportId}/${index}.${format.extension}`;
      const encodedPath = path.split("/").map(encodeURIComponent).join("/");
      const content = await file.arrayBuffer();

      await supabase(env, `/storage/v1/object/${ATTACHMENT_BUCKET}/${encodedPath}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
          "Content-Type": format.type,
          "x-upsert": "false",
        },
        body: content,
      });

      uploadedObjects.push(path);
      attachments.push({
        path,
        name: file.name.replace(/[\u0000-\u001f\u007f/\\]/g, "_").slice(0, 100) || "Anhang",
        type: format.type,
      });
    }

    await supabase(env, "/rest/v1/reports", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        id: reportId,
        target_username: targetUsername,
        reason,
        details,
        attachments,
        video_url: videoLink?.url || null,
        status: "pending",
      }),
    });
  } catch (error) {
    if (uploadedObjects.length) {
      try {
        await supabase(env, `/storage/v1/object/${ATTACHMENT_BUCKET}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` },
          body: JSON.stringify({ prefixes: uploadedObjects }),
        });
      } catch (cleanupError) {
        console.error("Could not remove orphaned report attachments:", cleanupError);
      }
    }

    throw error;
  }

  return json({ ok: true });
}

async function signedAttachmentUrl(env, path) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const result = await supabase(
    env,
    `/storage/v1/object/sign/${ATTACHMENT_BUCKET}/${encodedPath}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` },
      body: JSON.stringify({ expiresIn: 600 }),
    }
  );
  const signedPath = result?.signedURL;

  if (typeof signedPath !== "string" || !signedPath.startsWith("/")) {
    throw new Error("Supabase returned an invalid attachment URL.");
  }

  return `${env.SUPABASE_URL.replace(/\/+$/, "")}/storage/v1${signedPath}`;
}

async function handleAdminReports(request, env) {
  if (!(await validSession(request, env.SESSION_SECRET))) {
    return json({ error: "Bitte zuerst anmelden." }, 401);
  }

  const query =
    "?select=id,target_username,reason,details,attachments,video_url,created_at" +
    "&status=eq.pending&order=created_at.desc&limit=100";

  const reports = await supabase(env, `/rest/v1/reports${query}`);

  const reportsWithSignedAttachments = await Promise.all(
    reports.map(async (report) => {
      const videoLink = parseVideoLink(report.video_url, new URL(request.url).hostname);
      return {
        ...report,
        video_url: videoLink && videoLink.url,
        video_preview_url: videoLink && videoLink.embedUrl,
        attachments: await Promise.all(
          (Array.isArray(report.attachments) ? report.attachments : []).map(
            async (attachment) => ({
              name: attachment.name,
              type: attachment.type,
              url: await signedAttachmentUrl(env, attachment.path),
            })
          )
        ),
      };
    })
  );

  return json({ reports: reportsWithSignedAttachments });
}

async function handleDecision(request, env) {
  if (!sameOrigin(request)) {
    return json({ error: "Anfrage abgelehnt." }, 403);
  }

  if (!(await validSession(request, env.SESSION_SECRET))) {
    return json({ error: "Bitte zuerst anmelden." }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Ungültige Anfrage." }, 400);
  }

  const validId =
    typeof body.id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.id);

  if (!validId || !["accepted", "rejected"].includes(body.status)) {
    return json({ error: "Ungültige Entscheidung." }, 400);
  }

  const moderatorNote =
    typeof body.moderator_note === "string"
      ? body.moderator_note.trim().slice(0, 500)
      : "";

  const path =
    `/rest/v1/reports?id=eq.${encodeURIComponent(body.id)}` +
    "&status=eq.pending";

  const updated = await supabase(env, path, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      status: body.status,
      moderator_note: moderatorNote || null,
      decided_at: new Date().toISOString(),
    }),
  });

  if (!Array.isArray(updated) || updated.length === 0) {
    return json(
      { error: "Meldung nicht gefunden oder bereits entschieden." },
      404
    );
  }

  return json({ ok: true });
}

export async function onRequest(context) {
  const { request, env } = context;
  const path = new URL(request.url).pathname;
  const method = request.method.toUpperCase();

  if (
    !env.ADMIN_PASSWORD ||
    !env.SESSION_SECRET ||
    !env.SUPABASE_URL ||
    !env.SUPABASE_SECRET_KEY
  ) {
    return json({ error: "Dev-Secrets fehlen in Cloudflare." }, 500);
  }

  try {
    if (path === "/api/login" && method === "POST") {
      return await handleLogin(request, env);
    }

    if (path === "/api/session" && method === "GET") {
      return await handleSession(request, env);
    }

    if (path === "/api/logout" && method === "POST") {
      return await handleLogout(request);
    }

    if (path === "/api/reports" && method === "POST") {
      return await handleCreateReport(request, env);
    }

    if (path === "/api/admin/reports" && method === "GET") {
      return await handleAdminReports(request, env);
    }

    if (path === "/api/admin/decision" && method === "POST") {
      return await handleDecision(request, env);
    }

    return json({ error: "API-Adresse nicht gefunden." }, 404);
  } catch (error) {
    if (error instanceof SupabaseError) {
      return json(
        {
          error: `Supabase-Fehler: HTTP ${error.status} bei ${error.path}`,
        },
        500
      );
    }

    console.error("API request failed:", error);

    return json(
      { error: "Serverfehler in der API. Prüfe die Cloudflare-Logs." },
      500
    );
  }
}
