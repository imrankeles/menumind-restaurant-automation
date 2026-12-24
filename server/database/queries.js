const db = require("./knex.ts");

const closedStatuses = ["iptal", "odendi"];
const orderPriority = ["yeni", "hazırlanıyor", "hazır", "teslim edildi"];

// Route handlers keep their existing result contract while queries use Knex.
async function resultOf(query) {
  const result = await query;
  return Array.isArray(result)
    ? { rows: result, rowCount: result.length }
    : { rows: [], rowCount: Number(result) || 0 };
}

async function rollback(transaction) {
  if (transaction && !transaction.isCompleted()) await transaction.rollback();
}

function dateKey(value = new Date()) {
  if (typeof value === "string") return value.slice(0, 10);
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
}

const toCents = (amount) => Math.round(Number(amount) * 100);
const money = (cents) => (cents / 100).toFixed(2);

function productQuery(connection = db) {
  return connection("products")
    .leftJoin("categories", "categories.id", "products.category_id")
    .leftJoin("cuisines", "cuisines.id", "products.cuisine_id");
}

async function productAllergens(ids, connection = db) {
  const links = await connection("product_allergens as pa")
    .join("allergens as a", "a.id", "pa.allergen_id")
    .whereIn("pa.product_id", ids)
    .select("pa.product_id", "a.id", "a.name");
  const groups = new Map();
  for (const { product_id, id, name } of links) {
    if (!groups.has(product_id)) groups.set(product_id, []);
    groups.get(product_id).push({ id, name });
  }
  return groups;
}

function activeCampaignQuery(connection = db) {
  const today = dateKey();
  return connection("campaigns")
    .where({ is_active: true })
    .where("start_date", "<=", today)
    .where("end_date", ">=", today)
    .orderBy("discount_percent", "desc")
    .orderBy("end_date")
    .orderBy("id");
}

async function priceProducts(products, connection = db) {
  const campaigns = await activeCampaignQuery(connection).select(
    "id",
    "name",
    "discount_percent",
    "applies_to",
    "category_id",
    "cuisine_id",
  );
  const links = await connection("campaign_products")
    .whereIn(
      "campaign_id",
      campaigns.filter((c) => c.applies_to === "products").map((c) => c.id),
    )
    .whereIn(
      "product_id",
      products.map((p) => p.id),
    )
    .select("campaign_id", "product_id");
  const linkKeys = new Set(links.map((link) => link.campaign_id + ":" + link.product_id));
  return products.map((product) => {
    const campaign = campaigns.find(
      (c) =>
        !c.applies_to ||
        c.applies_to === "all" ||
        (c.applies_to === "cuisine" && c.cuisine_id === product.cuisine_id) ||
        (c.applies_to === "category" && c.category_id === product.category_id) ||
        (c.applies_to === "products" && linkKeys.has(c.id + ":" + product.id)),
    );
    const discount = Math.round(Number(campaign?.discount_percent || 0) * 100);
    return {
      ...product,
      original_price: product.price,
      price: money(Math.round((toCents(product.price) * (10000 - discount)) / 10000)),
      campaign_name: campaign?.name ?? null,
      discount_percent: campaign?.discount_percent ?? null,
    };
  });
}

async function getMenuProducts(cuisine = "") {
  const query = productQuery()
    .leftJoin("product_images", "product_images.product_id", "products.id")
    .where("products.is_available", true)
    .whereNotNull("categories.id")
    .whereNotNull("cuisines.id")
    .select(
      "products.id",
      "products.name",
      "products.category_id",
      "products.cuisine_id",
      "products.price",
      "products.description",
      "product_images.product_id as image_product_id",
      "categories.name as category",
      "cuisines.name as cuisine",
    );
  if (cuisine) query.where("cuisines.name", cuisine);
  const products = await query;
  const [priced, allergens] = await Promise.all([
    priceProducts(products),
    productAllergens(products.map((p) => p.id)),
  ]);
  const rank = (name) => {
    if (name === "Başlangıç") return 1;
    if (name === "Sushi" || name === "Ana Yemek") return 2;
    if (name === "Tatlı") return 3;
    if (name === "İçecek") return 4;
    return 5;
  };
  return priced
    .map(({ category_id, cuisine_id, image_product_id, ...product }) => ({
      ...product,
      image_url: image_product_id ? `/api/products/${image_product_id}/image` : null,
      allergens: (allergens.get(product.id) || []).map((a) => a.name),
    }))
    .sort((a, b) => rank(a.category) - rank(b.category) || a.id - b.id);
}

async function getPricedProduct(connection, id) {
  const products = await connection("products")
    .where({ id, is_available: true })
    .select("id", "name", "price", "category_id", "cuisine_id");
  return priceProducts(products, connection);
}

async function getAdminProducts() {
  const products = await productQuery()
    .leftJoin("product_images", "product_images.product_id", "products.id")
    .select(
      "products.id",
      "products.name",
      "products.description",
      "products.price",
      "products.is_available",
      "product_images.product_id as image_product_id",
      "products.category_id",
      "products.cuisine_id",
      "categories.name as category",
      "cuisines.name as cuisine",
    )
    .orderBy("products.id", "desc");
  const allergens = await productAllergens(products.map((p) => p.id));
  return products.map(({ image_product_id, ...product }) => ({
    ...product,
    image_url: image_product_id ? `/api/products/${image_product_id}/image` : null,
    allergens: allergens.get(product.id) || [],
  }));
}

async function getTableStates(includeReserved = false, includeToken = false) {
  const tables = await db("restaurant_tables")
    .orderBy("table_number")
    .select("id", "table_number", "capacity", "status", "qr_token");
  const counts = await db("orders")
    .whereNotIn("status", closedStatuses)
    .groupBy("restaurant_table_id")
    .select("restaurant_table_id")
    .count({ count: "*" });
  const countByTable = new Map(counts.map((row) => [row.restaurant_table_id, Number(row.count)]));
  return tables.map((table) => {
    const active_orders = countByTable.get(table.id) || 0;
    const reserved = table.status === "rezerve";
    const status = active_orders ? "dolu" : reserved ? "rezerve" : "bos";
    if (includeReserved)
      return { table_number: table.table_number, reserved, status, active_orders };
    const result = {
      id: table.id,
      table_number: table.table_number,
      capacity: table.capacity,
      status,
      active_orders,
    };
    if (includeToken) result.qr_token = table.qr_token;
    return result;
  });
}

async function syncTableStatus(tableId, connection = db) {
  const table = await connection("restaurant_tables").where("id", tableId).first("status");
  if (!table) return null;
  const active = await connection("orders")
    .where("restaurant_table_id", tableId)
    .whereNotIn("status", closedStatuses)
    .first("id");
  const status = table.status === "rezerve" ? "rezerve" : active ? "dolu" : "bos";
  const [updated] = await connection("restaurant_tables")
    .where("id", tableId)
    .update({ status })
    .returning(["id", "table_number", "status"]);
  return updated || null;
}

async function getOrders(tableId) {
  const isWaiter = tableId === undefined;
  const query = db("orders").select(
    "orders.id",
    "orders.status",
    "orders.total_amount",
    "orders.created_at",
  );
  if (isWaiter)
    query
      .join("restaurant_tables", "restaurant_tables.id", "orders.restaurant_table_id")
      .select("restaurant_tables.table_number")
      .orderBy("orders.created_at");
  else
    query
      .where("orders.restaurant_table_id", tableId)
      .whereNotIn("orders.status", closedStatuses)
      .orderBy("orders.created_at", "desc");
  const orders = await query;
  const items = await db("order_items")
    .leftJoin("products", "products.id", "order_items.product_id")
    .whereIn(
      "order_items.order_id",
      orders.map((order) => order.id),
    )
    .select("order_items.order_id", "products.name", "order_items.quantity", "order_items.note")
    .orderBy("order_items.id");
  const grouped = new Map();
  for (const { order_id, note, ...item } of items) {
    if (!grouped.has(order_id)) grouped.set(order_id, []);
    grouped.get(order_id).push(isWaiter ? { ...item, note } : item);
  }
  const results = orders.map((order) => ({ ...order, items: grouped.get(order.id) || [] }));
  if (isWaiter) {
    const rank = (status) => (orderPriority.includes(status) ? orderPriority.indexOf(status) : 4);
    results.sort((a, b) => rank(a.status) - rank(b.status));
  }
  return results;
}

async function orderSummary() {
  const rows = await db("orders").select("status").count({ count: "*" }).groupBy("status");
  const counts = Object.fromEntries(rows.map((row) => [row.status, Number(row.count)]));
  const total_orders = rows.reduce((sum, row) => sum + Number(row.count), 0);
  return [
    {
      new_orders: counts.yeni || 0,
      preparing_orders: counts["hazırlanıyor"] || 0,
      ready_orders: counts["hazır"] || 0,
      bill_requested_orders: counts["hesap istendi"] || 0,
      active_orders: total_orders - (counts.iptal || 0) - (counts.odendi || 0),
      total_orders,
    },
  ];
}

async function tableSummary() {
  const counts = {};
  for (const table of await getTableStates())
    counts[table.status] = (counts[table.status] || 0) + 1;
  return Object.entries(counts).map(([status, count]) => ({ status, count }));
}

async function revenueSummary() {
  const [payments, pending] = await Promise.all([
    db("payments").where("payment_status", "odendi").sum({ amount: "amount" }).first(),
    db("orders")
      .whereIn("status", ["teslim edildi", "hesap istendi"])
      .sum({ amount: "total_amount" })
      .first(),
  ]);
  const collected = toCents(payments.amount || 0);
  const waiting = toCents(pending.amount || 0);
  return [
    {
      collected_revenue: money(collected),
      pending_revenue: money(waiting),
      total_revenue: money(collected + waiting),
    },
  ];
}

async function getCampaignList() {
  const rows = await db("campaigns")
    .select("id", "name", "description", "discount_percent", "start_date", "end_date", "is_active")
    .orderBy("is_active", "desc")
    .orderBy("start_date", "desc")
    .orderBy("id", "desc");
  const today = dateKey();
  return rows.map((row) => {
    const start_date = dateKey(row.start_date);
    const end_date = dateKey(row.end_date);
    const campaign_status = !row.is_active
      ? "pasif"
      : start_date > today
        ? "yakında"
        : end_date < today
          ? "süresi doldu"
          : "aktif";
    return { ...row, start_date, end_date, campaign_status };
  });
}

async function paymentOverview() {
  const [row] = await db("payments")
    .where("payment_status", "odendi")
    .count({ payment_count: "*" })
    .sum({ total_revenue: "amount" })
    .avg({ average_payment: "amount" });
  return [
    {
      payment_count: Number(row.payment_count),
      total_revenue: row.total_revenue || "0",
      average_payment: row.average_payment || "0",
    },
  ];
}

async function cancellations() {
  const [row] = await db("orders")
    .where("status", "iptal")
    .count({ cancelled_orders: "*" })
    .sum({ cancelled_amount: "total_amount" });
  return [
    {
      cancelled_orders: Number(row.cancelled_orders),
      cancelled_amount: row.cancelled_amount || "0",
    },
  ];
}

async function dailySales() {
  const rows = await db("payments").where("payment_status", "odendi").select("amount", "paid_at");
  const dates = new Map();
  for (const row of rows) {
    const day = dateKey(row.paid_at);
    const aggregate = dates.get(day) || { cents: 0, payment_count: 0 };
    aggregate.cents += toCents(row.amount);
    aggregate.payment_count++;
    dates.set(day, aggregate);
  }
  return [...dates.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 7)
    .map(([date, item]) => ({
      sales_date: date.split("-").reverse().join("."),
      revenue: money(item.cents),
      payment_count: item.payment_count,
    }));
}

async function topProducts() {
  const rows = await db("order_items")
    .join("orders", "orders.id", "order_items.order_id")
    .join("payments", "payments.order_id", "orders.id")
    .join("products", "products.id", "order_items.product_id")
    .where("payments.payment_status", "odendi")
    .select("products.id", "products.name", "order_items.quantity", "order_items.unit_price");
  const groups = new Map();
  for (const row of rows) {
    const item = groups.get(row.id) || { name: row.name, total_quantity: 0, cents: 0 };
    item.total_quantity += row.quantity;
    item.cents += row.quantity * toCents(row.unit_price);
    groups.set(row.id, item);
  }
  return [...groups.values()]
    .sort((a, b) => b.total_quantity - a.total_quantity || b.cents - a.cents)
    .slice(0, 5)
    .map(({ cents, ...item }) => ({ ...item, total_revenue: money(cents) }));
}

module.exports = {
  resultOf,
  rollback,
  productQuery,
  getMenuProducts,
  getPricedProduct,
  getAdminProducts,
  getTableStates,
  syncTableStatus,
  getOrders,
  orderSummary,
  tableSummary,
  revenueSummary,
  activeCampaignQuery,
  getCampaignList,
  paymentOverview,
  cancellations,
  dailySales,
  topProducts,
};
