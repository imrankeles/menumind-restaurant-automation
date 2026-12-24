const router = require("express").Router();
const db = require("../../database/knex.ts");
const queries = require("../../database/queries");
const { requireRole } = require("../middleware/auth");
const { validate, validateProductImage } = require("../middleware/validation");

router.get("/api/admin/products", requireRole("admin"), async (req, res) => {
  try {
    const result = await queries.resultOf(
      queries
        .productQuery()
        .select(
          "products.id",
          "products.name",
          "products.description",
          "products.price",
          "products.is_available",
          "categories.name as category",
          "cuisines.name as cuisine",
        )
        .orderBy(["cuisines.name", "categories.name", "products.name"]),
    );

    res.json({ products: result.rows });
  } catch (error) {
    console.error("Yönetici ürün listesi hatası:", error);
    res.status(500).json({
      message: "Ürünler alınamadı.",
    });
  }
});

router.patch("/api/admin/products/:id/availability", requireRole("admin"), validate("availability"), async (req, res) => {
  const productId = Number(req.params.id);
  const { isAvailable } = req.body;

  if (!Number.isInteger(productId) || typeof isAvailable !== "boolean") {
    return res.status(400).json({
      message: "Geçerli ürün ve satış durumu gönderilmelidir.",
    });
  }

  try {
    const result = await queries.resultOf(
      db("products")
        .where("id", productId)
        .update({ is_available: isAvailable })
        .returning(["id", "name", "is_available"]),
    );

    if (!result.rowCount) {
      return res.status(404).json({
        message: "Ürün bulunamadı.",
      });
    }

    res.json({
      message: "Ürünün satış durumu güncellendi.",
      product: result.rows[0],
    });
  } catch (error) {
    console.error("Ürün satış durumu güncelleme hatası:", error);
    res.status(500).json({
      message: "Ürün satış durumu güncellenemedi.",
    });
  }
});

router.get("/api/admin/product-form-data", requireRole("admin"), async (req, res) => {
  try {
    const [categoriesResult, cuisinesResult, allergensResult] = await Promise.all([
      queries.resultOf(db("categories").select("id", "name").orderBy("name")),
      queries.resultOf(db("cuisines").select("id", "name").orderBy("name")),
      queries.resultOf(db("allergens").select("id", "name").orderBy("name")),
    ]);

    res.json({
      categories: categoriesResult.rows,
      cuisines: cuisinesResult.rows,
      allergens: allergensResult.rows,
    });
  } catch (error) {
    console.error("Ürün form verileri hatası:", error);
    res.status(500).json({
      message: "Ürün form bilgileri alınamadı.",
    });
  }
});

router.get("/api/admin/product-management", requireRole("admin"), async (req, res) => {
  try {
    const result = await queries.resultOf(queries.getAdminProducts());

    res.json({ products: result.rows });
  } catch (error) {
    console.error("Gelişmiş ürün listesi hatası:", error);
    res.status(500).json({
      message: "Ürünler alınamadı.",
    });
  }
});

router.post("/api/admin/products", requireRole("admin"), validate("product"), validateProductImage, async (req, res) => {
  const { name, description, price, categoryId, cuisineId, allergenIds = [] } = req.body;

  const cleanName = String(name || "").trim();
  const numericPrice = Number(price);
  const numericCategoryId = Number(categoryId);
  const numericCuisineId = Number(cuisineId);

  if (
    !cleanName ||
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0 ||
    !Number.isInteger(numericCategoryId) ||
    !Number.isInteger(numericCuisineId)
  ) {
    return res.status(400).json({
      message: "Ürün adı, fiyatı, kategori ve mutfak bilgisi zorunludur.",
    });
  }

  const client = await db.transaction();

  try {
    const productResult = await queries.resultOf(
      client("products")
        .insert({
          name: cleanName,
          description: String(description || "").trim() || null,
          price: numericPrice,
          category_id: numericCategoryId,
          cuisine_id: numericCuisineId,
          is_available: true,
        })
        .returning(["id", "name"]),
    );

    const product = productResult.rows[0];
    if (req.productImage) {
      await client("product_images").insert({ product_id: product.id, ...req.productImage });
    }
    const uniqueAllergenIds = [
      ...new Set(
        allergenIds
          .map((allergenId) => Number(allergenId))
          .filter((allergenId) => Number.isInteger(allergenId)),
      ),
    ];

    for (const allergenId of uniqueAllergenIds) {
      await client("product_allergens")
        .insert({ product_id: product.id, allergen_id: allergenId })
        .onConflict(["product_id", "allergen_id"])
        .ignore();
    }

    await client.commit();

    res.status(201).json({
      message: "Yeni ürün başarıyla eklendi.",
      product,
    });
  } catch (error) {
    await queries.rollback(client);
    if (error.code === "23503") return res.status(400).json({ message: "Seçilen kategori, mutfak veya alerjen bulunamadı." });
    console.error("Ürün ekleme hatası:", error);
    res.status(500).json({
      message: "Ürün eklenemedi.",
    });
  }
});

router.put("/api/admin/products/:id", requireRole("admin"), validate("productEdit"), validateProductImage, async (req, res) => {
  const productId = Number(req.params.id);

  const { name, description, price, categoryId, cuisineId, allergenIds = [] } = req.body;

  const cleanName = String(name || "").trim();
  const numericPrice = Number(price);
  const numericCategoryId = Number(categoryId);
  const numericCuisineId = Number(cuisineId);

  if (
    !Number.isInteger(productId) ||
    !cleanName ||
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0 ||
    !Number.isInteger(numericCategoryId) ||
    !Number.isInteger(numericCuisineId)
  ) {
    return res.status(400).json({
      message: "Ürün bilgilerini eksiksiz ve doğru gir.",
    });
  }

  const client = await db.transaction();

  try {
    const productResult = await queries.resultOf(
      client("products")
        .where("id", productId)
        .update({
          name: cleanName,
          description: String(description || "").trim() || null,
          price: numericPrice,
          category_id: numericCategoryId,
          cuisine_id: numericCuisineId,
        })
        .returning(["id", "name"]),
    );

    if (!productResult.rowCount) {
      await queries.rollback(client);
      return res.status(404).json({
        message: "Düzenlenecek ürün bulunamadı.",
      });
    }

    if (req.productImage) {
      await client("product_images")
        .insert({ product_id: productId, ...req.productImage })
        .onConflict("product_id")
        .merge();
    }
    await client("product_allergens").where("product_id", productId).del();

    const uniqueAllergenIds = [
      ...new Set(
        allergenIds
          .map((allergenId) => Number(allergenId))
          .filter((allergenId) => Number.isInteger(allergenId)),
      ),
    ];

    for (const allergenId of uniqueAllergenIds) {
      await client("product_allergens")
        .insert({ product_id: productId, allergen_id: allergenId })
        .onConflict(["product_id", "allergen_id"])
        .ignore();
    }

    await client.commit();

    res.json({
      message: "Ürün bilgileri güncellendi.",
      product: productResult.rows[0],
    });
  } catch (error) {
    await queries.rollback(client);
    if (error.code === "23503") return res.status(400).json({ message: "Seçilen kategori, mutfak veya alerjen bulunamadı." });
    console.error("Ürün düzenleme hatası:", error);
    res.status(500).json({
      message: "Ürün güncellenemedi.",
    });
  }
});

router.delete("/api/admin/products/:id", requireRole("admin"), validate("productId"), async (req, res) => {
  const productId = Number(req.params.id);

  if (!Number.isInteger(productId)) {
    return res.status(400).json({
      message: "Geçerli bir ürün seçilmelidir.",
    });
  }

  try {
    const result = await queries.resultOf(
      db("products")
        .where("id", productId)
        .update({ is_available: false })
        .returning(["id", "name"]),
    );

    if (!result.rowCount) {
      return res.status(404).json({
        message: "Ürün bulunamadı.",
      });
    }

    res.json({
      message: "Ürün menüden kaldırıldı. Geçmiş sipariş kayıtları korunmuştur.",
      product: result.rows[0],
    });
  } catch (error) {
    console.error("Ürün kaldırma hatası:", error);
    res.status(500).json({
      message: "Ürün menüden kaldırılamadı.",
    });
  }
});
// -------------------- MASA VE QR YÖNETİMİ --------------------

module.exports = router;
