const router = require("express").Router();
const db = require("../../database/knex.ts");
const queries = require("../../database/queries");
const OpenAI = require("openai");
const { getMenuProducts } = queries;
const openai = process.env.OPENAI_API_KEY?.trim()
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;
const { validate } = require("../middleware/validation");

function parseAiAnswer(text) {
  const cleanedText = text
    .replace(/^```json/i, "")
    .replace(/^```/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    const result = JSON.parse(cleanedText);

    return {
      reply: String(result.reply || "Sana yardımcı olabilirim."),
      productIds: Array.isArray(result.productIds) ? result.productIds.map(Number) : [],
    };
  } catch {
    return {
      reply: text || "Şu anda yanıt oluşturamadım. Tekrar deneyebilirsin.",
      productIds: [],
    };
  }
}

router.get("/api/health", (req, res) => {
  res.json({
    message: "MenuMind API calisiyor",
    status: "ok",
  });
});

router.get("/api/database-check", async (req, res) => {
  try {
    const result = await queries.resultOf(
      db
        .select(db.fn.now())
        .then((rows) => rows.map((row) => ({ current_time: row.current_timestamp }))),
    );

    res.json({
      message: "PostgreSQL baglantisi basarili",
      currentTime: result.rows[0].current_time,
    });
  } catch (error) {
    res.status(500).json({
      message: "PostgreSQL baglantisi kurulamadi",
    });
  }
});

router.get("/api/cuisines", async (req, res) => {
  try {
    const result = await queries.resultOf(db("cuisines").select("id", "name").orderBy("id"));

    res.json(result.rows);
  } catch (error) {
    res.status(500).json({
      message: "Mutfaklar getirilemedi.",
    });
  }
});

router.get("/api/products/:id/image", validate("productId"), async (req, res) => {
  try {
    const image = await db("product_images").where("product_id", req.params.id).first("content_type", "content");
    if (!image) return res.sendStatus(404);
    res.type(image.content_type).send(image.content);
  } catch (error) {
    res.status(500).json({ message: "Ürün fotoğrafı getirilemedi." });
  }
});

router.get("/api/menu", validate("menu"), async (req, res) => {
  try {
    const products = await getMenuProducts(req.query.cuisine || "");
    res.json(products);
  } catch (error) {
    res.status(500).json({
      message: "Menü ürünleri getirilemedi.",
    });
  }
});

router.post("/api/chat", validate("chat"), async (req, res) => {
  if (!openai) {
    return res.status(503).json({
      message: "Menü asistanı şu anda kullanılamıyor.",
    });
  }

  const message = req.body.message?.trim();

  if (!message) {
    return res.status(400).json({
      message: "Lütfen bir mesaj yaz.",
    });
  }

  try {
    const products = await getMenuProducts();

    const menuContext = products.map((product) => ({
      id: product.id,
      name: product.name,
      cuisine: product.cuisine,
      category: product.category,
      price: product.price,
      description: product.description,
      allergens: product.allergens,
    }));

    const response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-5.6-luna",
      instructions: `
Sen MenuMind isimli bir restoranın Türkçe konuşan menü asistanısın.

Görevin müşterinin doğal dilde yazdığı isteği anlamak ve SADECE aşağıdaki gerçek menü ürünlerini kullanarak yardımcı olmaktır.

Kurallar:
- Türkçe, sıcak, kısa ve yardımcı bir üslupla cevap ver.
- Kullanıcı ne yazarsa yazsın isteğini anlamaya çalış.
- Menüde olmayan bir ürün istenirse, ürünün menüde olmadığını açıkça söyle.
- Menüde yoksa, benzer veya isteğe uygun gerçek ürünleri öner.
- Alerjen sorularında yalnızca menü bilgisinde yer alan alerjenleri kullan.
- Kesin sağlık veya alerji güvenliği garantisi verme; şüpheli alerjilerde restoran personeline danışmasını öner.
- En fazla 3 ürün öner.
- Sadece aşağıdaki menüdeki id değerlerini kullan.
- Kullanıcı genel bir soru sorarsa, yine restoran ve menü bağlamında nazikçe yanıt ver.
- Yanıtını SADECE geçerli JSON biçiminde üret. Markdown, açıklama veya kod bloğu ekleme.

Yanıt biçimi:
{
  "reply": "Müşteriye verilecek Türkçe cevap",
  "productIds": [1, 2]
}

Güncel menü:
${JSON.stringify(menuContext)}
      `,
      input: message,
    });

    const aiAnswer = parseAiAnswer(response.output_text);

    const recommendedProducts = aiAnswer.productIds
      .slice(0, 3)
      .map((id) => products.find((product) => product.id === id))
      .filter(Boolean);

    res.json({
      reply: aiAnswer.reply,
      recommendations: recommendedProducts,
    });
  } catch (error) {
    console.error("Yapay zeka hatasi:", error.message);

    res.status(500).json({
      message: "Asistan şu anda yanıt veremiyor. Lütfen birkaç saniye sonra tekrar dene.",
    });
  }
});

module.exports = router;
