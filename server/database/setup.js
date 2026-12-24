const menu = require("./menu-seed.json");

async function ensureProductImages(db) {
  if (await db.schema.hasTable("product_images")) return;
  await db.schema.createTable("product_images", (t) => {
    t.integer("product_id").primary().references("products.id").onDelete("CASCADE");
    t.string("content_type", 30).notNullable().checkIn(["image/jpeg", "image/png", "image/webp"]);
    t.binary("content").notNullable();
  });
}

async function createSchema(db) {
  const schema = db.schema;
  await schema.createTable("roles", (t) => {
    t.increments("id").primary();
    t.string("name", 30).notNullable().unique();
  });
  await db.schema.createTable("users", (t) => {
    t.increments("id").primary();
    t.integer("role_id").notNullable().references("roles.id");
    t.string("full_name", 100).notNullable();
    t.string("email", 120).notNullable().unique();
    t.text("password_hash").notNullable();
    t.string("phone", 20);
    t.timestamp("created_at", { useTz: false }).defaultTo(db.fn.now());
  });
  await db.schema.createTable("restaurant_tables", (t) => {
    t.increments("id").primary();
    t.integer("table_number").notNullable().unique();
    t.integer("capacity").notNullable().checkPositive();
    t.uuid("qr_token").notNullable().unique().defaultTo(db.fn.uuid());
    t.string("status", 20).notNullable().defaultTo("bos").checkIn(["bos", "dolu", "rezerve"]);
  });
  for (const name of ["categories", "cuisines", "allergens", "recommendation_tags"]) {
    await db.schema.createTable(name, (t) => {
      t.increments("id").primary();
      t.string("name", name === "recommendation_tags" ? 50 : 80)
        .notNullable()
        .unique();
    });
  }
  await db.schema.createTable("products", (t) => {
    t.increments("id").primary();
    t.integer("category_id").references("categories.id");
    t.integer("cuisine_id").references("cuisines.id");
    t.string("name", 120).notNullable();
    t.text("description");
    t.decimal("price", 10, 2).notNullable().checkBetween([0, 99999999.99]);
    t.boolean("is_available").notNullable().defaultTo(true);
    t.timestamp("created_at", { useTz: false }).defaultTo(db.fn.now());
  });
  await ensureProductImages(db);
  for (const [name, column, target] of [
    ["product_allergens", "allergen_id", "allergens"],
    ["product_recommendation_tags", "recommendation_tag_id", "recommendation_tags"],
  ]) {
    await db.schema.createTable(name, (t) => {
      t.integer("product_id").references("products.id").onDelete("CASCADE");
      t.integer(column)
        .references(target + ".id")
        .onDelete("CASCADE");
      t.primary(["product_id", column]);
    });
  }
  await db.schema.createTable("orders", (t) => {
    t.increments("id").primary();
    t.integer("customer_id").references("users.id");
    t.integer("waiter_id").references("users.id");
    t.integer("restaurant_table_id").notNullable().references("restaurant_tables.id");
    t.string("status", 30)
      .notNullable()
      .defaultTo("yeni")
      .checkIn([
        "yeni",
        "hazırlanıyor",
        "hazır",
        "teslim edildi",
        "hesap istendi",
        "odendi",
        "iptal",
      ]);
    t.decimal("total_amount", 10, 2).notNullable().defaultTo(0);
    t.string("payment_status", 20)
      .notNullable()
      .defaultTo("bekliyor")
      .checkIn(["bekliyor", "odendi"]);
    t.string("payment_method", 30);
    t.timestamp("created_at", { useTz: false }).defaultTo(db.fn.now());
    t.timestamp("closed_at", { useTz: false });
    t.index(["restaurant_table_id", "status"]);
  });
  await db.schema.createTable("order_items", (t) => {
    t.increments("id").primary();
    t.integer("order_id").notNullable().references("orders.id").onDelete("CASCADE").index();
    t.integer("product_id").notNullable().references("products.id");
    t.integer("quantity").notNullable().checkPositive();
    t.decimal("unit_price", 10, 2).notNullable().checkBetween([0, 99999999.99]);
    t.text("note");
  });
  await db.schema.createTable("reviews", (t) => {
    t.increments("id").primary();
    t.integer("customer_id").notNullable().references("users.id");
    t.integer("product_id").references("products.id");
    t.integer("rating").notNullable().checkBetween([1, 5]);
    t.text("comment");
    t.timestamp("created_at", { useTz: false }).defaultTo(db.fn.now());
  });
  await db.schema.createTable("payments", (t) => {
    t.increments("id").primary();
    t.integer("order_id").notNullable().unique().references("orders.id");
    t.decimal("amount", 10, 2).notNullable().checkBetween([0, 99999999.99]);
    t.string("payment_method", 30).notNullable();
    t.string("payment_status", 20).notNullable();
    t.string("card_last4", 4).checkRegex("^[0-9]{4}$");
    t.string("payment_reference", 100).notNullable().unique();
    t.timestamp("paid_at", { useTz: true }).notNullable().defaultTo(db.fn.now());
  });
  await db.schema.createTable("user_sessions", (t) => {
    t.string("sid").primary();
    t.json("sess").notNullable();
    t.timestamp("expire", { useTz: false, precision: 6 }).notNullable().index();
  });
  await db.schema.createTable("campaigns", (t) => {
    t.increments("id").primary();
    t.string("name", 120).notNullable();
    t.text("description");
    t.decimal("discount_percent", 5, 2).notNullable().checkBetween([0.01, 100]);
    t.date("start_date").notNullable();
    t.date("end_date").notNullable();
    t.boolean("is_active").notNullable().defaultTo(true);
    t.string("applies_to", 20)
      .notNullable()
      .defaultTo("all")
      .checkIn(["all", "cuisine", "category", "products"]);
    t.integer("cuisine_id").references("cuisines.id");
    t.integer("category_id").references("categories.id");
  });
  await db.schema.createTable("campaign_products", (t) => {
    t.integer("campaign_id").notNullable().references("campaigns.id").onDelete("CASCADE");
    t.integer("product_id").notNullable().references("products.id").onDelete("CASCADE");
    t.primary(["campaign_id", "product_id"]);
  });
}

async function seedMenu(db) {
  async function insertNames(table, values) {
    const rows = await db(table)
      .insert(values.map((name) => ({ name })))
      .returning(["id", "name"]);
    return new Map(rows.map((row) => [row.name, row.id]));
  }
  await insertNames("roles", ["waiter", "admin"]);
  const categories = await insertNames("categories", [
    "Sushi",
    "Ana Yemek",
    "Başlangıç",
    "İçecek",
    "Tatlı",
  ]);
  const cuisines = await insertNames("cuisines", [
    "Asya Mutfağı",
    "Türk Mutfağı",
    "İtalyan Mutfağı",
  ]);
  const allergens = await insertNames("allergens", [
    "Gluten",
    "Kabuklu deniz ürünü",
    "Soya",
    "Süt ürünü",
    "Balık",
    "Yer fıstığı",
    "Yumurta",
    "Kabuklu yemişler",
  ]);
  const tags = await insertNames("recommendation_tags", ["hafif", "doyurucu", "vegan", "pisimis"]);
  for (const product of menu) {
    const [row] = await db("products")
      .insert({
        name: product.name,
        description: product.description,
        price: product.price,
        category_id: categories.get(product.category),
        cuisine_id: cuisines.get(product.cuisine),
      })
      .returning("id");
    if (product.allergens.length) {
      await db("product_allergens").insert(
        product.allergens.map((name) => ({
          product_id: row.id,
          allergen_id: allergens.get(name),
        })),
      );
    }
    if (product.tags.length) {
      await db("product_recommendation_tags").insert(
        product.tags.map((name) => ({
          product_id: row.id,
          recommendation_tag_id: tags.get(name),
        })),
      );
    }
  }
  await db("restaurant_tables").insert(
    [2, 2, 4, 4, 6, 6].map((capacity, index) => ({
      table_number: index + 1,
      capacity,
      status: index === 3 ? "rezerve" : "bos",
    })),
  );
}

module.exports = { createSchema, seedMenu, ensureProductImages };
