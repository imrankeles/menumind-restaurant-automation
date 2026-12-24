const adminName = document.getElementById("admin-name");
const adminRefresh = document.getElementById("admin-refresh");
const adminLogout = document.getElementById("admin-logout");

const metricRevenue = document.getElementById("metric-revenue");
const metricActiveOrders = document.getElementById("metric-active-orders");
const metricEmptyTables = document.getElementById("metric-empty-tables");
const metricPreparingOrders = document.getElementById(
  "metric-preparing-orders"
);
const orderStatusSummary = document.getElementById("order-status-summary");
const adminTableList = document.getElementById("admin-table-list");
const tableTotalLabel = document.getElementById("table-total-label");
const adminProductsList = document.getElementById("admin-products-list");
const adminStaffList = document.getElementById("admin-staff-list");


const addProductButton = document.getElementById("add-product-button");
const productModal = document.getElementById("product-modal");
const closeProductModal = document.getElementById("close-product-modal");
const productModalTitle = document.getElementById("product-modal-title");
const productForm = document.getElementById("product-form");
const productName = document.getElementById("product-name");
const productDescription = document.getElementById("product-description");
const productImage = document.getElementById("product-image");
const productImagePreview = document.getElementById("product-image-preview");
const productPrice = document.getElementById("product-price");
const productCategory = document.getElementById("product-category");
const productCuisine = document.getElementById("product-cuisine");
const productAllergens = document.getElementById("product-allergens");
const saveProductButton = document.getElementById("save-product-button");
const addTableButton = document.getElementById("add-table-button");
const tableModal = document.getElementById("table-modal");
const closeTableModal = document.getElementById("close-table-modal");
const tableForm = document.getElementById("table-form");
const tableNumberInput = document.getElementById("table-number-input");
const tableCapacityInput = document.getElementById("table-capacity-input");
const reportPaymentCount = document.getElementById("report-payment-count");
const reportAveragePayment = document.getElementById(
  "report-average-payment"
);
const reportCancelledOrders = document.getElementById(
  "report-cancelled-orders"
);
const reportCancelledAmount = document.getElementById(
  "report-cancelled-amount"
);
const dailySalesChart = document.getElementById("daily-sales-chart");
const topProductsList = document.getElementById("top-products-list");
const addCampaignButton = document.getElementById("add-campaign-button");
const adminCampaignsList = document.getElementById("admin-campaigns-list");
const campaignModal = document.getElementById("campaign-modal");
const closeCampaignModal = document.getElementById("close-campaign-modal");
const campaignForm = document.getElementById("campaign-form");
const campaignName = document.getElementById("campaign-name");
const campaignDescription = document.getElementById("campaign-description");
const campaignDiscount = document.getElementById("campaign-discount");
const campaignStartDate = document.getElementById("campaign-start-date");
const campaignEndDate = document.getElementById("campaign-end-date");
const campaignScope = document.getElementById("campaign-applies-to");
const campaignCuisineField = document.getElementById("campaign-cuisine-field");
const campaignCategoryField = document.getElementById("campaign-category-field");
const campaignProductsField = document.getElementById("campaign-products-field");
const campaignCuisine = document.getElementById("campaign-cuisine");
const campaignCategory = document.getElementById("campaign-category");
const campaignProducts = document.getElementById("campaign-products");
const saveCampaignButton = document.getElementById("save-campaign-button");
const addStaffButton = document.getElementById("add-staff-button");
const staffModal = document.getElementById("staff-modal");
const closeStaffModal = document.getElementById("close-staff-modal");
const staffForm = document.getElementById("staff-form");
const staffFirstName = document.getElementById("staff-first-name");
const staffLastName = document.getElementById("staff-last-name");
const staffEmail = document.getElementById("staff-email");
const staffPhone = document.getElementById("staff-phone");
const staffRole = document.getElementById("staff-role");
const staffPassword = document.getElementById("staff-password");
const saveStaffButton = document.getElementById("save-staff-button");

let editingProduct = null;
let productFormData = null;

const formatPrice = (value) =>
  `${Number(value || 0).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} TL`;

const escapeHtml = (value = "") =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

const statusLabels = {
  yeni: "Yeni",
  hazırlanıyor: "Hazırlanıyor",
  hazır: "Hazır",
  "teslim edildi": "Teslim edildi",
  "hesap istendi": "Hesap istendi",
  odendi: "Ödendi",
  iptal: "İptal",
  bos: "Boş",
  dolu: "Dolu",
  rezerve: "Rezerve",
};

async function getJson(url, options = {}) {
  const response = await MenuMindRouter.apiFetch(url, options);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "İşlem gerçekleştirilemedi.");
  }

  return data;
}

async function checkAdminSession() {
  const user = await MenuMindRouter.requireRole(["admin"]);

  if (!user) {
    return false;
  }

  adminName.textContent = user.fullName;
  return true;
}

function renderDashboard(data) {
  const summary = data.orderSummary || {};
  const tables = data.tableSummary || {};

  metricRevenue.textContent = formatPrice(data.totalRevenue);
  document.getElementById("metric-collected-revenue").textContent = data.collectedRevenue == null
    ? "—" : formatPrice(data.collectedRevenue);
  document.getElementById("metric-pending-revenue").textContent = data.pendingRevenue == null
    ? "—" : formatPrice(data.pendingRevenue);
  metricActiveOrders.textContent = summary.active_orders || 0;
  metricEmptyTables.textContent = tables.bos || 0;
  metricPreparingOrders.textContent = summary.preparing_orders || 0;

  const cards = [
    ["Yeni", summary.new_orders || 0, "new"],
    ["Hazırlanıyor", summary.preparing_orders || 0, "preparing"],
    ["Hazır", summary.ready_orders || 0, "ready"],
    ["Hesap istendi", summary.bill_requested_orders || 0, "bill"],
  ];

  orderStatusSummary.innerHTML = cards
    .map(
      ([label, count, type]) => `
        <div class="order-status-card order-status-card--${type}">
          <span>${label}</span>
          <strong>${count}</strong>
        </div>
      `
    )
    .join("");
}

function renderTables(tables) {
  tableTotalLabel.textContent = `${tables.length} masa`;

  adminTableList.innerHTML = tables
    .map(
      (table) => `
        <article class="admin-table-card admin-table-card--${table.status}">
          <div>
            <span>Masa ${table.table_number}</span>
            <strong>${table.capacity} kişilik</strong>
          </div>

          <div class="admin-table-card__right">
            <span class="admin-status admin-status--${table.status}">
              ${statusLabels[table.status] || table.status}
            </span>
            <small>${table.active_orders} aktif sipariş</small>
          </div>

          <div class="admin-table-card__actions">
            <a
              class="admin-qr-button"
              href="/api/tables/${table.table_number}/qr-image"
              target="_blank"
              rel="noopener"
            >
              QR görüntüle
            </a>

            <a
              class="admin-qr-download"
              href="/api/tables/${table.table_number}/qr-download"
            >
              İndir
            </a>

            <button
              class="admin-table-capacity"
              data-table-action="capacity"
              data-table-id="${table.id}"
              data-table-number="${table.table_number}"
              data-table-capacity="${table.capacity}"
              type="button"
            >
              Kapasite düzenle
            </button>
          </div>
        </article>
      `
    )
    .join("");
}
function renderReports(reports) {
  const overview = reports.overview || {};
  const cancellations = reports.cancellations || {};
  const dailySales = reports.dailySales || [];
  const topProducts = reports.topProducts || [];

  reportPaymentCount.textContent = overview.payment_count || 0;
  reportAveragePayment.textContent = formatPrice(overview.average_payment);
  reportCancelledOrders.textContent = cancellations.cancelled_orders || 0;
  reportCancelledAmount.textContent = `${formatPrice(
    cancellations.cancelled_amount
  )} tutarında iptal`;

  if (!dailySales.length) {
    dailySalesChart.innerHTML = `
      <p class="report-empty">Henüz ödeme verisi bulunmuyor.</p>
    `;
  } else {
    const maximumRevenue = Math.max(
      ...dailySales.map((sale) => Number(sale.revenue))
    );

    dailySalesChart.innerHTML = dailySales
      .slice()
      .reverse()
      .map((sale) => {
        const percentage =
          maximumRevenue > 0
            ? Math.max(8, (Number(sale.revenue) / maximumRevenue) * 100)
            : 8;

        return `
          <div class="sales-bar-item">
            <div class="sales-bar-value">${formatPrice(sale.revenue)}</div>
            <div class="sales-bar-track">
              <div
                class="sales-bar-fill"
                style="height: ${percentage}%"
              ></div>
            </div>
            <span>${sale.sales_date}</span>
          </div>
        `;
      })
      .join("");
  }

  if (!topProducts.length) {
    topProductsList.innerHTML = `
      <p class="report-empty">Henüz tamamlanmış sipariş bulunmuyor.</p>
    `;
  } else {
    topProductsList.innerHTML = topProducts
      .map(
        (product, index) => `
          <article class="top-product-item">
            <span class="top-product-rank">${index + 1}</span>
            <div>
              <strong>${escapeHtml(product.name)}</strong>
              <small>${product.total_quantity} adet satıldı</small>
            </div>
            <b>${formatPrice(product.total_revenue)}</b>
          </article>
        `
      )
      .join("");
  }
}
function formatCampaignDate(dateString) {
  if (!dateString) {
    return "—";
  }

  return new Date(`${dateString}T00:00:00`).toLocaleDateString("tr-TR");
}

function renderCampaigns(campaigns) {
  if (!campaigns.length) {
    adminCampaignsList.innerHTML = `
      <p class="report-empty">
        Henüz oluşturulmuş bir kampanya bulunmuyor.
      </p>
    `;
    return;
  }

  const statusClasses = {
    aktif: "active",
    pasif: "inactive",
    yakında: "upcoming",
    "süresi doldu": "expired",
  };

  adminCampaignsList.innerHTML = campaigns
    .map((campaign) => {
      const statusClass =
        statusClasses[campaign.campaign_status] || "inactive";

      return `
        <article class="admin-campaign-card">
          <div class="admin-campaign-card__info">
            <div class="admin-campaign-card__title">
              <h3>${escapeHtml(campaign.name)}</h3>
              <span class="campaign-status campaign-status--${statusClass}">
                ${escapeHtml(campaign.campaign_status)}
              </span>
            </div>

            <p>
              ${
                campaign.description
                  ? escapeHtml(campaign.description)
                  : "Kampanya açıklaması eklenmemiş."
              }
            </p>

            <small>
              ${formatCampaignDate(campaign.start_date)} -
              ${formatCampaignDate(campaign.end_date)}
            </small>
          </div>

          <div class="admin-campaign-card__right">
            <strong>%${Number(campaign.discount_percent)} indirim</strong>

            <button
              class="campaign-status-button"
              data-campaign-action="status"
              data-campaign-id="${campaign.id}"
              data-campaign-active="${campaign.is_active}"
              type="button"
            >
              ${campaign.is_active ? "Pasifleştir" : "Aktifleştir"}
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderProducts(products) {
  adminProductsList.innerHTML = products
    .map((product) => {
      const allergens = Array.isArray(product.allergens)
        ? product.allergens.map((allergen) => allergen.name).join(", ")
        : "";

      return `
        <article class="admin-product-card ${
          product.is_available ? "" : "admin-product-card--closed"
        }">
          <div class="admin-product-card__info">
            <p>${escapeHtml(product.cuisine || "Diğer")} · ${escapeHtml(
        product.category || "Genel"
      )}</p>
            <h3>${escapeHtml(product.name)}</h3>
            <span>${formatPrice(product.price)}</span>
            <small>
              ${
                allergens
                  ? `Alerjen: ${escapeHtml(allergens)}`
                  : "Belirtilen alerjen yok."
              }
            </small>
          </div>

          <div class="admin-product-card__actions">
            <button
              class="admin-product-edit"
              data-action="edit"
              data-product-id="${product.id}"
              type="button"
            >
              Düzenle
            </button>

            <button
              class="product-availability-button ${
                product.is_available
                  ? "product-availability-button--open"
                  : "product-availability-button--closed"
              }"
              data-action="availability"
              data-product-id="${product.id}"
              data-is-available="${product.is_available}"
              type="button"
            >
              ${product.is_available ? "Satışa açık" : "Satışa kapalı"}
            </button>

            <button
              class="admin-product-delete"
              data-action="delete"
              data-product-id="${product.id}"
              data-product-name="${escapeHtml(product.name)}"
              type="button"
            >
              Menüden kaldır
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderStaff(staffMembers) {
  if (!staffMembers.length) {
    adminStaffList.innerHTML = `
      <p class="report-empty">Henüz kayıtlı personel hesabı bulunmuyor.</p>
    `;
    return;
  }

  const roleLabels = {
    admin: "Yönetici",
    waiter: "Garson",
  };

  adminStaffList.innerHTML = staffMembers
    .map((staff) => {
      const role = roleLabels[staff.role] || staff.role;
      const phone = staff.phone
        ? escapeHtml(staff.phone)
        : "Telefon belirtilmemiş";

      return `
        <article class="admin-staff-card">
          <div class="admin-staff-card__identity">
            <span class="staff-avatar" aria-hidden="true">${escapeHtml(
              staff.full_name.charAt(0).toUpperCase()
            )}</span>
            <div>
              <h3>${escapeHtml(staff.full_name)}</h3>
              <a href="mailto:${escapeHtml(staff.email)}">${escapeHtml(staff.email)}</a>
            </div>
          </div>

          <div class="admin-staff-card__meta">
            <span class="staff-role staff-role--${escapeHtml(staff.role)}">${escapeHtml(
              role
            )}</span>
            <small>${phone}</small>
          </div>
        </article>
      `;
    })
    .join("");
}

async function loadAdminData() {
  adminRefresh.disabled = true;
  adminRefresh.textContent = "Yükleniyor...";

  try {
    const [
      dashboardData,
      productsData,
      tablesData,
      reportsData,
      campaignsData,
      staffData,
    ] = await Promise.all([
      getJson("/api/admin/dashboard"),
      getJson("/api/admin/product-management"),
      getJson("/api/admin/table-management"),
      getJson("/api/admin/reports"),
      getJson("/api/admin/campaigns"),
      getJson("/api/admin/staff"),
    ]);

    renderDashboard(dashboardData);
    renderProducts(productsData.products || []);
    renderTables(tablesData.tables || []);
    renderReports(reportsData);
    renderCampaigns(campaignsData.campaigns || []);
    renderStaff(staffData.staff || []);
  } catch (error) {
    alert(error.message);
  } finally {
    adminRefresh.disabled = false;
    adminRefresh.textContent = "↻ Verileri yenile";
  }
}

async function loadProductFormData() {
  if (productFormData) {
    return productFormData;
  }

  productFormData = await getJson("/api/admin/product-form-data");
  return productFormData;
}

function showProductImagePreview(source) {
  productImagePreview.hidden = !source;
  if (source) productImagePreview.src = source;
  else productImagePreview.removeAttribute("src");
}

function readProductImage(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
    return Promise.reject(new Error("En fazla 2 MB boyutunda JPG, PNG veya WebP görseli seç."));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Fotoğraf okunamadı."));
    reader.readAsDataURL(file);
  });
}

productImage.addEventListener("change", async () => {
  const file = productImage.files[0];
  try {
    const source = file ? await readProductImage(file) : editingProduct?.image_url;
    if (productImage.files[0] === file) showProductImagePreview(source);
  } catch (error) {
    productImage.value = "";
    showProductImagePreview(editingProduct?.image_url);
    alert(error.message);
  }
});

async function openProductModal(product = null) {
  editingProduct = product;
  productImage.value = "";
  showProductImagePreview(product?.image_url);
  productModal.hidden = false;
  document.body.style.overflow = "hidden";

  productModalTitle.textContent = product
    ? `${product.name} ürününü düzenle`
    : "Yeni ürün ekle";

  saveProductButton.textContent = product ? "Değişiklikleri kaydet" : "Ürünü kaydet";

  try {
    const data = await loadProductFormData();

    productCategory.innerHTML = `
      <option value="">Kategori seç</option>
      ${data.categories
        .map(
          (category) =>
            `<option value="${category.id}">${escapeHtml(category.name)}</option>`
        )
        .join("")}
    `;

    productCuisine.innerHTML = `
      <option value="">Mutfak seç</option>
      ${data.cuisines
        .map(
          (cuisine) =>
            `<option value="${cuisine.id}">${escapeHtml(cuisine.name)}</option>`
        )
        .join("")}
    `;

    const selectedAllergens = new Set(
      (product?.allergens || []).map((allergen) => Number(allergen.id))
    );

    productAllergens.innerHTML = data.allergens
      .map(
        (allergen) => `
          <label class="product-allergen-option">
            <input
              type="checkbox"
              name="allergen"
              value="${allergen.id}"
              ${selectedAllergens.has(Number(allergen.id)) ? "checked" : ""}
            />
            <span>${escapeHtml(allergen.name)}</span>
          </label>
        `
      )
      .join("");

    productName.value = product?.name || "";
    productDescription.value = product?.description || "";
    productPrice.value = product?.price || "";
    productCategory.value = product?.category_id || "";
    productCuisine.value = product?.cuisine_id || "";
  } catch (error) {
    alert(error.message);
    closeProductModalWindow();
  }
}

function closeProductModalWindow() {
  productModal.hidden = true;
  document.body.style.overflow = "";
  productForm.reset();
  showProductImagePreview(null);
  editingProduct = null;
}

addProductButton.addEventListener("click", () => openProductModal());

closeProductModal.addEventListener("click", closeProductModalWindow);

document.querySelectorAll("[data-close-product-modal]").forEach((element) => {
  element.addEventListener("click", closeProductModalWindow);
});

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const allergenIds = [
    ...document.querySelectorAll('input[name="allergen"]:checked'),
  ].map((input) => Number(input.value));

  const payload = {
    name: productName.value.trim(),
    description: productDescription.value.trim(),
    price: Number(productPrice.value),
    categoryId: Number(productCategory.value),
    cuisineId: Number(productCuisine.value),
    allergenIds,
  };

  saveProductButton.disabled = true;
  saveProductButton.textContent = "Kaydediliyor...";

  try {
    const url = editingProduct
      ? `/api/admin/products/${editingProduct.id}`
      : "/api/admin/products";

    const method = editingProduct ? "PUT" : "POST";
    const file = productImage.files[0];
    if (file) payload.image = await readProductImage(file);

    const data = await getJson(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    alert(data.message);
    closeProductModalWindow();
    await loadAdminData();
  } catch (error) {
    alert(error.message);
  } finally {
    saveProductButton.disabled = false;
    saveProductButton.textContent = editingProduct
      ? "Değişiklikleri kaydet"
      : "Ürünü kaydet";
  }
});

adminProductsList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");

  if (!button) {
    return;
  }

  const productId = Number(button.dataset.productId);
  const action = button.dataset.action;

  try {
    if (action === "edit") {
      const productsData = await getJson("/api/admin/product-management");
      const product = productsData.products.find(
        (item) => Number(item.id) === productId
      );

      if (product) {
        openProductModal(product);
      }

      return;
    }

    if (action === "availability") {
      const currentState = button.dataset.isAvailable === "true";

      await getJson(`/api/admin/products/${productId}/availability`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: !currentState }),
      });

      await loadAdminData();
      return;
    }

    if (action === "delete") {
      const productName = button.dataset.productName;

      const confirmed = window.confirm(
        `"${productName}" müşteri menüsünden kaldırılsın mı?\n\nGeçmiş sipariş kayıtları silinmez.`
      );

      if (!confirmed) {
        return;
      }

      const data = await getJson(`/api/admin/products/${productId}`, {
        method: "DELETE",
      });

      alert(data.message);
      await loadAdminData();
    }
  } catch (error) {
    alert(error.message);
  }
});
function openTableModal() {
  tableForm.reset();
  tableModal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeTableModalWindow() {
  tableModal.hidden = true;
  document.body.style.overflow = "";
  tableForm.reset();
}

addTableButton.addEventListener("click", openTableModal);
closeTableModal.addEventListener("click", closeTableModalWindow);

document.querySelectorAll("[data-close-table-modal]").forEach((element) => {
  element.addEventListener("click", closeTableModalWindow);
});

tableForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const tableNumber = Number(tableNumberInput.value);
  const capacity = Number(tableCapacityInput.value);

  try {
    const data = await getJson("/api/admin/tables", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tableNumber, capacity }),
    });

    alert(data.message);
    closeTableModalWindow();
    await loadAdminData();
  } catch (error) {
    alert(error.message);
  }
});

adminTableList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-table-action]");

  if (!button || button.dataset.tableAction !== "capacity") {
    return;
  }

  const tableId = Number(button.dataset.tableId);
  const tableNumber = button.dataset.tableNumber;
  const currentCapacity = button.dataset.tableCapacity;

  const answer = window.prompt(
    `Masa ${tableNumber} için yeni kişi kapasitesini gir:`,
    currentCapacity
  );

  if (answer === null) {
    return;
  }

  const capacity = Number(answer);

  if (!Number.isInteger(capacity) || capacity <= 0) {
    alert("Kapasite pozitif tam sayı olmalıdır.");
    return;
  }

  try {
    const data = await getJson(`/api/admin/tables/${tableId}/capacity`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ capacity }),
    });

    alert(data.message);
    await loadAdminData();
  } catch (error) {
    alert(error.message);
  }
});
function renderCampaignScope() {
  campaignCuisineField.hidden = campaignScope.value !== "cuisine";
  campaignCategoryField.hidden = campaignScope.value !== "category";
  campaignProductsField.hidden = campaignScope.value !== "products";
  campaignCuisine.required = !campaignCuisineField.hidden;
  campaignCategory.required = !campaignCategoryField.hidden;
}

async function openCampaignModal() {
  campaignForm.reset();
  renderCampaignScope();

  try {
    const { cuisines, categories, products } = await getJson("/api/admin/campaign-form-data");
    const options = (entries) => entries
      .map(({ id, name }) => `<option value="${id}">${escapeHtml(name)}</option>`)
      .join("");

    campaignCuisine.innerHTML = `<option value="">Mutfak seç</option>${options(cuisines)}`;
    campaignCategory.innerHTML = `<option value="">Kategori seç</option>${options(categories)}`;
    campaignProducts.innerHTML = products.map(({ id, name }) => `
      <label><input type="checkbox" value="${id}"> ${escapeHtml(name)}</label>
    `).join("");
  } catch (error) {
    alert(error.message);
    return;
  }

  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  campaignStartDate.value = today;
  campaignEndDate.value = today;

  campaignModal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeCampaignModalWindow() {
  campaignModal.hidden = true;
  document.body.style.overflow = "";
  campaignForm.reset();
}

addCampaignButton.addEventListener("click", openCampaignModal);
campaignScope.addEventListener("change", renderCampaignScope);

closeCampaignModal.addEventListener("click", closeCampaignModalWindow);

document.querySelectorAll("[data-close-campaign-modal]").forEach((element) => {
  element.addEventListener("click", closeCampaignModalWindow);
});

campaignForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (campaignEndDate.value < campaignStartDate.value) {
    alert("Bitiş tarihi başlangıç tarihinden önce olamaz.");
    return;
  }

  const payload = {
    name: campaignName.value.trim(),
    description: campaignDescription.value.trim(),
    discountPercent: Number(campaignDiscount.value),
    startDate: campaignStartDate.value,
    endDate: campaignEndDate.value,
    appliesTo: campaignScope.value,
    cuisineId: campaignCuisine.value,
    categoryId: campaignCategory.value,
    productIds: Array.from(campaignProducts.querySelectorAll("input:checked"), (input) => Number(input.value)),
  };

  if (payload.appliesTo === "products" && !payload.productIds.length) {
    alert("En az bir ürün seç.");
    return;
  }

  saveCampaignButton.disabled = true;
  saveCampaignButton.textContent = "Kaydediliyor...";

  try {
    const data = await getJson("/api/admin/campaigns", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    alert(data.message);
    closeCampaignModalWindow();
    await loadAdminData();
  } catch (error) {
    alert(error.message);
  } finally {
    saveCampaignButton.disabled = false;
    saveCampaignButton.textContent = "Kampanyayı kaydet";
  }
});

adminCampaignsList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-campaign-action]");

  if (!button || button.dataset.campaignAction !== "status") {
    return;
  }

  const campaignId = Number(button.dataset.campaignId);
  const isActive = button.dataset.campaignActive === "true";

  try {
    const data = await getJson(
      `/api/admin/campaigns/${campaignId}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          isActive: !isActive,
        }),
      }
    );

    alert(data.message);
    await loadAdminData();
  } catch (error) {
    alert(error.message);
  }
});

let suggestedStaffEmail = "";

function updateStaffEmailSuggestion() {
  const emailPart = (value) => value
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");
  const firstName = emailPart(staffFirstName.value);
  const lastName = emailPart(staffLastName.value);

  if (staffEmail.value && staffEmail.value !== suggestedStaffEmail) {
    return;
  }

  suggestedStaffEmail = firstName && lastName
    ? `${firstName}${lastName}@menumind.local`
    : "";
  staffEmail.value = suggestedStaffEmail;
}

staffFirstName.addEventListener("input", updateStaffEmailSuggestion);
staffLastName.addEventListener("input", updateStaffEmailSuggestion);
staffPhone.addEventListener("input", () => {
  staffPhone.value = staffPhone.value.replace(/\D/g, "").slice(0, 11);
});

function openStaffModal() {
  staffForm.reset();
  suggestedStaffEmail = "";
  staffRole.value = "waiter";
  staffModal.hidden = false;
  document.body.style.overflow = "hidden";
  staffFirstName.focus();
}

function closeStaffModalWindow() {
  staffModal.hidden = true;
  document.body.style.overflow = "";
  staffForm.reset();
}

addStaffButton.addEventListener("click", openStaffModal);
closeStaffModal.addEventListener("click", closeStaffModalWindow);

document.querySelectorAll("[data-close-staff-modal]").forEach((element) => {
  element.addEventListener("click", closeStaffModalWindow);
});

staffForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const payload = {
    firstName: staffFirstName.value.trim(),
    lastName: staffLastName.value.trim(),
    email: staffEmail.value.trim(),
    phone: staffPhone.value.trim(),
    role: staffRole.value,
    password: staffPassword.value,
  };

  saveStaffButton.disabled = true;
  saveStaffButton.textContent = "Oluşturuluyor...";

  try {
    const data = await getJson("/api/admin/staff", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    alert(data.message);
    closeStaffModalWindow();
    await loadAdminData();
  } catch (error) {
    alert(error.message);
  } finally {
    saveStaffButton.disabled = false;
    saveStaffButton.textContent = "Personel hesabını oluştur";
  }
});

adminRefresh.addEventListener("click", loadAdminData);

adminLogout.addEventListener("click", async () => {
  await MenuMindRouter.logout();
});

(async () => {
  const isAdmin = await checkAdminSession();

  if (isAdmin) {
    loadAdminData();
  }
})();
