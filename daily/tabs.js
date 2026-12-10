// Tabs for My Morning Brief: show one part of a long section at a time.
//
// Three places get tabs (each only if it's on the page):
//   1. Top headlines              Markets · Economics · Politics · Business
//   2. Latest economic statistics United States · Philippines · Others
//   3. Upcoming economic indicators United States · Philippines · Others
//
// The issue's HTML always contains everything; this script adds a row of tab buttons and hides
// what isn't selected. Without JavaScript nothing is hidden, so the full sections still show.
// Each tab row remembers its last choice in this browser, and links to a headline (#politics-3,
// used by the In brief boxes) open the right headline tab.
(function () {
  // ── Reusable tab builder ────────────────────────────────────────────────────────────────────
  //   insertBefore  element the tab row goes in front of
  //   label         accessible name for the tab row
  //   storageKey    localStorage key for remembering the choice
  //   groups        [{ name, elements: [elements shown when this tab is selected] }]
  // Groups with no elements are skipped. Returns a select(index) function, or null if fewer than
  // two groups remain.
  function makeTabs({ insertBefore, label, storageKey, groups }) {
    groups = groups.filter((g) => g.elements.length > 0);
    if (groups.length < 2) return null;

    const tabBar = document.createElement("div");
    tabBar.className = "tabbar";
    tabBar.setAttribute("role", "tablist");
    tabBar.setAttribute("aria-label", label);

    const tabs = groups.map((group) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.textContent = group.name;
      tab.id = `${storageKey}-${group.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      tab.setAttribute("role", "tab");
      tabBar.appendChild(tab);
      return tab;
    });

    function select(index, { focus = false } = {}) {
      tabs.forEach((tab, i) => {
        const active = i === index;
        tab.setAttribute("aria-selected", active);
        tab.tabIndex = active ? 0 : -1;   // only the active tab is in the Tab key order
        groups[i].elements.forEach((el) => { el.hidden = !active; });
      });
      if (focus) tabs[index].focus();
      try { localStorage.setItem(storageKey, groups[index].name); } catch (e) { /* private mode etc. */ }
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

    insertBefore.parentNode.insertBefore(tabBar, insertBefore);

    // Start on the last tab this browser used, else the first.
    let start = 0;
    try {
      const saved = groups.findIndex((g) => g.name === localStorage.getItem(storageKey));
      if (saved >= 0) start = saved;
    } catch (e) { /* storage unavailable */ }
    select(start);

    return { select, groups, tabs };
  }

  // Sort items into United States / Philippines / Others by a country name or flag.
  function byCountry(items, countryOf) {
    const groups = { "United States": [], Philippines: [], Others: [] };
    for (const item of items) {
      const country = countryOf(item);
      (groups[country] || groups.Others).push(item);
    }
    return Object.entries(groups).map(([name, elements]) => ({ name, elements }));
  }

  // ── 1. Top headlines ────────────────────────────────────────────────────────────────────────
  // <div class="cats"><div class="cat"><h3>Markets</h3><ol>…</ol></div>…</div>
  const headlines = document.querySelector(".cats");
  if (headlines) {
    const panels = [...headlines.querySelectorAll(":scope > .cat")];
    const headlineTabs = makeTabs({
      insertBefore: headlines,
      label: "Headline categories",
      storageKey: "brief-tab",
      groups: panels.map((panel, i) => ({
        name: panel.querySelector("h3")?.textContent.trim() || `Group ${i + 1}`,
        elements: [panel],
      })),
    });

    if (headlineTabs) {
      headlines.classList.add("tabbed");   // CSS: hide the group headings, lay articles in two columns
      headlineTabs.groups.forEach(({ elements: [panel] }, i) => {
        panel.setAttribute("role", "tabpanel");
        panel.tabIndex = 0;
        headlineTabs.tabs[i].setAttribute("aria-controls", (panel.id ||= `headlines-panel-${i}`));
        panel.setAttribute("aria-labelledby", headlineTabs.tabs[i].id);
      });

      // Links to a headline (#markets-3): open its tab, scroll to it and briefly highlight it.
      // Returns false if the link isn't to a headline, so other links behave normally.
      const revealHeadline = (hash) => {
        const target = hash && hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
        const index = target ? headlineTabs.groups.findIndex((g) => g.elements[0].contains(target)) : -1;
        if (index < 0) return false;

        headlineTabs.select(index);
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.remove("flash");
        void target.offsetWidth;   // restart the highlight animation if it's already running
        target.classList.add("flash");
        return true;
      };

      document.addEventListener("click", (e) => {
        const link = e.target.closest('a[href^="#"]');
        if (link && revealHeadline(link.getAttribute("href"))) {
          e.preventDefault();
          history.replaceState(null, "", link.getAttribute("href"));   // keep the URL shareable
        }
      });
      revealHeadline(location.hash);   // the page was opened with a headline link
    }
  }

  // ── 2. Latest economic statistics ───────────────────────────────────────────────────────────
  // One <tbody> per country, each starting with <tr class="grp"><th>United States</th></tr>.
  const stats = document.querySelector("table.econ:not(.upcoming)");
  if (stats) {
    const sections = [...stats.tBodies];
    const statTabs = makeTabs({
      insertBefore: stats.closest(".scroll") || stats,
      label: "Economic statistics by country",
      storageKey: "brief-stats-tab",
      groups: byCountry(sections, (tbody) => tbody.querySelector("tr.grp th")?.textContent.trim()),
    });
    if (statTabs) {
      // In the single-country tabs the "UNITED STATES" / "PHILIPPINES" heading row repeats the tab name.
      statTabs.groups
        .filter((g) => g.name !== "Others")
        .forEach((g) => g.elements.forEach((tbody) => tbody.querySelector("tr.grp")?.setAttribute("hidden", "")));
    }
  }

  // ── 3. Upcoming economic indicators ─────────────────────────────────────────────────────────
  // One row per release; the Indicator cell starts with the country's flag (🇺🇸 / 🇵🇭 / …).
  const upcoming = document.querySelector("table.upcoming");
  if (upcoming) {
    const rows = [...upcoming.tBodies].flatMap((tbody) => [...tbody.rows]);
    const flagOf = (row) => (row.cells[1]?.textContent || "").trim().slice(0, 4);
    makeTabs({
      insertBefore: upcoming.closest(".scroll") || upcoming,
      label: "Upcoming indicators by country",
      storageKey: "brief-upcoming-tab",
      groups: byCountry(rows, (row) => ({ "🇺🇸": "United States", "🇵🇭": "Philippines" })[flagOf(row)]),
    });
  }
})();
