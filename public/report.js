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
const DRAFT_DATABASE = "emergency-berlin-report-drafts";
const DRAFT_STORE = "drafts";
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
let draftDatabasePromise;

function getDraftId() {
  try {
    let id = sessionStorage.getItem("report-draft-id");
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem("report-draft-id", id);
    }
    return id;
  } catch (error) {
    console.error("Could not access the report draft session:", error);
    return crypto.randomUUID();
  }
}

const draftId = getDraftId();

function openDraftDatabase() {
  if (!draftDatabasePromise) {
    draftDatabasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DRAFT_DATABASE, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(DRAFT_STORE, { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB could not be opened."));
    }).catch((error) => {
      draftDatabasePromise = undefined;
      throw error;
    });
  }

  return draftDatabasePromise;
}

async function saveDraftFiles(files = selectedFiles) {
  const database = await openDraftDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(DRAFT_STORE, "readwrite");
    const store = transaction.objectStore(DRAFT_STORE);

    if (files.length) {
      store.put({ id: draftId, files: [...files] });
    } else {
      store.delete(draftId);
    }

    transaction.oncomplete = resolve;
    transaction.onerror = () =>
      reject(transaction.error || new Error("The attachment draft could not be saved."));
    transaction.onabort = () =>
      reject(transaction.error || new Error("Saving the attachment draft was aborted."));
  });
}

async function readDraftFiles() {
  const database = await openDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(DRAFT_STORE, "readonly");
    const request = transaction.objectStore(DRAFT_STORE).get(draftId);
    request.onsuccess = () => resolve(request.result?.files || []);
    request.onerror = () =>
      reject(request.error || new Error("The attachment draft could not be read."));
  });
}

async function removeDraftFiles() {
  const database = await openDraftDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(DRAFT_STORE, "readwrite");
    transaction.objectStore(DRAFT_STORE).delete(draftId);
    transaction.oncomplete = resolve;
    transaction.onerror = () =>
      reject(transaction.error || new Error("The attachment draft could not be removed."));
    transaction.onabort = () =>
      reject(transaction.error || new Error("Removing the attachment draft was aborted."));
  });
}

function showDraftPersistenceError(error) {
  console.error("Could not persist report attachment draft:", error);
  formStatus.textContent =
    "Der Dateientwurf kann in diesem Browser nicht über ein Neuladen hinweg gespeichert werden.";
}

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

  if (["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(hostname)) {
    return url.pathname.match(/^\/@[^/]+\/video\/\d{10,25}\/?$/) ? "valid" : "invalid";
  }

  if (["twitch.tv", "www.twitch.tv", "clips.twitch.tv"].includes(hostname)) {
    const isClip = hostname === "clips.twitch.tv"
      ? /^\/[A-Za-z0-9_-]{3,100}\/?$/.test(url.pathname)
      : /^\/[^/]+\/clip\/[A-Za-z0-9_-]{3,100}\/?$/.test(url.pathname);
    const isVideo = hostname !== "clips.twitch.tv" && /^\/videos\/\d{1,20}\/?$/.test(url.pathname);
    return isClip || isVideo ? "valid" : "invalid";
  }

  if (["vimeo.com", "www.vimeo.com"].includes(hostname)) {
    return /^\/(?:video\/)?\d{5,15}\/?$/.test(url.pathname) ? "valid" : "invalid";
  }

  if (["streamable.com", "www.streamable.com"].includes(hostname)) {
    return /^\/(?:e\/)?[A-Za-z0-9]{4,20}\/?$/.test(url.pathname) ? "valid" : "invalid";
  }

  if (["instagram.com", "www.instagram.com", "m.instagram.com"].includes(hostname)) {
    return /^\/(?:reel|reels|p|tv)\/[A-Za-z0-9_-]{5,30}\/?$/.test(url.pathname)
      ? "valid"
      : "invalid";
  }

  if (["dailymotion.com", "www.dailymotion.com", "dai.ly"].includes(hostname)) {
    const isDaiLy = hostname === "dai.ly" && /^\/[A-Za-z0-9]{5,20}\/?$/.test(url.pathname);
    const isDailymotion =
      hostname !== "dai.ly" &&
      /^\/video\/[A-Za-z0-9]{5,20}(?:_[^/]+)?\/?$/.test(url.pathname);
    return isDaiLy || isDailymotion ? "valid" : "invalid";
  }

  if (["rumble.com", "www.rumble.com"].includes(hostname)) {
    return /^\/v[A-Za-z0-9]+(?:-[^/]+)?\.html$/.test(url.pathname) ? "valid" : "invalid";
  }

  if (["facebook.com", "www.facebook.com", "m.facebook.com", "fb.watch"].includes(hostname)) {
    const isVideoPage =
      hostname === "fb.watch" ||
      /^\/(?:watch|videos|reel|reels)(?:\/|$)/.test(url.pathname) ||
      url.searchParams.has("v");
    return isVideoPage ? "valid" : "invalid";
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

async function restorePreviewsFromFileInput() {
  const savedFiles = await readDraftFiles();
  const files = savedFiles.length ? savedFiles : [...attachmentsInput.files];
  if (!files.length) return;

  const totalSize = files.reduce((total, file) => total + file.size, 0);
  if (
    files.length > MAX_FILES ||
    files.some((file) => !ALLOWED_TYPES.has(file.type) || file.size > MAX_FILE_SIZE) ||
    totalSize > MAX_TOTAL_SIZE
  ) {
    selectedFiles = [];
    syncFileInput();
    await removeDraftFiles();
    showWarning("Der gespeicherte Datei-Entwurf überschreitet die erlaubten Limits und wurde entfernt.");
    return;
  }

  selectedFiles = files;
  syncFileInput();
  renderAttachmentPreviews();
  updateVideoEvidenceWarning();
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
      saveDraftFiles().catch(showDraftPersistenceError);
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
      "Die Dateien dürfen zusammen höchstens 10 MB groß sein. Für größere Videos kannst du einen Link von einer unterstützten Plattform einfügen."
    );
    return;
  }

  if (videoLinkValidity === "invalid") {
    videoLinkHint.textContent = "Bitte gib einen gültigen Link von einer unterstützten Video-Plattform ein.";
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
    try {
      await removeDraftFiles();
      sessionStorage.removeItem("report-draft-id");
    } catch (error) {
      console.error("Could not clear the submitted report draft:", error);
      formStatus.textContent =
        "Meldung gesendet; die lokale Dateivorschau konnte nicht automatisch gelöscht werden.";
    }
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
      "Die ausgewählten Dateien dürfen zusammen höchstens 10 MB groß sein. Für größere Videos kannst du einen Link von einer unterstützten Plattform einfügen."
    );
    syncFileInput();
    return;
  }

  selectedFiles = nextFiles;
  syncFileInput();
  renderAttachmentPreviews();
  updateVideoEvidenceWarning();
  formStatus.textContent = "";
  saveDraftFiles().catch(showDraftPersistenceError);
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
    const message = "Der Video-Link ist ungültig oder wird nicht unterstützt. Bitte prüfe ihn.";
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

restorePreviewsFromFileInput().catch(showDraftPersistenceError);
window.addEventListener("pageshow", () => {
  restorePreviewsFromFileInput().catch(showDraftPersistenceError);
});
updateVideoEvidenceWarning();
