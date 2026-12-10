import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import multer from "multer";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "./uploads");
const DATA_DIR = path.resolve("./data");
const DB_FILE = path.join(DATA_DIR, "store.json");

if (!JWT_SECRET || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error("Set JWT_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD in your environment.");
  process.exit(1);
}

await fs.mkdir(DATA_DIR, { recursive: true });
await fs.mkdir(UPLOAD_DIR, { recursive: true });
try { await fs.access(DB_FILE); }
catch {
  await fs.writeFile(DB_FILE, JSON.stringify({
    mods: [],
    users: [{ id: "demo-user", email: "member@example.com", role: "user", status: "active", createdAt: new Date().toISOString() }]
  }, null, 2));
}

async function readStore() { return JSON.parse(await fs.readFile(DB_FILE, "utf8")); }
async function writeStore(data) { await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2)); }

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: process.env.APP_ORIGIN || true }));
app.use(express.json({ limit: "1mb" }));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 300 }));
app.use(express.static(path.join(__dirname, "public")));

function makeToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "12h" });
}
function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer /, "");
  try { req.account = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error: "Please sign in again." }); }
}
function adminOnly(req, res, next) {
  if (req.account?.role !== "admin") return res.status(403).json({ error: "Admin access required." });
  next();
}
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
});
const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [".zip", ".7z", ".rar", ".apk", ".ipa", ".json"];
    const ext = path.extname(file.originalname).toLowerCase();
    cb(allowed.includes(ext) ? null : new Error("File type not allowed."), allowed.includes(ext));
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true, name: "CART3R Mod Centre" }));

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() && password === ADMIN_PASSWORD) {
    return res.json({ token: makeToken({ role: "admin", email: ADMIN_EMAIL }), account: { email: ADMIN_EMAIL, role: "admin" } });
  }
  const store = await readStore();
  const user = store.users.find(u => u.email.toLowerCase() === String(email || "").toLowerCase() && u.passwordHash);
  if (!user || user.status !== "active" || !(await bcrypt.compare(password || "", user.passwordHash))) {
    return res.status(401).json({ error: "Email or password is incorrect." });
  }
  res.json({ token: makeToken({ role: "user", id: user.id, email: user.email }), account: { email: user.email, role: "user" } });
});

app.get("/api/mods", async (_req, res) => {
  const store = await readStore();
  res.json(store.mods.filter(m => m.status === "published").map(({ fileName, ...m }) => m));
});

app.get("/api/admin/mods", auth, adminOnly, async (_req, res) => {
  const store = await readStore(); res.json(store.mods);
});
app.post("/api/admin/mods", auth, adminOnly, upload.single("file"), async (req, res) => {
  const { title, game, description, version } = req.body;
  if (!title || !game || !req.file) return res.status(400).json({ error: "Title, game and file are required." });
  const store = await readStore();
  const mod = {
    id: crypto.randomUUID(), title: title.trim(), game: game.trim(),
    description: (description || "").trim(), version: version || "1.0",
    fileName: req.file.filename, originalFileName: req.file.originalname,
    size: req.file.size, status: "draft", downloads: 0,
    createdAt: new Date().toISOString()
  };
  store.mods.unshift(mod); await writeStore(store); res.status(201).json(mod);
});
app.patch("/api/admin/mods/:id", auth, adminOnly, async (req, res) => {
  const store = await readStore(); const mod = store.mods.find(m => m.id === req.params.id);
  if (!mod) return res.status(404).json({ error: "Mod not found." });
  for (const key of ["title", "game", "description", "version", "status"]) {
    if (req.body[key] !== undefined) mod[key] = String(req.body[key]).trim();
  }
  if (!["draft", "published", "disabled"].includes(mod.status)) return res.status(400).json({ error: "Invalid status." });
  await writeStore(store); res.json(mod);
});
app.delete("/api/admin/mods/:id", auth, adminOnly, async (req, res) => {
  const store = await readStore(); const index = store.mods.findIndex(m => m.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Mod not found." });
  const [mod] = store.mods.splice(index, 1);
  if (mod.fileName) await fs.rm(path.join(UPLOAD_DIR, mod.fileName), { force: true });
  await writeStore(store); res.json({ ok: true });
});
app.get("/api/mods/:id/download", async (req, res) => {
  const store = await readStore(); const mod = store.mods.find(m => m.id === req.params.id && m.status === "published");
  if (!mod) return res.status(404).json({ error: "Mod not found." });
  mod.downloads = (mod.downloads || 0) + 1; await writeStore(store);
  res.download(path.join(UPLOAD_DIR, mod.fileName), mod.originalFileName);
});

app.get("/api/admin/users", auth, adminOnly, async (_req, res) => {
  const store = await readStore();
  res.json(store.users.map(({ passwordHash, ...u }) => u));
});
app.post("/api/admin/users", auth, adminOnly, async (req, res) => {
  const { email, password, role = "user" } = req.body || {};
  if (!email || !password || password.length < 10) return res.status(400).json({ error: "Email and a password of at least 10 characters are required." });
  if (!["user", "admin"].includes(role)) return res.status(400).json({ error: "Invalid role." });
  const store = await readStore();
  if (store.users.some(u => u.email.toLowerCase() === email.toLowerCase())) return res.status(409).json({ error: "Email already exists." });
  const user = { id: crypto.randomUUID(), email: email.trim(), passwordHash: await bcrypt.hash(password, 12), role, status: "active", createdAt: new Date().toISOString() };
  store.users.push(user); await writeStore(store);
  const { passwordHash, ...safeUser } = user; res.status(201).json(safeUser);
});
app.patch("/api/admin/users/:id", auth, adminOnly, async (req, res) => {
  const store = await readStore(); const user = store.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found." });
  if (req.body.status && ["active", "suspended"].includes(req.body.status)) user.status = req.body.status;
  if (req.body.role && ["user", "admin"].includes(req.body.role)) user.role = req.body.role;
  await writeStore(store); const { passwordHash, ...safeUser } = user; res.json(safeUser);
});
app.delete("/api/admin/users/:id", auth, adminOnly, async (req, res) => {
  const store = await readStore(); store.users = store.users.filter(u => u.id !== req.params.id);
  await writeStore(store); res.json({ ok: true });
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.use((err, _req, res, _next) => {
  console.error(err.message);
  res.status(400).json({ error: err.message || "Request failed." });
});

app.listen(PORT, () => console.log(`CART3R running on port ${PORT}`));
