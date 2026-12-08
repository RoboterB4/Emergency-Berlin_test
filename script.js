"use strict";

const reportForm = document.querySelector("#report-form");
const formStatus = document.querySelector("#form-status");

if (reportForm && formStatus) {
  reportForm.addEventListener("submit", (event) => {
    event.preventDefault();

    formStatus.textContent =
      "Vorschau: Deine Eingaben wurden nicht versendet oder gespeichert. Das echte Meldeformular ist noch nicht aktiv.";
  });
}
