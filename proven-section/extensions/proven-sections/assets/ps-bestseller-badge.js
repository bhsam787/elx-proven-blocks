(() => {
  function viewers(root) {
    const min = Number(root.dataset.min || 4);
    const max = Math.max(min, Number(root.dataset.max || min));
    const key = `ps-viewers-${root.dataset.key || root.id}`;
    let count = null;
    try {
      count = Number(sessionStorage.getItem(key)) || null;
    } catch (error) {}
    if (!count || count < min || count > max) {
      count = min + Math.floor(Math.random() * (max - min + 1));
      try {
        sessionStorage.setItem(key, String(count));
      } catch (error) {}
    }
    const line = root.querySelector("[data-template]");
    const text = root.querySelector(".ps-best__viewers-text");
    if (!line || !text) return;
    text.textContent = line.dataset.template.replace("{count}", String(count));
    line.hidden = false;
  }
  function init() {
    document.querySelectorAll("[data-ps-viewers]").forEach(viewers);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
