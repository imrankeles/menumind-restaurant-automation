const express = require("express");
const cors = require("cors");
const path = require("path");
const OpenAI = require("openai");
const pool = require("./db");
const QRCode = require("qrcode");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const bcrypt = require("bcryptjs");
const { randomUUID } = require("crypto");

const app = express();
app.use(
  session({
    store: new PgSession({
      pool,
      tableName: "user_sessions",
      createTableIfMissing: true
    }),
    name: "menumind.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: 1000 * 60 * 60 * 8
    }
  })
);

const openai = process.env.OPENAI_API_KEY?.trim()
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

app.use(cors());
app.use(express.json());

const clientDirectory = path.join(__dirname, "../../client");

function dashboardPathFor(user) {
  return user?.role === "admin" ? "/yonetici" : "/garson";
}

function requirePageRole(...allowedRoles) {
  return (req, res, next) => {
    const user = req.session.user;

    if (!user) {
      const returnTo = encodeURIComponent(req.originalUrl);
      return res.redirect(`/giris?returnTo=${returnTo}`);
    }

    if (!allowedRoles.includes(user.role)) {
      return res.redirect(dashboardPathFor(user));
    }

    next();
  };
}

function sendClientPage(fileName) {
  return (_req, res) => res.sendFile(path.join(clientDirectory, fileName));
}

async function syncTableStatus(tableId, databaseClient = pool) {
  const result = await databaseClient.query(
    `
      UPDATE restaurant_tables AS restaurant_table
      SET status = CASE
        WHEN restaurant_table.status = 'rezerve' THEN 'rezerve'
        WHEN EXISTS (
          SELECT 1
          FROM orders
          WHERE orders.restaurant_table_id = restaurant_table.id
            AND orders.status NOT IN ('iptal', 'odendi')
        ) THEN 'dolu'
        ELSE 'bos'
      END
      WHERE restaurant_table.id = $1
      RETURNING id, table_number, status
    `,
    [tableId]
  );

  return result.rows[0] || null;
}

const tableStatesCte = `
  WITH table_counts AS (
    SELECT
      restaurant_tables.id,
      restaurant_tables.table_number,
      restaurant_tables.capacity,
      restaurant_tables.qr_token,
      restaurant_tables.status = 'rezerve' AS reserved,
      COUNT(orders.id) FILTER (
        WHERE orders.status NOT IN ('iptal', 'odendi')
      )::integer AS active_orders
    FROM restaurant_tables
    LEFT JOIN orders ON orders.restaurant_table_id = restaurant_tables.id
    GROUP BY restaurant_tables.id
  ),
  table_states AS (
    SELECT table_counts.*, CASE
      WHEN active_orders > 0 THEN 'dolu'
      WHEN reserved THEN 'rezerve'
      ELSE 'bos'
    END AS status
    FROM table_counts
  )
`;

// Uygulamanın okunabilir, merkezi sayfa rotaları.
app.get(["/", "/ana-sayfa"], sendClientPage("index.html"));

app.get(["/giris", "/login.html"], (req, res) => {
  if (req.session.user) {
    return res.redirect(dashboardPathFor(req.session.user));
  }

  return res.sendFile(path.join(clientDirectory, "login.html"));
});

app.get(
  ["/garson", "/waiter.html"],
  requirePageRole("waiter", "admin"),
  sendClientPage("waiter.html")
);

app.get(
  ["/yonetici", "/admin.html"],
  requirePageRole("admin"),
  sendClientPage("admin.html")
);

app.use(express.static(path.join(__dirname, "../../client")));

const campaignPriceJoin = `
  LEFT JOIN LATERAL (
    SELECT campaigns.id, campaigns.name, campaigns.discount_percent
    FROM campaigns
    WHERE campaigns.is_active = TRUE
      AND CURRENT_DATE BETWEEN campaigns.start_date AND campaigns.end_date
      AND (
        COALESCE(campaigns.applies_to, 'all') = 'all'
        OR (campaigns.applies_to = 'cuisine' AND campaigns.cuisine_id = products.cuisine_id)
        OR (campaigns.applies_to = 'category' AND campaigns.category_id = products.category_id)
        OR (campaigns.applies_to = 'products' AND EXISTS (
          SELECT 1 FROM campaign_products
          WHERE campaign_products.campaign_id = campaigns.id
            AND campaign_products.product_id = products.id
        ))
      )
    ORDER BY campaigns.discount_percent DESC, campaigns.end_date ASC, campaigns.id ASC
    LIMIT 1
  ) AS campaign ON TRUE
`;

const effectiveProductPrice = `
  ROUND(products.price * (100 - COALESCE(campaign.discount_percent, 0)) / 100, 2)
`;

async function getMenuProducts(cuisine = "") {
  const values = [];
  let cuisineFilter = "";

  if (cuisine) {
    values.push(cuisine);
    cuisineFilter = "AND cuisines.name = $1";
  }

  const result = await pool.query(
    `
      SELECT
        products.id,
        products.name,
        categories.name AS category,
        cuisines.name AS cuisine,
        ${effectiveProductPrice} AS price,
        products.price AS original_price,
        campaign.name AS campaign_name,
        campaign.discount_percent,
        products.description,
        COALESCE(
          json_agg(DISTINCT allergens.name)
          FILTER (WHERE allergens.id IS NOT NULL),
          '[]'::json
        ) AS allergens
      FROM products
      JOIN categories ON categories.id = products.category_id
      JOIN cuisines ON cuisines.id = products.cuisine_id
      LEFT JOIN product_allergens
        ON product_allergens.product_id = products.id
      LEFT JOIN allergens
        ON allergens.id = product_allergens.allergen_id
      ${campaignPriceJoin}
      WHERE products.is_available = TRUE
      ${cuisineFilter}
      GROUP BY
        products.id,
        categories.name,
        cuisines.name,
        campaign.name,
        campaign.discount_percent
      ORDER BY
        CASE categories.name
          WHEN 'Başlangıç' THEN 1
          WHEN 'Sushi' THEN 2
          WHEN 'Ana Yemek' THEN 2
          WHEN 'Tatlı' THEN 3
          WHEN 'İçecek' THEN 4
          ELSE 5
        END,
        products.id;
    `,
    values
  );

  return result.rows;
}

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
      productIds: Array.isArray(result.productIds)
        ? result.productIds.map(Number)
        : [],
    };
  } catch {
    return {
      reply: text || "Şu anda yanıt oluşturamadım. Tekrar deneyebilirsin.",
      productIds: [],
    };
  }
}
app.get("/api/tables/qr/:token", async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          id,
          table_number,
          capacity,
          status
        FROM restaurant_tables
        WHERE qr_token = $1
      `,
      [req.params.token]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Geçersiz QR kodu veya masa bulunamadı.",
      });
    }

    const table = result.rows[0];

    res.json({
      message: "Masa bulundu.",
      table: {
        id: table.id,
        tableNumber: table.table_number,
        capacity: table.capacity,
        status: table.status,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "Masa bilgisi getirilemedi.",
    });
  }
});
async function sendTableQrCode(req, res, shouldDownload = false) {
  try {
    const result = await pool.query(
      `
        SELECT
          table_number,
          qr_token
        FROM restaurant_tables
        WHERE table_number = $1
      `,
      [req.params.tableNumber]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Masa bulunamadı.",
      });
    }

    const table = result.rows[0];

    const qrLink =
      `${req.protocol}://${req.get("host")}` +
      `/?table=${table.qr_token}`;

    const qrImage = await QRCode.toBuffer(qrLink, {
      type: "png",
      width: 320,
      margin: 2,
      color: {
        dark: "#19372f",
        light: "#fffaf5",
      },
    });

    res.set("Content-Type", "image/png");

    if (shouldDownload) {
      res.set(
        "Content-Disposition",
        `attachment; filename="menumind-masa-${table.table_number}-qr.png"`
      );
    }

    res.send(qrImage);
  } catch (error) {
    res.status(500).json({
      message: "QR kodu oluşturulamadı.",
    });
  }
}

app.get("/api/tables/:tableNumber/qr-image", (req, res) =>
  sendTableQrCode(req, res)
);

app.get("/api/tables/:tableNumber/qr-download", (req, res) =>
  sendTableQrCode(req, res, true)
);

app.get("/api/health", (req, res) => {
  res.json({
    message: "MenuMind API calisiyor",
    status: "ok",
  });
});

app.get("/api/database-check", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS current_time");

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

app.get("/api/cuisines", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name FROM cuisines ORDER BY id"
    );

    res.json(result.rows);
  } catch (error) {
    res.status(500).json({
      message: "Mutfaklar getirilemedi.",
    });
  }
});

app.get("/api/menu", async (req, res) => {
  try {
    const products = await getMenuProducts(req.query.cuisine || "");
    res.json(products);
  } catch (error) {
    res.status(500).json({
      message: "Menü ürünleri getirilemedi.",
    });
  }
});

app.post("/api/chat", async (req, res) => {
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
      message:
        "Asistan şu anda yanıt veremiyor. Lütfen birkaç saniye sonra tekrar dene.",
    });
  }
});
app.post("/api/orders", async (req, res) => {
  const { tableToken, items } = req.body;

  if (!tableToken) {
    return res.status(400).json({
      message: "Sipariş için masa QR bilgisi gerekli.",
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      message: "Sepet boş olduğu için sipariş oluşturulamadı.",
    });
  }

  let databaseClient;

  try {
    databaseClient = await pool.connect();

    await databaseClient.query("BEGIN");

    const tableResult = await databaseClient.query(
      `
        SELECT id, table_number, status
        FROM restaurant_tables
        WHERE qr_token = $1
        FOR UPDATE
      `,
      [tableToken]
    );

    if (tableResult.rowCount === 0) {
      const error = new Error("Geçersiz QR kodu veya masa bulunamadı.");
      error.statusCode = 404;
      throw error;
    }

    const table = tableResult.rows[0];

    const preparedItems = [];
    let totalCents = 0;
    const changedPrices = [];

    for (const item of items) {
      const productId = Number(item.productId);
      const quantity = Number(item.quantity);

      if (
        !Number.isInteger(productId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 20
      ) {
        const error = new Error("Sepette geçersiz ürün veya adet bilgisi var.");
        error.statusCode = 400;
        throw error;
      }

      const productResult = await databaseClient.query(
        `
          SELECT products.id, products.name, ${effectiveProductPrice} AS price
          FROM products
          ${campaignPriceJoin}
          WHERE products.id = $1
            AND products.is_available = TRUE
        `,
        [productId]
      );

      if (productResult.rowCount === 0) {
        const error = new Error("Sepetteki ürünlerden biri artık menüde yok.");
        error.statusCode = 400;
        throw error;
      }

      const product = productResult.rows[0];
      const unitPrice = Number(product.price);
      const unitCents = Math.round(unitPrice * 100);
      if (item.expectedUnitPrice != null &&
          Math.round(Number(item.expectedUnitPrice) * 100) !== unitCents) {
        changedPrices.push({ productId, unitPrice });
      }
      const note =
        typeof item.note === "string" ? item.note.trim().slice(0, 300) : null;

      totalCents += unitCents * quantity;

      preparedItems.push({
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice,
        note: note || null,
      });
    }

    if (changedPrices.length) {
      await databaseClient.query("ROLLBACK");
      return res.status(409).json({
        message: "Sepetteki fiyatlar güncellendi. Yeni toplamı kontrol edip siparişi tekrar gönder.",
        changedPrices,
      });
    }

    const orderResult = await databaseClient.query(
      `
        INSERT INTO orders (
          restaurant_table_id,
          status,
          total_amount
        )
        VALUES ($1, 'yeni', $2)
        RETURNING id, status, total_amount, created_at
      `,
      [table.id, totalCents / 100]
    );

    const order = orderResult.rows[0];

    for (const item of preparedItems) {
      await databaseClient.query(
        `
          INSERT INTO order_items (
            order_id,
            product_id,
            quantity,
            unit_price,
            note
          )
          VALUES ($1, $2, $3, $4, $5)
        `,
        [
          order.id,
          item.productId,
          item.quantity,
          item.unitPrice,
          item.note,
        ]
      );
    }

    await databaseClient.query(
      `
        UPDATE restaurant_tables
        SET status = 'dolu'
        WHERE id = $1
      `,
      [table.id]
    );

    await databaseClient.query("COMMIT");

    res.status(201).json({
      message: "Sipariş başarıyla oluşturuldu.",
      order: {
        id: order.id,
        status: order.status,
        totalAmount: Number(order.total_amount),
        createdAt: order.created_at,
        tableNumber: table.table_number,
        items: preparedItems,
      },
    });
  } catch (error) {
    if (databaseClient) {
      await databaseClient.query("ROLLBACK");
    }

    res.status(error.statusCode || 500).json({
      message: error.message || "Sipariş oluşturulamadı.",
    });
  } finally {
    if (databaseClient) {
      databaseClient.release();
    }
  }
});

app.get("/api/tables/qr/:token/orders", async (req, res) => {
  try {
    const tableResult = await pool.query(
      `
        SELECT id, table_number
        FROM restaurant_tables
        WHERE qr_token = $1
      `,
      [req.params.token]
    );

    if (!tableResult.rowCount) {
      return res.status(404).json({
        message: "Geçersiz QR kodu veya masa bulunamadı.",
      });
    }

    const table = tableResult.rows[0];
    const ordersResult = await pool.query(
      `
        SELECT
          orders.id,
          orders.status,
          orders.total_amount,
          orders.created_at,
          COALESCE(
            JSON_AGG(
              JSON_BUILD_OBJECT(
                'name', products.name,
                'quantity', order_items.quantity
              )
              ORDER BY order_items.id
            ) FILTER (WHERE order_items.id IS NOT NULL),
            '[]'::json
          ) AS items
        FROM orders
        LEFT JOIN order_items ON order_items.order_id = orders.id
        LEFT JOIN products ON products.id = order_items.product_id
        WHERE orders.restaurant_table_id = $1
          AND orders.status NOT IN ('iptal', 'odendi')
        GROUP BY orders.id, orders.status, orders.total_amount, orders.created_at
        ORDER BY orders.created_at DESC
      `,
      [table.id]
    );

    res.json({
      tableNumber: table.table_number,
      orders: ordersResult.rows,
    });
  } catch (error) {
    console.error("Müşteri sipariş takibi alınamadı:", error);
    res.status(500).json({
      message: "Sipariş bilgileri alınamadı.",
    });
  }
});

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({
        message: "Bu işlem için giriş yapmalısın."
      });
    }

    if (!allowedRoles.includes(req.session.user.role)) {
      return res.status(403).json({
        message: "Bu sayfaya erişim yetkin yok."
      });
    }

    next();
  };
}

app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!email || !password) {
    return res.status(400).json({
      message: "E-posta ve şifre zorunludur."
    });
  }

  try {
    const result = await pool.query(
      `
        SELECT
          users.id,
          users.full_name,
          users.email,
          users.password_hash,
          roles.name AS role
        FROM users
        JOIN roles ON roles.id = users.role_id
        WHERE LOWER(users.email) = $1
      `,
      [email]
    );

    if (result.rowCount === 0) {
      return res.status(401).json({
        message: "E-posta veya şifre hatalı."
      });
    }

    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        message: "E-posta veya şifre hatalı."
      });
    }

    req.session.user = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      loggedInAt: new Date().toISOString()
    };

    res.json({
      message: "Giriş başarılı.",
      user: req.session.user
    });
  } catch (error) {
    res.status(500).json({
      message: "Giriş işlemi sırasında bir hata oluştu."
    });
  }
});

app.get("/api/auth/me", (req, res) => {
  res.json({
    user: req.session.user || null
  });
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        message: "Çıkış yapılamadı."
      });
    }

    res.clearCookie("menumind.sid");
    res.json({
      message: "Çıkış yapıldı."
    });
  });
});
app.get(
  "/api/waiter/orders",
  requireRole("waiter", "admin"),
  async (req, res) => {
    try {
      const ordersQuery = `
        SELECT
          orders.id,
          orders.status,
          orders.total_amount,
          orders.created_at,
          restaurant_tables.table_number,
          COALESCE(
            json_agg(
              json_build_object(
                'name', products.name,
                'quantity', order_items.quantity,
                'note', order_items.note
              )
            ) FILTER (WHERE order_items.id IS NOT NULL),
            '[]'
          ) AS items
        FROM orders
        JOIN restaurant_tables
          ON restaurant_tables.id = orders.restaurant_table_id
        LEFT JOIN order_items
          ON order_items.order_id = orders.id
        LEFT JOIN products
          ON products.id = order_items.product_id
        GROUP BY
          orders.id,
          orders.status,
          orders.total_amount,
          orders.created_at,
          restaurant_tables.table_number
        ORDER BY
          CASE orders.status
            WHEN 'yeni' THEN 1
            WHEN 'hazırlanıyor' THEN 2
            WHEN 'hazır' THEN 3
            WHEN 'teslim edildi' THEN 4
            ELSE 5
          END,
          orders.created_at ASC;
      `;
      const [orders, tables] = await Promise.all([
        pool.query(ordersQuery),
        pool.query(`
          ${tableStatesCte}
          SELECT table_number, reserved, status, active_orders
          FROM table_states
          ORDER BY table_number
        `),
      ]);

      res.json({ orders: orders.rows, tables: tables.rows });
    } catch (error) {
      res.status(500).json({
        message: "Garson siparişleri getirilemedi."
      });
    }
  }
);

app.patch(
  "/api/waiter/orders/:id/status",
  requireRole("waiter", "admin"),
  async (req, res) => {
    const nextStatus = String(req.body.status || "");

    const validTransitions = {
      yeni: ["hazırlanıyor", "iptal"],
      hazırlanıyor: ["hazır", "iptal"],
      hazır: ["teslim edildi"],
      "teslim edildi": ["hesap istendi"],
      "hesap istendi": [],
      iptal: [],
      odendi: []
    };

    try {
      const currentOrder = await pool.query(
        `
          SELECT id, status, restaurant_table_id
          FROM orders
          WHERE id = $1
        `,
        [req.params.id]
      );

      if (currentOrder.rowCount === 0) {
        return res.status(404).json({
          message: "Sipariş bulunamadı."
        });
      }

      const currentStatus = currentOrder.rows[0].status;
      const allowedNextStatuses = validTransitions[currentStatus] || [];

      if (!allowedNextStatuses.includes(nextStatus)) {
        return res.status(409).json({
          message: `"${currentStatus}" durumundaki sipariş "${nextStatus}" olarak güncellenemez.`
        });
      }

      const result = await pool.query(
        `
          UPDATE orders
          SET
            status = $1::varchar,
            closed_at = CASE
              WHEN $1::varchar = 'iptal' THEN CURRENT_TIMESTAMP
              ELSE closed_at
            END
          WHERE id = $2
          RETURNING id, status
        `,
        [nextStatus, req.params.id]
      );

      await syncTableStatus(currentOrder.rows[0].restaurant_table_id);

      res.json({
        message: "Sipariş durumu güncellendi.",
        order: result.rows[0]
      });
    } catch (error) {
      console.error("Sipariş durumu güncelleme hatası:", error);

      res.status(500).json({
        message: "Sipariş durumu güncellenemedi."
      });
    }
  }
);
app.get("/api/tables/qr/:token/bill", async (req, res) => {
  try {
    const tableResult = await pool.query(
      `
        SELECT id, table_number
        FROM restaurant_tables
        WHERE qr_token = $1
      `,
      [req.params.token]
    );

    if (tableResult.rowCount === 0) {
      return res.status(404).json({
        message: "Geçersiz QR kodu veya masa bulunamadı."
      });
    }

    const table = tableResult.rows[0];

    const ordersResult = await pool.query(
      `
        SELECT id, total_amount, status, created_at
        FROM orders
        WHERE restaurant_table_id = $1
          AND status = 'hesap istendi'
        ORDER BY created_at ASC
      `,
      [table.id]
    );

    const orders = ordersResult.rows;
    const totalAmount = orders.reduce(
      (total, order) => total + Number(order.total_amount),
      0
    );

    res.json({
      tableNumber: table.table_number,
      orders,
      totalAmount
    });
  } catch (error) {
    res.status(500).json({
      message: "Hesap bilgisi getirilemedi."
    });
  }
});

app.post("/api/tables/qr/:token/request-bill", async (req, res) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tableResult = await client.query(
      `
        SELECT id, table_number
        FROM restaurant_tables
        WHERE qr_token = $1
        FOR UPDATE
      `,
      [req.params.token]
    );

    if (tableResult.rowCount === 0) {
      throw new Error("Geçersiz QR kodu veya masa bulunamadı.");
    }

    const table = tableResult.rows[0];

    await client.query(
      `
        UPDATE orders
        SET status = 'hesap istendi'
        WHERE restaurant_table_id = $1
          AND status = 'teslim edildi'
      `,
      [table.id]
    );

    const ordersResult = await client.query(
      `
        SELECT id, total_amount
        FROM orders
        WHERE restaurant_table_id = $1
          AND status = 'hesap istendi'
        FOR UPDATE
      `,
      [table.id]
    );

    if (ordersResult.rowCount === 0) {
      throw new Error(
        "Ödemeye hazır sipariş bulunamadı. Önce garsonun siparişi teslim etmesi gerekir."
      );
    }

    const totalAmount = ordersResult.rows.reduce(
      (total, order) => total + Number(order.total_amount),
      0
    );

    await client.query("COMMIT");

    res.json({
      message: "Hesap talebin alındı.",
      tableNumber: table.table_number,
      totalAmount,
      orderCount: ordersResult.rowCount
    });
  } catch (error) {
    await client.query("ROLLBACK");

    res.status(400).json({
      message: error.message || "Hesap talebi oluşturulamadı."
    });
  } finally {
    client.release();
  }
});

app.post("/api/tables/qr/:token/demo-payment", async (req, res) => {
  const cardHolder = String(req.body.cardHolder || "").trim();
  const cardNumber = String(req.body.cardNumber || "").replace(/\s/g, "");
  const expiry = String(req.body.expiry || "").trim();
  const cvv = String(req.body.cvv || "").trim();
  const demoCard = {
    holder: process.env.DEMO_CARD_HOLDER,
    number: process.env.DEMO_CARD_NUMBER,
    expiry: process.env.DEMO_CARD_EXPIRY,
    cvv: process.env.DEMO_CARD_CVV,
  };

  if (Object.values(demoCard).some((value) => !value)) {
    return res.status(503).json({
      message: "Demo ödeme bilgileri sunucuda ayarlanmamış.",
    });
  }

  if (
    cardHolder.toLocaleUpperCase("tr-TR") !== demoCard.holder.toLocaleUpperCase("tr-TR") ||
    cardNumber !== demoCard.number.replace(/\s/g, "") ||
    expiry !== demoCard.expiry ||
    cvv !== demoCard.cvv
  ) {
    return res.status(400).json({
      message: "Demo kart bilgileri eşleşmiyor. VS Code'daki server/.env dosyasındaki demo değerleri kullan."
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tableResult = await client.query(
      `
        SELECT id, table_number
        FROM restaurant_tables
        WHERE qr_token = $1
        FOR UPDATE
      `,
      [req.params.token]
    );

    if (tableResult.rowCount === 0) {
      throw new Error("Geçersiz QR kodu veya masa bulunamadı.");
    }

    const table = tableResult.rows[0];

    const ordersResult = await client.query(
      `
        SELECT id, total_amount
        FROM orders
        WHERE restaurant_table_id = $1
          AND status = 'hesap istendi'
        FOR UPDATE
      `,
      [table.id]
    );

    if (ordersResult.rowCount === 0) {
      throw new Error("Ödenecek açık hesap bulunamadı.");
    }

    const cardLast4 = cardNumber.slice(-4);
    let totalAmount = 0;

    for (const order of ordersResult.rows) {
      totalAmount += Number(order.total_amount);

      await client.query(
        `
          INSERT INTO payments (
            order_id,
            amount,
            payment_method,
            payment_status,
            card_last4,
            payment_reference
          )
          VALUES ($1, $2, 'demo_card', 'odendi', $3, $4)
        `,
        [
          order.id,
          order.total_amount,
          cardLast4,
          `DEMO-${table.table_number}-${order.id}-${randomUUID().slice(0, 8)}`
        ]
      );
    }

    const orderIds = ordersResult.rows.map((order) => order.id);

    await client.query(
      `
        UPDATE orders
        SET
          status = 'odendi',
          payment_status = 'odendi',
          payment_method = 'demo_card',
          closed_at = CURRENT_TIMESTAMP
        WHERE id = ANY($1::int[])
      `,
      [orderIds]
    );

    await syncTableStatus(table.id, client);

    await client.query("COMMIT");

    res.json({
      message: "Demo ödeme başarıyla tamamlandı.",
      tableNumber: table.table_number,
      totalAmount,
      paidOrderCount: ordersResult.rowCount,
      cardLast4
    });
  } catch (error) {
    await client.query("ROLLBACK");

    res.status(400).json({
      message: error.message || "Demo ödeme tamamlanamadı."
    });
  } finally {
    client.release();
  }
});
// -------------------- YÖNETİCİ PANELİ --------------------

app.get("/api/admin/dashboard", requireRole("admin"), async (req, res) => {
  try {
    const [orderSummaryResult, tableSummaryResult, revenueResult] =
      await Promise.all([
        pool.query(`
          SELECT
            COUNT(*) FILTER (WHERE status = 'yeni')::integer AS new_orders,
            COUNT(*) FILTER (WHERE status = 'hazırlanıyor')::integer AS preparing_orders,
            COUNT(*) FILTER (WHERE status = 'hazır')::integer AS ready_orders,
            COUNT(*) FILTER (WHERE status = 'hesap istendi')::integer AS bill_requested_orders,
            COUNT(*) FILTER (
              WHERE status NOT IN ('iptal', 'odendi')
            )::integer AS active_orders,
            COUNT(*)::integer AS total_orders
          FROM orders
        `),

        pool.query(`
          ${tableStatesCte}
          SELECT status, COUNT(*)::integer AS count
          FROM table_states
          GROUP BY status
        `),

        pool.query(`
          WITH revenue AS (
            SELECT
              COALESCE((
                SELECT SUM(amount)
                FROM payments
                WHERE payment_status = 'odendi'
              ), 0) AS collected_revenue,
              COALESCE((
                SELECT SUM(total_amount)
                FROM orders
                WHERE status IN ('teslim edildi', 'hesap istendi')
              ), 0) AS pending_revenue
          )
          SELECT collected_revenue, pending_revenue,
            collected_revenue + pending_revenue AS total_revenue
          FROM revenue
        `),
      ]);

    const tableSummary = {
      bos: 0,
      dolu: 0,
      rezerve: 0,
    };

    tableSummaryResult.rows.forEach((table) => {
      tableSummary[table.status] = Number(table.count);
    });

    res.json({
      orderSummary: orderSummaryResult.rows[0],
      tableSummary,
      totalRevenue: revenueResult.rows[0].total_revenue,
      collectedRevenue: revenueResult.rows[0].collected_revenue,
      pendingRevenue: revenueResult.rows[0].pending_revenue,
    });
  } catch (error) {
    console.error("Yönetici özet hatası:", error);
    res.status(500).json({
      message: "Yönetici paneli verileri alınamadı.",
    });
  }
});

app.get("/api/admin/products", requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        products.id,
        products.name,
        products.description,
        products.price,
        products.is_available,
        categories.name AS category,
        cuisines.name AS cuisine
      FROM products
      LEFT JOIN categories
        ON categories.id = products.category_id
      LEFT JOIN cuisines
        ON cuisines.id = products.cuisine_id
      ORDER BY cuisines.name, categories.name, products.name
    `);

    res.json({ products: result.rows });
  } catch (error) {
    console.error("Yönetici ürün listesi hatası:", error);
    res.status(500).json({
      message: "Ürünler alınamadı.",
    });
  }
});

app.patch(
  "/api/admin/products/:id/availability",
  requireRole("admin"),
  async (req, res) => {
    const productId = Number(req.params.id);
    const { isAvailable } = req.body;

    if (!Number.isInteger(productId) || typeof isAvailable !== "boolean") {
      return res.status(400).json({
        message: "Geçerli ürün ve satış durumu gönderilmelidir.",
      });
    }

    try {
      const result = await pool.query(
        `
          UPDATE products
          SET is_available = $1::boolean
          WHERE id = $2::integer
          RETURNING id, name, is_available
        `,
        [isAvailable, productId]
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
  }
);

app.get("/api/admin/tables", requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query(`
      ${tableStatesCte}
      SELECT id, table_number, capacity, status, active_orders
      FROM table_states
      ORDER BY table_number
    `);

    res.json({ tables: result.rows });
  } catch (error) {
    console.error("Yönetici masa listesi hatası:", error);
    res.status(500).json({
      message: "Masa bilgileri alınamadı.",
    });
  }
});
// -------------------- GELİŞMİŞ ÜRÜN YÖNETİMİ --------------------

app.get("/api/admin/product-form-data", requireRole("admin"), async (req, res) => {
  try {
    const [categoriesResult, cuisinesResult, allergensResult] = await Promise.all([
      pool.query(`SELECT id, name FROM categories ORDER BY name`),
      pool.query(`SELECT id, name FROM cuisines ORDER BY name`),
      pool.query(`SELECT id, name FROM allergens ORDER BY name`),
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

app.get("/api/admin/product-management", requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        products.id,
        products.name,
        products.description,
        products.price,
        products.is_available,
        products.category_id,
        products.cuisine_id,
        categories.name AS category,
        cuisines.name AS cuisine,
        COALESCE(
          json_agg(
            DISTINCT jsonb_build_object(
              'id', allergens.id,
              'name', allergens.name
            )
          ) FILTER (WHERE allergens.id IS NOT NULL),
          '[]'
        ) AS allergens
      FROM products
      LEFT JOIN categories
        ON categories.id = products.category_id
      LEFT JOIN cuisines
        ON cuisines.id = products.cuisine_id
      LEFT JOIN product_allergens
        ON product_allergens.product_id = products.id
      LEFT JOIN allergens
        ON allergens.id = product_allergens.allergen_id
      GROUP BY
        products.id,
        categories.name,
        cuisines.name
      ORDER BY products.id DESC
    `);

    res.json({ products: result.rows });
  } catch (error) {
    console.error("Gelişmiş ürün listesi hatası:", error);
    res.status(500).json({
      message: "Ürünler alınamadı.",
    });
  }
});

app.post("/api/admin/products", requireRole("admin"), async (req, res) => {
  const {
    name,
    description,
    price,
    categoryId,
    cuisineId,
    allergenIds = [],
  } = req.body;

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

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const productResult = await client.query(
      `
        INSERT INTO products (
          name,
          description,
          price,
          category_id,
          cuisine_id,
          is_available
        )
        VALUES ($1, $2, $3, $4, $5, true)
        RETURNING id, name
      `,
      [
        cleanName,
        String(description || "").trim() || null,
        numericPrice,
        numericCategoryId,
        numericCuisineId,
      ]
    );

    const product = productResult.rows[0];
    const uniqueAllergenIds = [
      ...new Set(
        allergenIds
          .map((allergenId) => Number(allergenId))
          .filter((allergenId) => Number.isInteger(allergenId))
      ),
    ];

    for (const allergenId of uniqueAllergenIds) {
      await client.query(
        `
          INSERT INTO product_allergens (product_id, allergen_id)
          VALUES ($1, $2)
          ON CONFLICT DO NOTHING
        `,
        [product.id, allergenId]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      message: "Yeni ürün başarıyla eklendi.",
      product,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Ürün ekleme hatası:", error);
    res.status(500).json({
      message: "Ürün eklenemedi.",
    });
  } finally {
    client.release();
  }
});

app.put("/api/admin/products/:id", requireRole("admin"), async (req, res) => {
  const productId = Number(req.params.id);

  const {
    name,
    description,
    price,
    categoryId,
    cuisineId,
    allergenIds = [],
  } = req.body;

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

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const productResult = await client.query(
      `
        UPDATE products
        SET
          name = $1,
          description = $2,
          price = $3,
          category_id = $4,
          cuisine_id = $5
        WHERE id = $6
        RETURNING id, name
      `,
      [
        cleanName,
        String(description || "").trim() || null,
        numericPrice,
        numericCategoryId,
        numericCuisineId,
        productId,
      ]
    );

    if (!productResult.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        message: "Düzenlenecek ürün bulunamadı.",
      });
    }

    await client.query(
      `DELETE FROM product_allergens WHERE product_id = $1`,
      [productId]
    );

    const uniqueAllergenIds = [
      ...new Set(
        allergenIds
          .map((allergenId) => Number(allergenId))
          .filter((allergenId) => Number.isInteger(allergenId))
      ),
    ];

    for (const allergenId of uniqueAllergenIds) {
      await client.query(
        `
          INSERT INTO product_allergens (product_id, allergen_id)
          VALUES ($1, $2)
          ON CONFLICT DO NOTHING
        `,
        [productId, allergenId]
      );
    }

    await client.query("COMMIT");

    res.json({
      message: "Ürün bilgileri güncellendi.",
      product: productResult.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Ürün düzenleme hatası:", error);
    res.status(500).json({
      message: "Ürün güncellenemedi.",
    });
  } finally {
    client.release();
  }
});

app.delete("/api/admin/products/:id", requireRole("admin"), async (req, res) => {
  const productId = Number(req.params.id);

  if (!Number.isInteger(productId)) {
    return res.status(400).json({
      message: "Geçerli bir ürün seçilmelidir.",
    });
  }

  try {
    const result = await pool.query(
      `
        UPDATE products
        SET is_available = false
        WHERE id = $1
        RETURNING id, name
      `,
      [productId]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        message: "Ürün bulunamadı.",
      });
    }

    res.json({
      message:
        "Ürün menüden kaldırıldı. Geçmiş sipariş kayıtları korunmuştur.",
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

app.get("/api/admin/table-management", requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query(`
      ${tableStatesCte}
      SELECT id, table_number, capacity, status, qr_token, active_orders
      FROM table_states
      ORDER BY table_number
    `);

    res.json({ tables: result.rows });
  } catch (error) {
    console.error("Masa yönetimi listesi hatası:", error);
    res.status(500).json({
      message: "Masa bilgileri alınamadı.",
    });
  }
});

app.post("/api/admin/tables", requireRole("admin"), async (req, res) => {
  const tableNumber = Number(req.body.tableNumber);
  const capacity = Number(req.body.capacity);

  if (
    !Number.isInteger(tableNumber) ||
    tableNumber <= 0 ||
    !Number.isInteger(capacity) ||
    capacity <= 0
  ) {
    return res.status(400).json({
      message: "Geçerli masa numarası ve kapasite girilmelidir.",
    });
  }

  try {
    const existingTable = await pool.query(
      `SELECT id FROM restaurant_tables WHERE table_number = $1`,
      [tableNumber]
    );

    if (existingTable.rowCount) {
      return res.status(409).json({
        message: "Bu masa numarası zaten kayıtlı.",
      });
    }

    const result = await pool.query(
      `
        INSERT INTO restaurant_tables (table_number, capacity, status)
        VALUES ($1, $2, 'bos')
        RETURNING id, table_number, capacity, status, qr_token
      `,
      [tableNumber, capacity]
    );

    res.status(201).json({
      message: `Masa ${tableNumber} oluşturuldu. QR kodu hazır.`,
      table: result.rows[0],
    });
  } catch (error) {
    console.error("Masa ekleme hatası:", error);
    res.status(500).json({
      message: "Masa oluşturulamadı.",
    });
  }
});

app.patch(
  "/api/admin/tables/:id/capacity",
  requireRole("admin"),
  async (req, res) => {
    const tableId = Number(req.params.id);
    const capacity = Number(req.body.capacity);

    if (
      !Number.isInteger(tableId) ||
      !Number.isInteger(capacity) ||
      capacity <= 0
    ) {
      return res.status(400).json({
        message: "Geçerli bir kapasite girilmelidir.",
      });
    }

    try {
      const result = await pool.query(
        `
          UPDATE restaurant_tables
          SET capacity = $1
          WHERE id = $2
          RETURNING id, table_number, capacity, status
        `,
        [capacity, tableId]
      );

      if (!result.rowCount) {
        return res.status(404).json({
          message: "Masa bulunamadı.",
        });
      }

      res.json({
        message: `Masa ${result.rows[0].table_number} kapasitesi güncellendi.`,
        table: result.rows[0],
      });
    } catch (error) {
      console.error("Masa kapasite güncelleme hatası:", error);
      res.status(500).json({
        message: "Masa kapasitesi güncellenemedi.",
      });
    }
  }
);
// -------------------- KAMPANYA YÖNETİMİ --------------------

app.get("/api/campaigns/active", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        name,
        description,
        discount_percent,
        start_date,
        end_date
      FROM campaigns
      WHERE is_active = TRUE
        AND start_date <= CURRENT_DATE
        AND end_date >= CURRENT_DATE
      ORDER BY discount_percent DESC, end_date ASC
      LIMIT 1
    `);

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

app.get("/api/admin/campaigns", requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        name,
        description,
        discount_percent,
        TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
        TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
        is_active,
        CASE
          WHEN is_active = FALSE THEN 'pasif'
          WHEN start_date > CURRENT_DATE THEN 'yakında'
          WHEN end_date < CURRENT_DATE THEN 'süresi doldu'
          ELSE 'aktif'
        END AS campaign_status
      FROM campaigns
      ORDER BY is_active DESC, start_date DESC, id DESC
    `);

    res.json({ campaigns: result.rows });
  } catch (error) {
    console.error("Kampanya listesi hatası:", error);
    res.status(500).json({
      message: "Kampanyalar alınamadı.",
    });
  }
});
app.get(
  "/api/admin/campaign-form-data",
  requireRole("admin"),
  async (req, res) => {
    try {
      const [cuisinesResult, categoriesResult, productsResult] =
        await Promise.all([
          pool.query(`SELECT id, name FROM cuisines ORDER BY name`),
          pool.query(`SELECT id, name FROM categories ORDER BY name`),
          pool.query(`
            SELECT
              products.id,
              products.name,
              cuisines.name AS cuisine,
              categories.name AS category
            FROM products
            LEFT JOIN cuisines ON cuisines.id = products.cuisine_id
            LEFT JOIN categories ON categories.id = products.category_id
            WHERE products.is_available = TRUE
            ORDER BY products.name
          `),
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
  }
);

app.post("/api/admin/campaigns", requireRole("admin"), async (req, res) => {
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
        .filter((id) => Number.isInteger(id))
    ),
  ];

  const isValidDate =
    /^\d{4}-\d{2}-\d{2}$/.test(startDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(endDate);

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

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const campaignResult = await client.query(
      `
        INSERT INTO campaigns (
          name,
          description,
          discount_percent,
          start_date,
          end_date,
          is_active,
          applies_to,
          cuisine_id,
          category_id
        )
        VALUES ($1, $2, $3, $4::date, $5::date, true, $6, $7, $8)
        RETURNING id, name, discount_percent, applies_to
      `,
      [
        name,
        description || null,
        discountPercent,
        startDate,
        endDate,
        appliesTo,
        appliesTo === "cuisine" ? cuisineId : null,
        appliesTo === "category" ? categoryId : null,
      ]
    );

    const campaign = campaignResult.rows[0];

    if (appliesTo === "products") {
      await client.query(
        `
          INSERT INTO campaign_products (campaign_id, product_id)
          SELECT $1::integer, UNNEST($2::integer[])
          ON CONFLICT DO NOTHING
        `,
        [campaign.id, productIds]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      message: "Kampanya oluşturuldu.",
      campaign,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Kampanya oluşturma hatası:", error);
    res.status(500).json({
      message: "Kampanya oluşturulamadı.",
    });
  } finally {
    client.release();
  }
});

app.patch(
  "/api/admin/campaigns/:id/status",
  requireRole("admin"),
  async (req, res) => {
    const campaignId = Number(req.params.id);
    const { isActive } = req.body;

    if (!Number.isInteger(campaignId) || typeof isActive !== "boolean") {
      return res.status(400).json({
        message: "Geçerli kampanya ve durum bilgisi gönderilmelidir.",
      });
    }

    try {
      const result = await pool.query(
        `
          UPDATE campaigns
          SET is_active = $1::boolean
          WHERE id = $2::integer
          RETURNING id, name, is_active
        `,
        [isActive, campaignId]
      );

      if (!result.rowCount) {
        return res.status(404).json({
          message: "Kampanya bulunamadı.",
        });
      }

      res.json({
        message: isActive
          ? "Kampanya aktifleştirildi."
          : "Kampanya pasifleştirildi.",
        campaign: result.rows[0],
      });
    } catch (error) {
      console.error("Kampanya durumu güncelleme hatası:", error);
      res.status(500).json({
        message: "Kampanya durumu güncellenemedi.",
      });
    }
  }
);

// -------------------- PERSONEL YÖNETİMİ --------------------

app.get("/api/admin/staff", requireRole("admin"), async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        users.id,
        users.full_name,
        users.email,
        users.phone,
        users.created_at,
        roles.name AS role
      FROM users
      INNER JOIN roles ON roles.id = users.role_id
      WHERE roles.name IN ('waiter', 'admin')
      ORDER BY
        CASE WHEN roles.name = 'admin' THEN 0 ELSE 1 END,
        users.full_name ASC
    `);

    res.json({ staff: result.rows });
  } catch (error) {
    console.error("Personel listesi alınamadı:", error);
    res.status(500).json({ message: "Personel listesi alınamadı." });
  }
});

app.post("/api/admin/staff", requireRole("admin"), async (req, res) => {
  const firstName = String(req.body.firstName || "").trim();
  const lastName = String(req.body.lastName || "").trim();
  const fullName = `${firstName} ${lastName}`.trim().replace(/\s+/g, " ");
  const email = String(req.body.email || "").trim().toLowerCase();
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
    const roleResult = await pool.query(
      "SELECT id FROM roles WHERE name = $1",
      [role]
    );

    if (!roleResult.rowCount) {
      return res.status(400).json({
        message: "Seçilen personel rolü sistemde tanımlı değil.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `
        INSERT INTO users (role_id, full_name, email, password_hash, phone)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, full_name, email, phone, created_at
      `,
      [roleResult.rows[0].id, fullName, email, passwordHash, phone || null]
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

app.get("/api/admin/reports", requireRole("admin"), async (req, res) => {
  try {
    const [
      paymentOverviewResult,
      cancellationResult,
      dailySalesResult,
      topProductsResult,
    ] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::integer AS payment_count,
          COALESCE(SUM(amount), 0) AS total_revenue,
          COALESCE(AVG(amount), 0) AS average_payment
        FROM payments
        WHERE payment_status = 'odendi'
      `),

      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'iptal')::integer AS cancelled_orders,
          COALESCE(
            SUM(total_amount) FILTER (WHERE status = 'iptal'),
            0
          ) AS cancelled_amount
        FROM orders
      `),

      pool.query(`
        SELECT
          TO_CHAR(DATE(paid_at), 'DD.MM.YYYY') AS sales_date,
          COALESCE(SUM(amount), 0) AS revenue,
          COUNT(*)::integer AS payment_count
        FROM payments
        WHERE payment_status = 'odendi'
        GROUP BY DATE(paid_at)
        ORDER BY DATE(paid_at) DESC
        LIMIT 7
      `),

      pool.query(`
        SELECT
          products.name,
          SUM(order_items.quantity)::integer AS total_quantity,
          COALESCE(
            SUM(order_items.quantity * order_items.unit_price),
            0
          ) AS total_revenue
        FROM order_items
        JOIN orders
          ON orders.id = order_items.order_id
        JOIN payments
          ON payments.order_id = orders.id
        JOIN products
          ON products.id = order_items.product_id
        WHERE payments.payment_status = 'odendi'
        GROUP BY products.id, products.name
        ORDER BY total_quantity DESC, total_revenue DESC
        LIMIT 5
      `),
    ]);

    res.json({
      overview: paymentOverviewResult.rows[0],
      cancellations: cancellationResult.rows[0],
      dailySales: dailySalesResult.rows,
      topProducts: topProductsResult.rows,
    });
  } catch (error) {
    console.error("Yönetici raporları hatası:", error);
    res.status(500).json({
      message: "Rapor verileri alınamadı.",
    });
  }
});
module.exports = app;
