const router = require("express").Router();
const db = require("../../database/knex.ts");
const queries = require("../../database/queries");
const bcrypt = require("bcryptjs");
const { validate } = require("../middleware/validation");
const { limitLogin, clearLoginAttempts } = require("../middleware/security");

router.post("/api/auth/login", validate("login"), limitLogin, async (req, res) => {
  const email = String(req.body.email || "")
    .trim()
    .toLowerCase();
  const password = String(req.body.password || "");

  if (!email || !password) {
    return res.status(400).json({
      message: "E-posta ve şifre zorunludur.",
    });
  }

  try {
    const result = await queries.resultOf(
      db("users")
        .join("roles", "roles.id", "users.role_id")
        .select(
          "users.id",
          "users.full_name",
          "users.email",
          "users.password_hash",
          "roles.name as role",
        )
        .whereILike("users.email", email.replace(/[\\%_]/g, "\\$&")),
    );

    if (result.rowCount === 0) {
      return res.status(401).json({
        message: "E-posta veya şifre hatalı.",
      });
    }

    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({
        message: "E-posta veya şifre hatalı.",
      });
    }

    await new Promise((resolve, reject) => {
      req.session.regenerate((error) => error ? reject(error) : resolve());
    });
    req.session.user = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      loggedInAt: new Date().toISOString(),
    };
    await new Promise((resolve, reject) => {
      req.session.save((error) => error ? reject(error) : resolve());
    });
    clearLoginAttempts(req);

    res.json({
      message: "Giriş başarılı.",
      user: req.session.user,
    });
  } catch (error) {
    res.status(500).json({
      message: "Giriş işlemi sırasında bir hata oluştu.",
    });
  }
});

router.get("/api/auth/me", (req, res) => {
  res.json({
    user: req.session.user || null,
  });
});

router.post("/api/auth/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        message: "Çıkış yapılamadı.",
      });
    }

    res.clearCookie("menumind.sid");
    res.json({
      message: "Çıkış yapıldı.",
    });
  });
});

module.exports = router;
