let token = "";
const $ = (s) => document.querySelector(s);
async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
function esc(value="") { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function loadMods() {
  const root = $("#mod-list");
  try {
    const mods = await api("/api/mods");
    root.innerHTML = mods.length ? mods.map(m => `<article class="card"><div class="meta">${esc(m.game)} · v${esc(m.version)}</div><h3>${esc(m.title)}</h3><p>${esc(m.description || "Community mod")}</p><small class="muted">${m.downloads || 0} downloads</small><p><a class="primary" href="/api/mods/${encodeURIComponent(m.id)}/download">Download</a></p></article>`).join("") : '<p class="muted">No published mods yet. Check back soon.</p>';
  } catch (e) { root.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}
$("#login-form").addEventListener("submit", async e => {
  e.preventDefault(); const f = new FormData(e.currentTarget);
  try {
    const result = await api("/api/auth/login", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(Object.fromEntries(f)) });
    token = result.token; $("#login-panel").hidden = true; $("#dashboard").hidden = false;
    await Promise.all([loadAdminMods(), loadUsers()]);
  } catch(err) { $("#login-message").textContent = err.message; }
});
$("#logout").addEventListener("click", () => { token = ""; $("#dashboard").hidden = true; $("#login-panel").hidden = false; });
document.querySelectorAll(".tab").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b === btn));
  $("#mods-admin").hidden = btn.dataset.tab !== "mods-admin"; $("#users-admin").hidden = btn.dataset.tab !== "users-admin";
}));
$("#upload-form").addEventListener("submit", async e => {
  e.preventDefault();
  try { await api("/api/admin/mods", { method:"POST", body:new FormData(e.currentTarget) }); e.currentTarget.reset(); await loadAdminMods(); alert("Uploaded as draft. Publish it when ready."); }
  catch(err) { alert(err.message); }
});
async function loadAdminMods() {
  const mods = await api("/api/admin/mods");
  $("#admin-mods").innerHTML = mods.map(m => `<div class="admin-row"><div><b>${esc(m.title)}</b><br><small>${esc(m.game)} · ${esc(m.status)} · ${m.downloads || 0} downloads</small></div><div class="actions">${m.status !== "published" ? `<button class="publish" onclick="setModStatus('${m.id}','published')">Publish</button>` : `<button onclick="setModStatus('${m.id}','disabled')">Disable</button>`}<button onclick="deleteMod('${m.id}')">Delete</button></div></div>`).join("") || '<p class="muted">No mods uploaded yet.</p>';
}
window.setModStatus = async (id, status) => { try { await api(`/api/admin/mods/${id}`, {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})}); await loadAdminMods(); loadMods(); } catch(e){alert(e.message)} };
window.deleteMod = async id => { if (!confirm("Delete this mod and its uploaded file?")) return; try { await api(`/api/admin/mods/${id}`,{method:"DELETE"}); await loadAdminMods(); loadMods(); } catch(e){alert(e.message)} };
$("#user-form").addEventListener("submit", async e => {
  e.preventDefault(); const f = new FormData(e.currentTarget);
  try { await api("/api/admin/users",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(f))}); e.currentTarget.reset(); await loadUsers(); }
  catch(err){alert(err.message)}
});
async function loadUsers() {
  const users = await api("/api/admin/users");
  $("#admin-users").innerHTML = users.map(u => `<div class="admin-row"><div><b>${esc(u.email)}</b><br><small>${esc(u.role)} · ${esc(u.status)}</small></div><div class="actions"><button onclick="toggleUser('${u.id}','${u.status === "active" ? "suspended" : "active"}')">${u.status === "active" ? "Suspend" : "Reactivate"}</button></div></div>`).join("") || '<p class="muted">No users yet.</p>';
}
window.toggleUser = async (id,status) => { try { await api(`/api/admin/users/${id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})}); await loadUsers(); } catch(e){alert(e.message)} };
loadMods();
