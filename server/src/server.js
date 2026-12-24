require("dotenv").config();

const app = require("./app");
const db = require("../database/knex.ts");
const { ensureProductImages } = require("../database/setup");

const PORT = process.env.PORT || 3000;

ensureProductImages(db)
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Sunucu ${PORT} portunda calisiyor.`);
    });
  })
  .catch(async (error) => {
    console.error("Ürün fotoğrafları için veritabanı hazırlanamadı:", error.message);
    await db.destroy();
    process.exitCode = 1;
  });