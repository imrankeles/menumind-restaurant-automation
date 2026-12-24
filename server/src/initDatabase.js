require("dotenv").config({ quiet: true });
const db = require("../database/knex.ts");
const { createSchema, seedMenu } = require("../database/setup");

async function initializeDatabase() {
  if (!process.env.DB_NAME) {
    throw new Error("Kurulum için server/.env dosyasında DB_NAME tanımlanmalı.");
  }

  await db.transaction(async (trx) => {
    const existing = await trx("pg_tables")
      .withSchema("pg_catalog")
      .where("schemaname", "public")
      .first("tablename");
    if (existing) {
      throw new Error(
        "Bu veritabanında zaten tablolar var. Kurulum için yeni, boş bir veritabanı seç.",
      );
    }

    await createSchema(trx);
    await seedMenu(trx);
  });
  console.log("Veritabanı, örnek masalar ve menü hazır.");
}

initializeDatabase()
  .catch((error) => {
    console.error("Veritabanı kurulamadı:", error.message);
    process.exitCode = 1;
  })
  .finally(() => db.destroy());
