export const $ = (id) => document.getElementById(id);
export const icon = (name) =>
  '<i><svg aria-hidden="true"><use href="/assets/icons.svg#' + name + '"/></svg></i>';
export function setupIcons() {
  document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
}
let timer;
export function toast(msg) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($('toast').hidden = true), 3200);
}
export function error(msg) {
  $('error').textContent = msg;
}
