const express = require("express");
const cors = require("cors");
const path = require("path");
const pool = require("./db");

const app = express();

app.use(cors());
app.use(express.json());

app.use(express.static(path.join(__dirname, "../../client")));

app.get("/api/health", (req, res) => {
  res.status(200).json({
    message: "MenuMind API calisiyor",
    status: "ok",
  });
});

app.get("/api/database-check", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS current_time");

    res.status(200).json({
      message: "PostgreSQL baglantisi basarili",
      currentTime: result.rows[0].current_time,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "PostgreSQL baglantisi basarisiz",
    });
  }
});

app.get("/api/menu", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        products.id,
        products.name,
        categories.name AS category,
        products.price,
        products.description,
        COALESCE(
          array_agg(DISTINCT allergens.name)
          FILTER (WHERE allergens.name IS NOT NULL),
          ARRAY[]::VARCHAR[]
        ) AS allergens
      FROM products
      LEFT JOIN categories ON categories.id = products.category_id
      LEFT JOIN product_allergens
        ON product_allergens.product_id = products.id
      LEFT JOIN allergens ON allergens.id = product_allergens.allergen_id
      WHERE products.is_available = TRUE
      GROUP BY
        products.id,
        products.name,
        categories.name,
        products.price,
        products.description
      ORDER BY products.id;
    `);

    res.status(200).json(result.rows);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Menu verisi yuklenemedi",
    });
  }
});

module.exports = app;