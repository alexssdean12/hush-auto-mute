// Hush: mutes every tab unless its site is allowlisted or the tab was allowed.
const api = globalThis.browser;

// ---------- storage helpers ----------
async function getEnabled() {
  const { enabled = true } = await api.storage.local.get("enabled");
  return enabled;
}

async function getAllowlist() {
  const { allowlist = [] } = await api.storage.local.get("allowlist");
  return allowlist;
}

async function saveAllowlist(list) {
  await api.storage.local.set({ allowlist: [...new Set(list)].sort() });
}

// Per-tab allowances live in session storage: they vanish when Firefox closes.
// Shape: { [tabId]: siteKey }
async function getTabAllows() {
  const { tabAllows = {} } = await api.storage.session.get("tabAllows");
  return tabAllows;
}

async function setTabAllow(tabId, key) {
  const tabAllows = await getTabAllows();
  tabAllows[tabId] = key;
  await api.storage.session.set({ tabAllows });
}

async function clearTabAllow(tabId) {
  const tabAllows = await getTabAllows();
  if (tabId in tabAllows) {
    delete tabAllows[tabId];
    await api.storage.session.set({ tabAllows });
  }
}

// ---------- site matching ----------
function siteKey(url) {
  try {
    const u = new URL(url);
    return u.hostname || u.protocol; // e.g. "www.youtube.com" or "file:"
  } catch {
    return "";
  }
}

// What gets saved when you "always allow" a site: drop a leading "www."
function allowlistEntryFor(url) {
  return siteKey(url).replace(/^www\./, "");
}

// "youtube.com" also covers "www.youtube.com" and "m.youtube.com"
function hostMatches(host, entry) {
  return host === entry || host.endsWith("." + entry);
}

async function siteAllowed(url) {
  const host = siteKey(url);
  if (!host) return false;
  const allowlist = await getAllowlist();
  return allowlist.some((entry) => hostMatches(host, entry));
}

async function tabAllowed(tab) {
  const tabAllows = await getTabAllows();
  return tabAllows[tab.id] !== undefined && tabAllows[tab.id] === siteKey(tab.url);
}

async function isAllowed(tab) {
  return (await siteAllowed(tab.url)) || (await tabAllowed(tab));
}

function mutedByUs(tab) {
  const m = tab.mutedInfo || {};
  return m.muted && m.reason === "extension" && m.extensionId === api.runtime.id;
}

// ---------- core policy ----------
async function applyPolicy(tab) {
  if (!tab || tab.id === undefined || tab.id === api.tabs.TAB_ID_NONE) return;
  if (!(await getEnabled())) return;

  const allowed = await isAllowed(tab);
  const muted = tab.mutedInfo?.muted;

  if (!allowed && !muted) {
    await api.tabs.update(tab.id, { muted: true });
  } else if (allowed && mutedByUs(tab)) {
    // Only undo our own mutes, never a mute you set yourself.
    await api.tabs.update(tab.id, { muted: false });
  }
}

async function applyToAllTabs() {
  const tabs = await api.tabs.query({});
  await Promise.all(tabs.map((t) => applyPolicy(t).catch(() => {})));
}

async function unmuteEverythingWeMuted() {
  const tabs = await api.tabs.query({});
  await Promise.all(
    tabs.filter(mutedByUs).map((t) => api.tabs.update(t.id, { muted: false }).catch(() => {}))
  );
}

// ---------- tab events ----------
api.tabs.onCreated.addListener((tab) => {
  // Mute immediately so autoplay can't sneak out before the page loads.
  applyPolicy(tab).catch(() => {});
});

api.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  try {
    if (changeInfo.mutedInfo) {
      const { muted, reason } = changeInfo.mutedInfo;
      if (reason === "user") {
        // Clicking the speaker icon on the tab counts as allowing that tab.
        if (!muted) await setTabAllow(tabId, siteKey(tab.url));
        else await clearTabAllow(tabId);
      }
      return;
    }

    if (changeInfo.url) {
      // A tab allowance only lasts while the tab stays on the same site.
      const tabAllows = await getTabAllows();
      if (tabAllows[tabId] !== undefined && tabAllows[tabId] !== siteKey(changeInfo.url)) {
        await clearTabAllow(tabId);
      }
      await applyPolicy(tab);
    }
  } catch {
    /* tab may have closed mid-update */
  }
});

api.tabs.onRemoved.addListener((tabId) => {
  clearTabAllow(tabId).catch(() => {});
});

api.runtime.onInstalled.addListener(() => applyToAllTabs());
api.runtime.onStartup.addListener(() => applyToAllTabs());

// ---------- actions (popup + keyboard shortcut) ----------
async function toggleTab(tab) {
  if (await tabAllowed(tab)) {
    await clearTabAllow(tab.id);
    if (!(await siteAllowed(tab.url))) await api.tabs.update(tab.id, { muted: true });
  } else {
    await setTabAllow(tab.id, siteKey(tab.url));
    await api.tabs.update(tab.id, { muted: false });
  }
}

async function toggleSite(tab) {
  const entry = allowlistEntryFor(tab.url);
  if (!entry) return;
  const list = await getAllowlist();
  if (await siteAllowed(tab.url)) {
    const host = siteKey(tab.url);
    await saveAllowlist(list.filter((e) => !hostMatches(host, e)));
  } else {
    await saveAllowlist([...list, entry]);
  }
  await applyToAllTabs();
}

async function removeSite(entry) {
  const list = await getAllowlist();
  await saveAllowlist(list.filter((e) => e !== entry));
  await applyToAllTabs();
}

async function toggleEnabled() {
  const enabled = !(await getEnabled());
  await api.storage.local.set({ enabled });
  if (enabled) await applyToAllTabs();
  else await unmuteEverythingWeMuted();
  return enabled;
}

async function stateFor(tab) {
  return {
    site: siteKey(tab.url),
    entry: allowlistEntryFor(tab.url),
    enabled: await getEnabled(),
    siteAllowed: await siteAllowed(tab.url),
    tabAllowed: await tabAllowed(tab),
    muted: !!tab.mutedInfo?.muted,
    allowlist: await getAllowlist(),
  };
}

async function activeTab() {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  return tab;
}

api.runtime.onMessage.addListener(async (msg) => {
  const tab = await activeTab();
  switch (msg?.type) {
    case "toggleTab":
      if (tab) await toggleTab(tab);
      break;
    case "toggleSite":
      if (tab) await toggleSite(tab);
      break;
    case "removeSite":
      await removeSite(msg.entry);
      break;
    case "toggleEnabled":
      await toggleEnabled();
      break;
  }
  const fresh = tab ? await api.tabs.get(tab.id) : null;
  return fresh ? stateFor(fresh) : { enabled: await getEnabled(), allowlist: await getAllowlist() };
});

api.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-tab-audio") return;
  const tab = await activeTab();
  if (tab) await toggleTab(tab);
});
