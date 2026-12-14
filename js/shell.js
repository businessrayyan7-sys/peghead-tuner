/* App shell: tabs, themes, Pro screens, install, offline. */
{
  const { $, esc, state, save, toast, pro } = window.PH;
  const THEMES = [
    ["cherry", "Cherry burst", "#6b1220", "#f3ead8", false],
    ["ebony", "Ebony", "#141414", "#e9e6df", true],
    ["tobacco", "Tobacco burst", "#4a2a12", "#f1e2c4", true],
    ["seafoam", "Seafoam", "#0f4a47", "#eef3ec", true],
    ["arctic", "Arctic white", "#e9edf0", "#ffffff", true]
  ];

  /* tabs */
  function show(tab) {
    state.tab = tab; save();
    document.querySelectorAll(".view").forEach(v => (v.hidden = v.id !== "view-" + tab));
    document.querySelectorAll(".tabs button").forEach(b => b.toggleAttribute("aria-current", b.dataset.tab === tab));
    if (tab !== "tuner" && window.PH.tuner) window.PH.tuner.stop();
    if (tab === "ear") window.PH.ear.render();
    if (tab === "tuner") window.PH.tuner.refresh();
  }
  document.querySelector(".tabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab); };

  /* themes */
  function applyTheme() {
    const t = pro.is() ? state.theme : "cherry";
    document.documentElement.dataset.skin = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#4d0b14";
    $("themes").innerHTML = THEMES.map(([k, n, a, b, paid]) => `<button type="button" class="swatch${k === t ? " on" : ""}" data-t="${k}" aria-pressed="${k === t}">
      <i style="background:linear-gradient(135deg,${a} 50%,${b} 50%)"></i>${esc(n)}${paid && !pro.is() ? ' <span class="lock-tag">Pro</span>' : ""}</button>`).join("");
  }
  $("themes").onclick = e => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    const set = () => { state.theme = b.dataset.t; save(); applyTheme(); };
    b.dataset.t === "cherry" ? set() : pro.gate("themes", set);
  };

  /* Pro card and sheet */
  function renderProCard() {
    $("proCard").innerHTML = pro.is()
      ? `<b>Peghead Pro is active</b><span>Thanks for supporting the app. Every feature is unlocked.</span>${billing.via === "monthly" ? '<button type="button" class="link" id="manageSub2">Manage subscription</button>' : ""}`
      : `<b>Free version</b><span>Tuner, 3 guitars, metronome and 12 open chords. Pro adds strobe, custom tunings, the full chord library, ear training and more.</span><button type="button" class="go small" id="seePro">See Pro</button>`;
    const s = $("seePro"); if (s) s.onclick = () => pro.gate("");
    const m = $("manageSub2"); if (m) m.onclick = () => billing.manage();
  }
  // Payments go through Google Play Billing (core.js). On the website Pro can't be bought.
  const { billing } = window.PH;
  function renderPrices() {
    const p = billing.prices;
    $("proPrice").innerHTML = `<b>${esc(p.pro_lifetime)}</b> once, or <b>${esc(p.pro_monthly)}</b>/month`;
    $("buyPro").textContent = billing.ready() ? `Get Pro for ${p.pro_lifetime}` : "Get Pro in the Android app";
    $("buyMonthly").textContent = `Or ${p.pro_monthly} a month`;
    $("buyMonthly").hidden = !billing.ready();
    $("manageSub").hidden = !(billing.ready() && billing.via === "monthly" && pro.is());
  }
  billing.onPrices(renderPrices);
  $("buyPro").onclick = () => { $("proSheet").close(); billing.buy(billing.PRODUCTS.lifetime); };
  $("buyMonthly").onclick = () => { $("proSheet").close(); billing.buy(billing.PRODUCTS.monthly); };
  $("restorePro").onclick = () => { $("proSheet").close(); billing.restore(); };
  $("manageSub").onclick = () => billing.manage();
  pro.onChange(renderPrices);
  renderPrices();
  pro.onChange(() => { renderProCard(); applyTheme(); });

  /* install as an app */
  let deferred = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; $("installRow").hidden = false; });
  $("install").onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("installRow").hidden = true; };
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone) $("iosHint").hidden = false;
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  renderProCard(); applyTheme();
  show(["tuner", "metro", "chords", "ear"].includes(state.tab) ? state.tab : "tuner");
}
