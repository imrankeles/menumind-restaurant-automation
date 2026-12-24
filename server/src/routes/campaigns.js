const router = require("express").Router();
const db = require("../../database/knex.ts");
const queries = require("../../database/queries");
const { requireRole } = require("../middleware/auth");
const { validate } = require("../middleware/validation");

router.get("/api/campaigns/active", async (req, res) => {
  try {
    const result = await queries.resultOf(
      queries
        .activeCampaignQuery()
        .select("id", "name", "description", "discount_percent", "start_date", "end_date")
        .limit(1),
    );

    res.json({
      campaign: result.rows[0] || null,
    });
  } catch (error) {
    console.error("Aktif kampanya getirme hatası:", error);
    res.status(500).json({
      message: "Aktif kampanya bilgisi alınamadı.",
    });
  }
});

router.get("/api/admin/campaigns", requireRole("admin"), async (req, res) => {
  try {
    const result = await queries.resultOf(queries.getCampaignList());

    res.json({ campaigns: result.rows });
  } catch (error) {
    console.error("Kampanya listesi hatası:", error);
    res.status(500).json({
      message: "Kampanyalar alınamadı.",
    });
  }
});
router.get("/api/admin/campaign-form-data", requireRole("admin"), async (req, res) => {
  try {
    const [cuisinesResult, categoriesResult, productsResult] = await Promise.all([
      queries.resultOf(db("cuisines").select("id", "name").orderBy("name")),
      queries.resultOf(db("categories").select("id", "name").orderBy("name")),
      queries.resultOf(
        queries
          .productQuery()
          .where("products.is_available", true)
          .select(
            "products.id",
            "products.name",
            "cuisines.name as cuisine",
            "categories.name as category",
          )
          .orderBy("products.name"),
      ),
    ]);

    res.json({
      cuisines: cuisinesResult.rows,
      categories: categoriesResult.rows,
      products: productsResult.rows,
    });
  } catch (error) {
    console.error("Kampanya form verileri hatası:", error);
    res.status(500).json({
      message: "Kampanya form bilgileri alınamadı.",
    });
  }
});

router.post("/api/admin/campaigns", requireRole("admin"), validate("campaign"), async (req, res) => {
  const name = String(req.body.name || "").trim();
  const description = String(req.body.description || "").trim();
  const discountPercent = Number(req.body.discountPercent);
  const startDate = String(req.body.startDate || "");
  const endDate = String(req.body.endDate || "");
  const appliesTo = String(req.body.appliesTo || "all");

  const cuisineId = Number(req.body.cuisineId);
  const categoryId = Number(req.body.categoryId);

  const productIds = [
    ...new Set(
      (Array.isArray(req.body.productIds) ? req.body.productIds : [])
        .map(Number)
        .filter((id) => Number.isInteger(id)),
    ),
  ];

  const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate);

  const validScopes = ["all", "cuisine", "category", "products"];

  if (
    !name ||
    !Number.isFinite(discountPercent) ||
    discountPercent <= 0 ||
    discountPercent > 100 ||
    !isValidDate ||
    endDate < startDate ||
    !validScopes.includes(appliesTo)
  ) {
    return res.status(400).json({
      message: "Kampanya bilgilerini eksiksiz ve doğru gir.",
    });
  }

  if (appliesTo === "cuisine" && (!Number.isInteger(cuisineId) || cuisineId < 1)) {
    return res.status(400).json({
      message: "Kampanya için bir mutfak seçmelisin.",
    });
  }

  if (appliesTo === "category" && (!Number.isInteger(categoryId) || categoryId < 1)) {
    return res.status(400).json({
      message: "Kampanya için bir kategori seçmelisin.",
    });
  }

  if (appliesTo === "products" && productIds.length === 0) {
    return res.status(400).json({
      message: "Kampanya için en az bir ürün seçmelisin.",
    });
  }

  const client = await db.transaction();

  try {
    const campaignResult = await queries.resultOf(
      client("campaigns")
        .insert({
          name,
          description: description || null,
          discount_percent: discountPercent,
          start_date: startDate,
          end_date: endDate,
          is_active: true,
          applies_to: appliesTo,
          cuisine_id: appliesTo === "cuisine" ? cuisineId : null,
          category_id: appliesTo === "category" ? categoryId : null,
        })
        .returning(["id", "name", "discount_percent", "applies_to"]),
    );

    const campaign = campaignResult.rows[0];

    if (appliesTo === "products") {
      await client("campaign_products")
        .insert(productIds.map((id) => ({ campaign_id: campaign.id, product_id: id })))
        .onConflict(["campaign_id", "product_id"])
        .ignore();
    }

    await client.commit();

    res.status(201).json({
      message: "Kampanya oluşturuldu.",
      campaign,
    });
  } catch (error) {
    await queries.rollback(client);
    if (error.code === "23503") return res.status(400).json({ message: "Kampanya için seçilen kayıt bulunamadı." });
    console.error("Kampanya oluşturma hatası:", error);
    res.status(500).json({
      message: "Kampanya oluşturulamadı.",
    });
  }
});

router.patch("/api/admin/campaigns/:id/status", requireRole("admin"), validate("campaignStatus"), async (req, res) => {
  const campaignId = Number(req.params.id);
  const { isActive } = req.body;

  if (!Number.isInteger(campaignId) || typeof isActive !== "boolean") {
    return res.status(400).json({
      message: "Geçerli kampanya ve durum bilgisi gönderilmelidir.",
    });
  }

  try {
    const result = await queries.resultOf(
      db("campaigns")
        .where("id", campaignId)
        .update({ is_active: isActive })
        .returning(["id", "name", "is_active"]),
    );

    if (!result.rowCount) {
      return res.status(404).json({
        message: "Kampanya bulunamadı.",
      });
    }

    res.json({
      message: isActive ? "Kampanya aktifleştirildi." : "Kampanya pasifleştirildi.",
      campaign: result.rows[0],
    });
  } catch (error) {
    console.error("Kampanya durumu güncelleme hatası:", error);
    res.status(500).json({
      message: "Kampanya durumu güncellenemedi.",
    });
  }
});

// -------------------- PERSONEL YÖNETİMİ --------------------

module.exports = router;
