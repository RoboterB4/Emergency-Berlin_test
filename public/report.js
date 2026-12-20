"use strict";

const reportForm = document.querySelector("#report-form");
const formStatus = document.querySelector("#form-status");
const attachmentsInput = document.querySelector("#attachments");
const MAX_FILES = 3;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_TOTAL_SIZE = 15 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "video/mp4",
  "video/webm",
]);

reportForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(reportForm);
  const files = formData.getAll("attachments").filter((file) => file.size > 0);

  if (files.length > MAX_FILES) {
    formStatus.textContent = `Du kannst höchstens ${MAX_FILES} Dateien anhängen.`;
    return;
  }

  if (files.some((file) => !ALLOWED_TYPES.has(file.type))) {
    formStatus.textContent = "Bitte wähle nur JPG-, PNG-, WebP-, PDF-, MP4- oder WebM-Dateien aus.";
    return;
  }

  if (files.some((file) => file.size > MAX_FILE_SIZE)) {
    formStatus.textContent =
      "Jede Datei darf höchstens 5 MB groß sein. Für größere Videos kannst du oben einen YouTube- oder Medal-Link einfügen.";
    return;
  }

  if (files.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_SIZE) {
    formStatus.textContent =
      "Die Dateien dürfen zusammen höchstens 15 MB groß sein. Für größere Videos kannst du oben einen YouTube- oder Medal-Link einfügen.";
    return;
  }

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
    formStatus.textContent = "Meldung und Anhänge wurden gespeichert.";
  } catch {
    formStatus.textContent = "Verbindung fehlgeschlagen. Bitte später erneut versuchen.";
  }
});

attachmentsInput?.addEventListener("change", () => {
  const files = [...attachmentsInput.files];
  if (files.length > MAX_FILES) {
    formStatus.textContent = `Du kannst höchstens ${MAX_FILES} Dateien anhängen.`;
    return;
  }

  formStatus.textContent = files.length
    ? `${files.length} Datei(en) ausgewählt.`
    : "";
});
