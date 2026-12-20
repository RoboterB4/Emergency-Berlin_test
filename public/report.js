"use strict";

const reportForm = document.querySelector("#report-form");
const formStatus = document.querySelector("#form-status");
const attachmentsInput = document.querySelector("#attachments");
const attachmentSummary = document.querySelector("#attachment-summary");
const attachmentPreviews = document.querySelector("#attachment-previews");
const videoUrlInput = document.querySelector("#video-url");
const videoEvidenceWarning = document.querySelector("#video-evidence-warning");
const videoLinkHint = document.querySelector("#video-link-hint");
const MAX_FILES = 3;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "video/mp4",
  "video/webm",
]);
let selectedFiles = [];
let previewUrls = [];
let videoLinkValidity = "empty";
let videoLinkFocused = false;

function validateVideoLink(value) {
  const rawUrl = value.trim();
  if (!rawUrl) return "empty";

  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return "invalid";
  }

  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return "invalid";
  }

  const hostname = url.hostname.toLowerCase();
  if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(hostname)) {
    const videoId =
      url.pathname === "/watch"
        ? url.searchParams.get("v")
        : url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/)?.[1];
    return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId) ? "valid" : "invalid";
  }

  if (["youtu.be", "www.youtu.be"].includes(hostname)) {
    const videoId = url.pathname.split("/").filter(Boolean)[0];
    return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId) ? "valid" : "invalid";
  }

  if (["medal.tv", "www.medal.tv"].includes(hostname)) {
    const hasClipId =
      /^\/games\/[^/]+\/clips\/[A-Za-z0-9_-]{6,80}(?:\/|$)/.test(url.pathname) ||
      /^\/clip\/[A-Za-z0-9_-]{6,80}(?:\/|$)/.test(url.pathname);
    return hasClipId ? "valid" : "invalid";
  }

  return "invalid";
}

function hasVideoEvidence(files = selectedFiles) {
  return (
    files.some((file) => file.type.startsWith("video/")) ||
    videoLinkValidity === "valid" ||
    (videoLinkFocused && videoUrlInput.value.trim().length > 0)
  );
}

function updateVideoEvidenceWarning() {
  videoEvidenceWarning.hidden = hasVideoEvidence();
}

function showWarning(message) {
  formStatus.textContent = message;
  window.alert(message);
}

function syncFileInput() {
  const transfer = new DataTransfer();
  for (const file of selectedFiles) transfer.items.add(file);
  attachmentsInput.files = transfer.files;
}

function renderAttachmentPreviews() {
  for (const url of previewUrls) URL.revokeObjectURL(url);
  previewUrls = [];
  attachmentPreviews.replaceChildren();

  const totalSize = selectedFiles.reduce((total, file) => total + file.size, 0);
  attachmentSummary.textContent = selectedFiles.length
    ? `${selectedFiles.length}/${MAX_FILES} Dateien · ${(
        totalSize /
        (1024 * 1024)
      ).toLocaleString("de-DE", { maximumFractionDigits: 2 })} MB von 10 MB`
    : "";

  selectedFiles.forEach((file, index) => {
    const row = document.createElement("div");
    row.className = "selected-attachment";

    const frame = document.createElement("div");
    frame.className = "selected-attachment-preview";

    const url = URL.createObjectURL(file);
    previewUrls.push(url);

    if (file.type.startsWith("image/")) {
      const image = document.createElement("img");
      image.src = url;
      image.alt = "";
      frame.appendChild(image);
    } else if (file.type.startsWith("video/")) {
      const video = document.createElement("video");
      video.src = url;
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;
      frame.appendChild(video);
    } else {
      const typeLabel = document.createElement("span");
      typeLabel.textContent = file.type === "application/pdf" ? "PDF" : "DATEI";
      frame.appendChild(typeLabel);
    }

    const info = document.createElement("div");
    info.className = "selected-attachment-info";
    const name = document.createElement("strong");
    name.textContent = file.name;
    const size = document.createElement("small");
    size.textContent = `${(file.size / (1024 * 1024)).toLocaleString("de-DE", {
      maximumFractionDigits: 2,
    })} MB`;
    info.append(name, size);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "selected-attachment-remove";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Datei ${file.name} entfernen`);
    remove.addEventListener("click", () => {
      selectedFiles = selectedFiles.filter((_, fileIndex) => fileIndex !== index);
      syncFileInput();
      renderAttachmentPreviews();
      updateVideoEvidenceWarning();
      formStatus.textContent = "";
    });

    row.append(frame, info, remove);
    attachmentPreviews.appendChild(row);
  });
}

reportForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(reportForm);
  const files = selectedFiles;

  if (files.length > MAX_FILES) {
    showWarning(`Du kannst höchstens ${MAX_FILES} Dateien anhängen.`);
    return;
  }

  if (files.some((file) => !ALLOWED_TYPES.has(file.type))) {
    showWarning("Bitte wähle nur JPG-, PNG-, WebP-, PDF-, MP4- oder WebM-Dateien aus.");
    return;
  }

  if (
    files.some((file) => file.size > MAX_FILE_SIZE) ||
    files.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_SIZE
  ) {
    showWarning(
      "Die Dateien dürfen zusammen höchstens 10 MB groß sein. Für größere Videos kannst du oben einen YouTube- oder Medal-Link einfügen."
    );
    return;
  }

  if (videoLinkValidity === "invalid") {
    videoLinkHint.textContent = "Bitte gib einen gültigen YouTube- oder Medal-Link ein.";
    showWarning("Der Video-Link sieht ungültig aus. Bitte prüfe ihn vor dem Absenden.");
    videoUrlInput.focus();
    return;
  }

  if (!hasVideoEvidence(files)) {
    updateVideoEvidenceWarning();
    showWarning(
      "Zum Absenden brauchst du mindestens ein Video oder einen Video-Link. Ein Bild allein reicht nicht als Beweis."
    );
    videoEvidenceWarning.hidden = false;
    return;
  }

  formData.delete("attachments");
  for (const file of files) formData.append("attachments", file, file.name);
  formStatus.textContent = "Wird gesendet …";

  try {
    const response = await fetch("/api/reports", {
      method: "POST",
      body: formData,
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      formStatus.textContent = result.error || "Die Meldung konnte nicht gesendet werden.";
      return;
    }

    reportForm.reset();
    selectedFiles = [];
    renderAttachmentPreviews();
    window.alert("Deine Meldung wurde erfolgreich gesendet.");
    window.location.assign("/");
  } catch {
    formStatus.textContent = "Verbindung fehlgeschlagen. Bitte später erneut versuchen.";
  }
});

attachmentsInput?.addEventListener("change", () => {
  const incomingFiles = [...attachmentsInput.files].filter(
    (file) =>
      !selectedFiles.some(
        (selected) =>
          selected.name === file.name &&
          selected.size === file.size &&
          selected.lastModified === file.lastModified
      )
  );
  const nextFiles = [...selectedFiles, ...incomingFiles];

  if (nextFiles.length > MAX_FILES) {
    showWarning(`Du kannst insgesamt höchstens ${MAX_FILES} Dateien anhängen.`);
    syncFileInput();
    return;
  }

  if (nextFiles.some((file) => !ALLOWED_TYPES.has(file.type))) {
    showWarning(
      "Bitte wähle nur JPG-, PNG-, WebP-, PDF-, MP4- oder WebM-Dateien aus."
    );
    syncFileInput();
    return;
  }

  const totalSize = nextFiles.reduce((total, file) => total + file.size, 0);
  if (
    nextFiles.some((file) => file.size > MAX_FILE_SIZE) ||
    totalSize > MAX_TOTAL_SIZE
  ) {
    showWarning(
      "Die ausgewählten Dateien dürfen zusammen höchstens 10 MB groß sein. Für größere Videos kannst du einen YouTube- oder Medal-Link einfügen."
    );
    syncFileInput();
    return;
  }

  selectedFiles = nextFiles;
  syncFileInput();
  renderAttachmentPreviews();
  updateVideoEvidenceWarning();
  formStatus.textContent = "";
});

videoUrlInput?.addEventListener("focus", () => {
  videoLinkFocused = true;
});

videoUrlInput?.addEventListener("input", () => {
  videoLinkValidity = validateVideoLink(videoUrlInput.value);
  videoLinkHint.textContent = "";
  updateVideoEvidenceWarning();
});

videoUrlInput?.addEventListener("blur", () => {
  videoLinkFocused = false;
  videoLinkValidity = validateVideoLink(videoUrlInput.value);

  if (videoLinkValidity === "invalid") {
    const message = "Der Video-Link ist ungültig. Bitte verwende einen gültigen YouTube- oder Medal-Link.";
    videoLinkHint.textContent = message;
    if (!selectedFiles.some((file) => file.type.startsWith("video/"))) {
      videoEvidenceWarning.hidden = false;
    }
    window.alert(message);
  } else {
    videoLinkHint.textContent = "";
  }

  updateVideoEvidenceWarning();
});

updateVideoEvidenceWarning();
