"use strict";

const loginForm = document.querySelector("#login-form");
const loginStatus = document.querySelector("#login-status");
const dashboard = document.querySelector("#dashboard");
const dashboardStatus = document.querySelector("#dashboard-status");
const reportsList = document.querySelector("#reports-list");

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));
  return { response, data };
}

function showDashboard(show) {
  dashboard.hidden = !show;
  loginForm.hidden = show;
}

function addText(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.appendChild(element);
  return element;
}

function getAttachmentType(attachment) {
  const allowedTypes = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
    "video/mp4",
    "video/webm",
  ]);
  const storedType = typeof attachment.type === "string"
    ? attachment.type.toLowerCase()
    : "";

  if (allowedTypes.has(storedType)) return storedType;

  const extension = attachment.name?.split(".").pop()?.toLowerCase();
  const typesByExtension = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    pdf: "application/pdf",
    mp4: "video/mp4",
    webm: "video/webm",
  };

  return typesByExtension[extension] || "";
}

function addAttachmentPreview(parent, attachment) {
  const type = getAttachmentType(attachment);

  if (type.startsWith("image/")) {
    const image = document.createElement("img");
    image.className = "attachment-preview";
    image.src = attachment.url;
    image.alt = `Vorschau: ${attachment.name}`;
    image.loading = "lazy";
    parent.appendChild(image);
  } else if (attachment.type?.startsWith("video/")) {
    const video = document.createElement("video");
    video.className = "attachment-preview";
    video.controls = true;
    video.preload = "metadata";

    const source = document.createElement("source");
    source.src = attachment.url;
    source.type = type;
    video.appendChild(source);
    parent.appendChild(video);
  } else if (type === "application/pdf") {
    const preview = document.createElement("iframe");
    preview.className = "attachment-preview pdf-preview";
    preview.src = attachment.url;
    preview.title = `PDF-Vorschau: ${attachment.name}`;
    preview.loading = "lazy";
    parent.appendChild(preview);
  }
}

async function loadReports() {
  dashboardStatus.textContent = "Meldungen werden geladen …";
  reportsList.replaceChildren();

  const { response, data } = await api("/api/admin/reports");

  if (!response.ok) {
    dashboardStatus.textContent = data.error || "Meldungen konnten nicht geladen werden.";
    if (response.status === 401) showDashboard(false);
    return;
  }

  const reports = data.reports || [];
  dashboardStatus.textContent = reports.length
    ? `${reports.length} offene Meldung(en)`
    : "Keine offenen Meldungen.";

  for (const report of reports) {
    const card = document.createElement("article");
    card.className = "report-card";

    addText(card, "h3", report.target_username);
    addText(card, "p", `Grund: ${report.reason}`);
    addText(card, "p", report.details);
    addText(card, "small", `Erstellt: ${new Date(report.created_at).toLocaleString("de-DE")}`);

    if (report.attachments?.length) {
      addText(card, "h4", "Anhänge");
      const attachmentList = document.createElement("ul");

      for (const attachment of report.attachments) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = attachment.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = attachment.name;
        item.appendChild(link);
        addAttachmentPreview(item, attachment);
        attachmentList.appendChild(item);
      }

      card.appendChild(attachmentList);
    }

    if (report.video_preview_url) {
      addText(card, "h4", "Video-Vorschau");
      const videoPreview = document.createElement("iframe");
      videoPreview.className = "video-link-preview";
      videoPreview.src = report.video_preview_url;
      videoPreview.title = "Eingereichtes Video";
      videoPreview.loading = "lazy";
      videoPreview.referrerPolicy = "strict-origin-when-cross-origin";
      videoPreview.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      videoPreview.allowFullscreen = true;
      card.appendChild(videoPreview);

      const originalLink = document.createElement("a");
      originalLink.href = report.video_url;
      originalLink.target = "_blank";
      originalLink.rel = "noopener noreferrer";
      originalLink.textContent = "Video auf der Originalseite öffnen";
      card.appendChild(originalLink);
    }

    const accept = document.createElement("button");
    accept.type = "button";
    accept.textContent = "Annehmen";
    accept.addEventListener("click", () => decide(report.id, "accepted"));

    const reject = document.createElement("button");
    reject.type = "button";
    reject.className = "button-secondary";
    reject.textContent = "Ablehnen";
    reject.addEventListener("click", () => decide(report.id, "rejected"));

    card.append(" ", accept, " ", reject);
    reportsList.appendChild(card);
  }
}

async function decide(id, status) {
  dashboardStatus.textContent = "Entscheidung wird gespeichert …";

  const { response, data } = await api("/api/admin/decision", {
    method: "POST",
    body: JSON.stringify({ id, status }),
  });

  if (!response.ok) {
    dashboardStatus.textContent = data.error || "Entscheidung konnte nicht gespeichert werden.";
    return;
  }

  await loadReports();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginStatus.textContent = "Anmeldung wird geprüft …";

  const password = new FormData(loginForm).get("password");

  try {
    const { response, data } = await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    });

    if (!response.ok) {
      loginStatus.textContent =
        response.status === 429
          ? "Zu viele Versuche. Warte die angezeigte Sperrzeit ab."
          : data.error || "Anmeldung fehlgeschlagen.";
      return;
    }

    loginForm.reset();
    loginStatus.textContent = "";
    showDashboard(true);
    await loadReports();
  } catch {
    loginStatus.textContent = "Verbindung fehlgeschlagen.";
  }
});

document.querySelector("#refresh-button").addEventListener("click", loadReports);

document.querySelector("#logout-button").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" });
  showDashboard(false);
  loginStatus.textContent = "Du wurdest abgemeldet.";
  reportsList.replaceChildren();
});

(async () => {
  const { response } = await api("/api/session");
  if (response.ok) {
    showDashboard(true);
    await loadReports();
  }
})();
