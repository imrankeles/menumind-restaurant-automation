const express = require("express");
const path = require("path");
const session = require("express-session");
const KnexSessionStore = require("../database/session-store");
const { securityHeaders, restrictOrigin, csrfToken, verifyCsrf } = require("./middleware/security");


const app = express();
app.disable("x-powered-by");
app.use(securityHeaders);
app.use("/api", restrictOrigin);
app.use(
  session({
    store: new KnexSessionStore(),
    name: "menumind.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.SESSION_COOKIE_SECURE === "true",
      maxAge: 1000 * 60 * 60 * 8,
    },
  }),
);

app.use("/api/admin/products", express.json({ limit: "3mb" }));
app.use(express.json());
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.get("/api/auth/csrf", csrfToken);
app.use("/api", verifyCsrf);
app.use(require("./routes/pages"));
app.use(express.static(path.join(__dirname, "../../client")));
app.use(require("./routes/public"));
app.use(require("./routes/tables"));
app.use(require("./routes/orders"));
app.use(require("./routes/auth"));
app.use(require("./routes/products"));
app.use(require("./routes/campaigns"));
app.use(require("./routes/staff"));
app.use(require("./routes/reports"));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") return res.status(400).json({ message: "Geçersiz JSON verisi." });
  if (error.status === 413) return res.status(413).json({ message: "İstek çok büyük." });
  console.error("Sunucu hatası:", error.message);
  res.status(500).json({ message: "İşlem sırasında bir hata oluştu." });
});

module.exports = app;
