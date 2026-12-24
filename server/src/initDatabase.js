require("dotenv").config({ quiet: true });

const { readFile } = require("node:fs/promises");
const path = require("node:path");
const pool = require("./db");

const scripts = [
  "schema.sql",
  "seed.sql",
  "cuisines.sql",
  "update-menu-prices.sql",
  "recommendation-tags.sql",
];

async function initializeDatabase() {
  if (!process.env.DB_NAME) {
    throw new Error("Kurulum için server/.env dosyasında DB_NAME tanımlanmalı.");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(390731)");
    await client.query("SET LOCAL search_path TO public");

    const { rowCount } = await client.query(
      "SELECT 1 FROM pg_tables WHERE schemaname = 'public' LIMIT 1"
    );

    if (rowCount > 0) {
      throw new Error("Bu veritabanında zaten tablolar var. Kurulum için yeni, boş bir veritabanı seç.");
    }

    for (const script of scripts) {
      const sql = await readFile(path.join(__dirname, "..", "database", script), "utf8");
      await client.query(sql);
    }

    await client.query("COMMIT");
    console.log("Veritabanı, örnek masalar ve menü hazır.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

initializeDatabase()
  .catch((error) => {
    console.error("Veritabanı kurulamadı:", error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
