const api = globalThis.browser;
const $ = (id) => document.getElementById(id);

async function send(type, extra = {}) {
  const state = await api.runtime.sendMessage({ type, ...extra });
  render(state);
}

function render(s) {
  const hasSite = !!s.site;
  $("site").textContent = hasSite ? s.site : "No site in this tab";
  $("enabled").checked = s.enabled;

  const status = $("status");
  if (!s.enabled) {
    status.textContent = "Auto-mute is off";
    status.className = "status";
  } else if (s.siteAllowed) {
    status.textContent = "🔊 Site always allowed";
    status.className = "status on";
  } else if (s.tabAllowed) {
    status.textContent = "🔊 Allowed in this tab";
    status.className = "status on";
  } else {
    status.textContent = s.muted ? "🔇 Muted" : "Not muted";
    status.className = "status off";
  }

  $("tabBtn").textContent = s.tabAllowed ? "Mute this tab again" : "Allow audio in this tab";
  $("tabBtn").hidden = !hasSite || s.siteAllowed;
  $("siteBtn").textContent = s.siteAllowed
    ? `Stop always allowing ${s.entry}`
    : `Always allow ${s.entry}`;
  $("siteBtn").hidden = !hasSite;
  $("tabBtn").disabled = $("siteBtn").disabled = !s.enabled;

  const list = $("list");
  list.replaceChildren();
  if (!s.allowlist?.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No sites yet";
    list.append(li);
  }
  for (const entry of s.allowlist || []) {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = entry;
    const rm = document.createElement("button");
    rm.textContent = "✕";
    rm.title = `Remove ${entry}`;
    rm.addEventListener("click", () => send("removeSite", { entry }));
    li.append(name, rm);
    list.append(li);
  }
}

$("tabBtn").addEventListener("click", () => send("toggleTab"));
$("siteBtn").addEventListener("click", () => send("toggleSite"));
$("enabled").addEventListener("change", () => send("toggleEnabled"));

send("getState");
