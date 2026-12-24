const router = require("express").Router();
const db = require("../../database/knex.ts");
const queries = require("../../database/queries");
const { requireRole } = require("../middleware/auth");
const bcrypt = require("bcryptjs");
const { validate } = require("../middleware/validation");

router.get("/api/admin/staff", requireRole("admin"), async (_req, res) => {
  try {
    const result = await queries.resultOf(
      db("users")
        .join("roles", "roles.id", "users.role_id")
        .whereIn("roles.name", ["waiter", "admin"])
        .select(
          "users.id",
          "users.full_name",
          "users.email",
          "users.phone",
          "users.created_at",
          "roles.name as role",
        )
        .orderBy(["roles.name", "users.full_name"]),
    );

    res.json({ staff: result.rows });
  } catch (error) {
    console.error("Personel listesi alınamadı:", error);
    res.status(500).json({ message: "Personel listesi alınamadı." });
  }
});

router.post("/api/admin/staff", requireRole("admin"), validate("staff"), async (req, res) => {
  const firstName = String(req.body.firstName || "").trim();
  const lastName = String(req.body.lastName || "").trim();
  const fullName = `${firstName} ${lastName}`.trim().replace(/\s+/g, " ");
  const email = String(req.body.email || "")
    .trim()
    .toLowerCase();
  const phone = String(req.body.phone || "").trim();
  const role = String(req.body.role || "").trim();
  const password = String(req.body.password || "");

  if (!firstName || !lastName || fullName.length > 100) {
    return res.status(400).json({
      message: "Ad ve soyad zorunludur. Birlikte en fazla 100 karakter olabilir.",
    });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    return res.status(400).json({
      message: "Geçerli bir e-posta adresi girilmelidir.",
    });
  }

  if (phone && !/^05\d{9}$/.test(phone)) {
    return res.status(400).json({
      message: "Telefon numarası 05 ile başlayan 11 haneli bir cep numarası olmalıdır.",
    });
  }

  if (!["waiter", "admin"].includes(role)) {
    return res.status(400).json({
      message: "Personel rolü garson veya yönetici olmalıdır.",
    });
  }

  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({
      message: "Şifre 6 ile 128 karakter arasında olmalıdır.",
    });
  }

  try {
    const roleResult = await queries.resultOf(db("roles").where("name", role).select("id"));

    if (!roleResult.rowCount) {
      return res.status(400).json({
        message: "Seçilen personel rolü sistemde tanımlı değil.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await queries.resultOf(
      db("users")
        .insert({
          role_id: roleResult.rows[0].id,
          full_name: fullName,
          email,
          password_hash: passwordHash,
          phone: phone || null,
        })
        .returning(["id", "full_name", "email", "phone", "created_at"]),
    );

    res.status(201).json({
      message: "Personel hesabı oluşturuldu.",
      staff: { ...result.rows[0], role },
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Bu e-posta ile kayıtlı bir personel zaten var.",
      });
    }

    console.error("Personel hesabı oluşturulamadı:", error);
    res.status(500).json({ message: "Personel hesabı oluşturulamadı." });
  }
});

// -------------------- YÖNETİCİ RAPORLARI --------------------

module.exports = router;
