"use strict";

const reportForm = document.querySelector("#report-form");
const formStatus = document.querySelector("#form-status");

reportForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  formStatus.textContent = "Wird gesendet …";

  const formData = new FormData(reportForm);
  const payload = Object.fromEntries(formData.entries());

  try {
    const response = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const result = await response.json();

    if (!response.ok) {
      formStatus.textContent = result.error || "Die Meldung konnte nicht gesendet werden.";
      return;
    }

    reportForm.reset();
    formStatus.textContent = "Dev-Meldung gespeichert.";
  } catch {
    formStatus.textContent = "Verbindung fehlgeschlagen. Bitte später erneut versuchen.";
  }
});
