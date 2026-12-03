// Headline tabs: shows one Top headlines group at a time (Markets, Economics, Politics, Business).
//
// The issue's HTML lists the groups in full:
//   <div class="cats">
//     <div class="cat"><h3>Markets</h3><ol><li id="markets-1">…</li>…</ol></div>
//     …
//   </div>
// This script adds a row of tab buttons above them and hides all but the selected group. Without
// JavaScript nothing is hidden, so every group still shows. The last tab you picked is remembered
// in this browser, and links to a headline (#politics-3, used by The takeaway) open the right tab.
(function () {
  const container = document.querySelector(".cats");
  if (!container) return;
  const panels = [...container.querySelectorAll(":scope > .cat")];
  if (panels.length < 2) return;

  const STORAGE_KEY = "brief-tab";

  // ── Build the tab bar ───────────────────────────────────────────────────────────────────────
  const tabBar = document.createElement("div");
  tabBar.className = "tabbar";
  tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "Headline categories");

  const tabs = panels.map((panel, i) => {
    const heading = panel.querySelector("h3");
    const name = heading ? heading.textContent.trim() : `Group ${i + 1}`;
    const slug = "cat-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

    const tab = document.createElement("button");
    tab.type = "button";
    tab.id = slug + "-tab";
    tab.textContent = name;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", slug + "-panel");

    panel.id = slug + "-panel";
    panel.tabIndex = 0;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);

    tabBar.appendChild(tab);
    return tab;
  });

  // ── Switching ───────────────────────────────────────────────────────────────────────────────
  function select(index, { focus = false } = {}) {
    tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute("aria-selected", active);
      tab.tabIndex = active ? 0 : -1;   // only the active tab is in the Tab key order
      panels[i].hidden = !active;
    });
    if (focus) tabs[index].focus();
    try { localStorage.setItem(STORAGE_KEY, panels[index].id); } catch (e) { /* private mode etc. */ }
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(i));

    // Arrow keys move between tabs; Home/End jump to the first/last.
    tab.addEventListener("keydown", (e) => {
      const last = tabs.length - 1;
      const next = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
      if (next !== undefined) {
        e.preventDefault();
        select(next, { focus: true });
      }
    });
  });

  container.classList.add("tabbed");
  container.parentNode.insertBefore(tabBar, container);

  // Start on the last tab this browser used, else the first.
  let start = 0;
  try {
    const saved = panels.findIndex((p) => p.id === localStorage.getItem(STORAGE_KEY));
    if (saved >= 0) start = saved;
  } catch (e) { /* storage unavailable */ }
  select(start);

  // ── Links to a headline (#markets-3) ────────────────────────────────────────────────────────
  // Open its tab, scroll it into view and briefly highlight it. Returns false if the link isn't to a headline.
  function revealHeadline(hash) {
    const target = hash && hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    const index = target ? panels.findIndex((p) => p.contains(target)) : -1;
    if (index < 0) return false;

    select(index);
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.remove("flash");
    void target.offsetWidth;   // restart the highlight animation if it's already running
    target.classList.add("flash");
    return true;
  }

  document.addEventListener("click", (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (link && revealHeadline(link.getAttribute("href"))) {
      e.preventDefault();
      history.replaceState(null, "", link.getAttribute("href"));   // keep the URL shareable
    }
  });

  revealHeadline(location.hash);   // the page was opened with a headline link
})();
