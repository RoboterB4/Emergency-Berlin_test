"use strict";

const imprintDialog = document.querySelector("#impressum");

document.querySelectorAll('.footer-links a[href="#impressum"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    imprintDialog?.showModal();
  });
});
