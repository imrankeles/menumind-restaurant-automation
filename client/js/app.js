const menuList = document.querySelector("#menu-list");
const cuisineFilters = document.querySelector("#cuisine-filters");
const menuTitle = document.querySelector("#menu-title");
const activeCuisineLabel = document.querySelector("#active-cuisine-label");

const recommendationsSection = document.querySelector(
  "#recommendations-section"
);
const recommendationsList = document.querySelector(
  "#recommendations-list"
);

const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const chatMessages = document.querySelector("#chat-messages");
const quickPrompts = document.querySelectorAll(".quick-prompt");

const tableSession = document.querySelector("#table-session");
const activeTableNumber = document.querySelector("#active-table-number");
const tableSessionMessage = document.querySelector(
  "#table-session-message"
);

const openCartButton = document.querySelector("#open-cart-button");
const closeCartButton = document.querySelector("#close-cart-button");
const cartBackdrop = document.querySelector("#cart-backdrop");
const cartPanel = document.querySelector("#cart-panel");
const cartCount = document.querySelector("#cart-count");
const cartItems = document.querySelector("#cart-items");
const cartTotal = document.querySelector("#cart-total");
const cartTableInfo = document.querySelector("#cart-table-info");
const submitOrderButton = document.querySelector("#submit-order-button");
const cartMessage = document.querySelector("#cart-message");
const staffPanelLink = document.querySelector("#staff-panel-link");
const customerStaffLogout = document.querySelector("#customer-staff-logout");

async function syncStaffNavigation() {
  try {
    const user = await MenuMindRouter.getCurrentUser();
    staffPanelLink.href = user ? MenuMindRouter.dashboardFor(user) : MenuMindRouter.routes.login;
    staffPanelLink.textContent = user
      ? `${user.role === "admin" ? "Yönetici" : "Garson"} paneline dön`
      : "Giriş Yap";
    customerStaffLogout.hidden = !user;
  } catch {
    // Bağlantı sorunu varsa giriş bağlantısını ve çıkış seçeneğini değiştirme.
  }
}

customerStaffLogout.addEventListener("click", () => MenuMindRouter.logout());
window.addEventListener("pageshow", (event) => {
  if (event.persisted) syncStaffNavigation();
});

let latestMenuRequest = 0;
let currentTableSession = null;

const productsById = new Map();
const CART_STORAGE_PREFIX = "menumindCart:";
const GUEST_CART_KEY = `${CART_STORAGE_PREFIX}guest`;
let cartStorageKey = GUEST_CART_KEY;
let cart = [];

function setCustomerAccessVisibility(isVisible) {
  document.getElementById("payment-access").hidden = !isVisible;
  document.getElementById("order-tracking-access").hidden = !isVisible;
}

async function syncCustomerAccess() {
  const tableToken = new URLSearchParams(window.location.search).get("table");

  if (!tableToken) {
    setCustomerAccessVisibility(false);
    return;
  }

  try {
    const response = await MenuMindRouter.apiFetch(
      `/api/tables/qr/${encodeURIComponent(tableToken)}/orders`
    );
    const data = await response.json();
    const hasOrders = response.ok && Array.isArray(data.orders) && data.orders.length > 0;

    setCustomerAccessVisibility(hasOrders);
  } catch {
    setCustomerAccessVisibility(false);
  }
}

const cuisineVisuals = {
  all: {
    image:
      "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80",
    subtitle: "Tüm lezzetleri keşfet",
  },

  "Asya Mutfağı": {
    image:
      "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=1200&q=80",
    subtitle: "Sushi, noodle ve Uzak Doğu tatları",
  },

  "Türk Mutfağı": {
    image:
      "https://images.unsplash.com/photo-1529006557810-274b9b2fc783?auto=format&fit=crop&w=1200&q=80",
    subtitle: "Geleneksel ve doyurucu tatlar",
  },

  "İtalyan Mutfağı": {
    image:
      "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1200&q=80",
    subtitle: "Pizza ve makarna çeşitleri",
  },
};

const productImages = {
  "Tempura Roll": "assets/images/menu/tempura-roll.webp",
  "California Roll": "assets/images/menu/california-roll.jpg",
  "Somon Nigiri": "assets/images/menu/somon-nigiri.jpg",
  "Sebzeli Noodle": "assets/images/menu/sebzeli-noodle.jpg",
  "Tavuk Teriyaki": "assets/images/menu/tavuk-teriyaki.jpg",
  "Karidesli Pad Thai": "assets/images/menu/karidesli-pad-thai.jpg",
  "Miso Çorbası": "assets/images/menu/miso-corbasi.jpg",
  "Sebzeli Gyoza": "assets/images/menu/sebzeli-gyoza.jpg",
  "Mochi Trio": "assets/images/menu/mochi-trio.jpg",
  "Matcha Cheesecake": "assets/images/menu/matcha-cheesecake.jpg",
  "Yeşil Çay": "assets/images/menu/yesil-cay.jpg",
  "Mercimek Çorbası": "assets/images/menu/mercimek-corbasi.jpg",
  "Haydari": "assets/images/menu/haydari.jpg",
  "İçli Köfte": "assets/images/menu/icli-kofte.jpg",
  "Etli Yaprak Sarma": "assets/images/menu/etli-yaprak-sarma.webp",
  "Adana Kebap": "assets/images/menu/adana-kebap.jpg",
  "Mantı": "assets/images/menu/manti.jpg",
  "Tavuk Şiş": "assets/images/menu/tavuk-sis.webp",
  "Baklava": "assets/images/menu/baklava.jpg",
  "Künefe": "assets/images/menu/kunefe.jpg",
  "Fırın Sütlaç": "assets/images/menu/firin-sutlac.jpg",
  "Türk Çayı": "assets/images/menu/turk-cayi.jpg",
  "Şalgam": "assets/images/menu/salgam.webp",
  "Ayran": "assets/images/menu/ayran.jpg",
  Bruschetta: "assets/images/menu/bruschetta.jpg",
  "Minestrone Çorbası": "assets/images/menu/minestrone-corbasi.jpg",
  "Margherita Pizza": "assets/images/menu/margherita-pizza.jpg",
  "Pepperoni Pizza": "assets/images/menu/pepperoni-pizza.jpg",
  "Fettuccine Alfredo": "assets/images/menu/fettuccine-alfredo.jpg",
  Lazanya: "assets/images/menu/lazanya.webp",
  "Penne Arrabbiata": "assets/images/menu/penne-arrabbiata.jpg",
  "Mantarlı Risotto": "assets/images/menu/mantarlı-risotto.webp",
  Tiramisu: "assets/images/menu/tiramisu.webp",
  "Panna Cotta": "assets/images/menu/panna-cotta.jpg",
};

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatPrice(price) {
  const amount = Number(price);
  return `${amount.toLocaleString("tr-TR", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })} TL`;
}

function saveCart() {
  localStorage.setItem(cartStorageKey, JSON.stringify(cart));
}

function getCartStorageKey(tableToken) {
  return tableToken
    ? `${CART_STORAGE_PREFIX}${tableToken}`
    : GUEST_CART_KEY;
}

function readCart(storageKey) {
  try {
    const savedCart = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(savedCart) ? savedCart : [];
  } catch {
    return [];
  }
}

function activateCartForTable(tableToken) {
  const nextStorageKey = getCartStorageKey(tableToken);

  if (cartStorageKey === nextStorageKey) {
    return;
  }

  cartStorageKey = nextStorageKey;
  cart = readCart(cartStorageKey);
  renderCart();
}

function clearActiveCart() {
  cart = [];
  localStorage.removeItem(cartStorageKey);
  renderCart();
}

function showCartMessage(message, isError = false) {
  cartMessage.textContent = message;
  cartMessage.classList.toggle("error", isError);
}

function createProductCards(products) {
  products.forEach((product) => {
    productsById.set(Number(product.id), product);
  });

  return products
    .map((item) => {
      const image = item.image_url || (Object.hasOwn(productImages, item.name) ? productImages[item.name] : null);
      const isDiscounted = Number(item.original_price) > Number(item.price);
      const isDrink = item.category === "İçecek";
      const imageHtml = !image ? "" : isDrink ? `
        <div class="menu-card-drink-frame">
          <img class="menu-card-drink-backdrop" src="${escapeHtml(image)}" alt="" loading="lazy" />
          <img class="menu-card-drink-image" src="${escapeHtml(image)}" alt="${escapeHtml(item.name)}" loading="lazy" />
        </div>
      ` : `
        <img
          class="menu-card-image"
          src="${escapeHtml(image)}"
          alt="${escapeHtml(item.name)}"
          loading="lazy"
        />
      `;
      const allergens = item.allergens?.length
        ? `Alerjen: ${item.allergens.join(", ")}`
        : "Bildirilen alerjen bulunmuyor.";

      return `
        <article class="menu-card">
          ${imageHtml}
          <p class="menu-card-category">
            ${escapeHtml(item.cuisine)} · ${escapeHtml(item.category)}
          </p>

          <h3>${escapeHtml(item.name)}</h3>

          ${item.description?.trim() ? `
            <p class="menu-card-description">${escapeHtml(item.description)}</p>
          ` : ""}

          <p class="menu-card-allergen">
            ${escapeHtml(allergens)}
          </p>

          <div class="menu-card-footer">
            <div class="menu-card-price">
              ${isDiscounted ? `
                <del aria-label="Normal fiyat ${formatPrice(item.original_price)}">${formatPrice(item.original_price)}</del>
                <small>%${escapeHtml(Number(item.discount_percent))} indirim</small>
              ` : ""}
              <strong>${formatPrice(item.price)}</strong>
            </div>

            <button
              class="add-to-cart-button"
              type="button"
              data-product-id="${item.id}"
            >
              Siparişe ekle
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderMenu(products) {
  if (!products.length) {
    menuList.innerHTML = `
      <p class="menu-empty">
        Bu seçim için gösterilecek ürün bulunamadı.
      </p>
    `;
    return;
  }

  menuList.innerHTML = createProductCards(products);
}

function showAssistantRecommendations(products) {
  if (!products.length) {
    recommendationsSection.hidden = true;
    recommendationsList.innerHTML = "";
    return;
  }

  recommendationsSection.hidden = false;
  recommendationsList.innerHTML = createProductCards(products);
}

function renderCuisineFilters(cuisines) {
  const allCard = {
    id: "",
    name: "Tüm Menü",
    filterName: "",
  };

  const cards = [allCard, ...cuisines];

  cuisineFilters.innerHTML = cards
    .map((cuisine) => {
      const visual = cuisine.id
        ? cuisineVisuals[cuisine.name]
        : cuisineVisuals.all;

      const image = visual?.image || cuisineVisuals.all.image;
      const subtitle = visual?.subtitle || "Menüyü incele";

      return `
        <button
          class="cuisine-card"
          type="button"
          data-cuisine="${escapeHtml(cuisine.filterName ?? cuisine.name)}"
          style="background-image: linear-gradient(
            180deg,
            rgba(18, 35, 29, 0.05),
            rgba(18, 35, 29, 0.88)
          ), url('${image}')"
        >
          <span class="cuisine-card-content">
            <strong>${escapeHtml(cuisine.name)}</strong>
            <small>${escapeHtml(subtitle)}</small>
          </span>
        </button>
      `;
    })
    .join("");

  setActiveCuisine("");
}

function setActiveCuisine(cuisineName) {
  document.querySelectorAll(".cuisine-card").forEach((card) => {
    const isActive = card.dataset.cuisine === cuisineName;

    card.classList.toggle("active", isActive);
    card.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

async function loadMenu(cuisineName = "") {
  const requestId = ++latestMenuRequest;

  menuTitle.textContent = "Restoran Menüsü";
  activeCuisineLabel.hidden = !cuisineName;
  activeCuisineLabel.textContent = cuisineName || "";

  setActiveCuisine(cuisineName);

  try {
    const url = cuisineName
      ? `/api/menu?cuisine=${encodeURIComponent(cuisineName)}`
      : "/api/menu";

    const response = await MenuMindRouter.apiFetch(url);
    const products = await response.json();

    if (!response.ok) {
      throw new Error("Menü getirilemedi.");
    }

    if (requestId !== latestMenuRequest) {
      return;
    }

    renderMenu(products);
    updateCartPrices(products.map((product) => ({
      productId: product.id,
      unitPrice: product.price,
    })));
  } catch (error) {
    menuList.innerHTML = `
      <p class="menu-empty">
        Menü şu anda yüklenemedi. Lütfen tekrar dene.
      </p>
    `;
  }
}

function addChatMessage(text, role) {
  const message = document.createElement("div");

  message.className = `chat-message ${role}`;
  message.textContent = text;

  chatMessages.appendChild(message);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

async function sendChatMessage(message) {
  const cleanMessage = message.trim();

  if (!cleanMessage) {
    return;
  }

  addChatMessage(cleanMessage, "user");
  chatInput.value = "";

  try {
    const response = await MenuMindRouter.apiFetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: cleanMessage,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Asistan yanıt veremedi.");
    }

    addChatMessage(data.reply, "assistant");
    showAssistantRecommendations(data.recommendations || []);
  } catch (error) {
    addChatMessage(
      "Şu anda yanıt oluşturamadım. Lütfen tekrar dener misin?",
      "assistant"
    );
  }
}

async function loadCuisines() {
  try {
    const response = await MenuMindRouter.apiFetch("/api/cuisines");
    const cuisines = await response.json();

    if (!response.ok) {
      throw new Error("Mutfaklar getirilemedi.");
    }

    renderCuisineFilters(cuisines);
  } catch (error) {
    cuisineFilters.innerHTML = `
      <p class="menu-empty">Mutfak kartları yüklenemedi.</p>
    `;
  }
}

function updateCartPrices(prices) {
  const pricesById = new Map(prices.map(({ productId, unitPrice }) => [Number(productId), Number(unitPrice)]));
  let changed = false;

  for (const item of cart) {
    const price = pricesById.get(Number(item.productId));
    if (Number.isFinite(price) && Number(item.price) !== price) {
      item.price = price;
      changed = true;
    }
  }

  if (changed) {
    saveCart();
    renderCart();
  }
}

function renderCart() {
  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);

  cartCount.textContent = `${itemCount} ürün`;

  if (!cart.length) {
    cartItems.innerHTML = `
      <p class="cart-empty">Sepetin henüz boş.</p>
    `;

    cartTotal.textContent = "0 TL";
    return;
  }

  cartItems.innerHTML = cart
    .map(
      (item) => `
        <article class="cart-item">
          <div>
            <h3>${escapeHtml(item.name)}</h3>
            <p>${formatPrice(item.price)} × ${item.quantity}</p>
          </div>

          <div class="cart-item-actions">
            <button
              type="button"
              data-cart-action="decrease"
              data-product-id="${item.productId}"
            >
              −
            </button>

            <span>${item.quantity}</span>

            <button
              type="button"
              data-cart-action="increase"
              data-product-id="${item.productId}"
            >
              +
            </button>
          </div>
        </article>
      `
    )
    .join("");

  const totalCents = cart.reduce(
    (sum, item) => sum + Math.round(Number(item.price) * 100) * item.quantity,
    0
  );

  cartTotal.textContent = formatPrice(totalCents / 100);
}

function addToCart(productId) {
  const product = productsById.get(Number(productId));

  if (!product) {
    return;
  }

  const existingItem = cart.find(
    (item) => item.productId === Number(productId)
  );

  if (existingItem) {
    existingItem.quantity += 1;
    existingItem.price = Number(product.price);
  } else {
    cart.push({
      productId: Number(product.id),
      name: product.name,
      price: Number(product.price),
      quantity: 1,
    });
  }

  saveCart();
  renderCart();
  openCart();
showCartMessage(`${product.name} sepete eklendi.`, "success");

  showCartMessage(`${product.name} sepete eklendi.`);
}

function updateCartQuantity(productId, change) {
  const item = cart.find((cartItem) => cartItem.productId === Number(productId));

  if (!item) {
    return;
  }

  item.quantity += change;

  if (item.quantity <= 0) {
    cart = cart.filter(
      (cartItem) => cartItem.productId !== Number(productId)
    );
  }

  saveCart();
  renderCart();
}

function openCart() {
  cartPanel.hidden = false;
  cartBackdrop.hidden = false;
}

function closeCart() {
  cartPanel.hidden = true;
  cartBackdrop.hidden = true;
}

function renderTableSession() {
  if (!currentTableSession) {
    tableSession.hidden = true;
    cartTableInfo.textContent =
      "Sipariş vermek için masa QR kodu ile giriş yapmalısın.";
    return;
  }

  tableSession.hidden = false;

  activeTableNumber.textContent = `Masa ${currentTableSession.tableNumber}`;

  tableSessionMessage.textContent =
    `${currentTableSession.capacity} kişilik masa QR kodu ile doğrulandı.`;

  cartTableInfo.textContent =
    `Siparişin Masa ${currentTableSession.tableNumber} için oluşturulacak.`;
}

async function initializeTableSession() {
  const tableToken = new URLSearchParams(window.location.search).get("table");

  if (!tableToken) {
    renderTableSession();
    return;
  }

  try {
    const response = await MenuMindRouter.apiFetch(
      `/api/tables/qr/${encodeURIComponent(tableToken)}`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Masa bulunamadı.");
    }

    currentTableSession = {
      token: tableToken,
      tableId: data.table.id,
      tableNumber: data.table.tableNumber,
      capacity: data.table.capacity,
    };

    activateCartForTable(tableToken);
    renderTableSession();
  } catch (error) {
    currentTableSession = null;
    activateCartForTable(null);
    renderTableSession();
  }
}

async function submitOrder() {
  if (!currentTableSession) {
    showCartMessage(
      "Sipariş vermek için önce masa QR kodu ile giriş yapmalısın.",
      true
    );
    return;
  }

  if (!cart.length) {
    showCartMessage("Önce sepete en az bir ürün eklemelisin.", true);
    return;
  }

  submitOrderButton.disabled = true;
  submitOrderButton.textContent = "Sipariş gönderiliyor...";

  try {
    const response = await MenuMindRouter.apiFetch("/api/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tableToken: currentTableSession.token,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          expectedUnitPrice: item.price,
        })),
      }),
    });

    const data = await response.json();

    if (response.status === 409 && Array.isArray(data.changedPrices)) {
      updateCartPrices(data.changedPrices);
      await loadMenu(activeCuisineLabel.textContent);
      showCartMessage(data.message, true);
      return;
    }

    if (!response.ok) {
      throw new Error(data.message || "Sipariş oluşturulamadı.");
    }

    clearActiveCart();
    syncCustomerAccess();

    showCartMessage(
      `Siparişin alındı. Sipariş numaran: #${data.order.id}`
    );
  } catch (error) {
    showCartMessage(error.message, true);
  } finally {
    submitOrderButton.disabled = false;
    submitOrderButton.textContent = "Siparişi gönder";
  }
}

cuisineFilters.addEventListener("click", (event) => {
  const selectedCard = event.target.closest(".cuisine-card");

  if (!selectedCard) {
    return;
  }

  loadMenu(selectedCard.dataset.cuisine);
});

[menuList, recommendationsList].forEach((container) => {
  container.addEventListener("click", (event) => {
    const addButton = event.target.closest(".add-to-cart-button");

    if (!addButton) {
      return;
    }

    addToCart(addButton.dataset.productId);
  });
});

cartItems.addEventListener("click", (event) => {
  const button = event.target.closest("[data-cart-action]");

  if (!button) {
    return;
  }

  const change = button.dataset.cartAction === "increase" ? 1 : -1;

  updateCartQuantity(button.dataset.productId, change);
});

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendChatMessage(chatInput.value);
});

quickPrompts.forEach((button) => {
  button.addEventListener("click", () => {
    sendChatMessage(button.textContent);
  });
});

openCartButton.addEventListener("click", openCart);
closeCartButton.addEventListener("click", closeCart);
cartBackdrop.addEventListener("click", closeCart);
submitOrderButton.addEventListener("click", submitOrder);

activateCartForTable(null);
renderCart();
renderTableSession();
initializeTableSession();
loadCuisines();
loadMenu();
syncCustomerAccess();
syncStaffNavigation();
// -------------------- DEMO ÖDEME --------------------

(() => {
  const tableToken = new URLSearchParams(window.location.search).get("table");

  const paymentAccess = document.getElementById("payment-access");
  const paymentModal = document.getElementById("payment-modal");
  const closePaymentModal = document.getElementById("close-payment-modal");
  const paymentState = document.getElementById("payment-state");
  const paymentForm = document.getElementById("demo-payment-form");
  const paymentTableLabel = document.getElementById("payment-table-label");
  const paymentSubmit = document.getElementById("demo-payment-submit");

  if (!tableToken || !paymentAccess || !paymentModal) {
    return;
  }

  const formatPrice = (value) =>
    `${Number(value).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} TL`;

  const openPaymentModal = async () => {
    paymentModal.hidden = false;
    document.body.style.overflow = "hidden";
    await loadBill();
  };

  const closeModal = () => {
    paymentModal.hidden = true;
    document.body.style.overflow = "";
    paymentForm.hidden = true;
  };

  const loadBill = async () => {
    paymentState.innerHTML = "Hesap bilgisi yükleniyor...";
    paymentForm.hidden = true;

    try {
      const response = await MenuMindRouter.apiFetch(`/api/tables/qr/${tableToken}/bill`);
      const data = await response.json();

      if (!response.ok) {
        paymentState.innerHTML = `
          <div class="payment-empty">
            Şu anda ödenmeyi bekleyen bir hesabın yok.
          </div>
          <button id="request-bill-button" class="payment-request-button" type="button">
            Hesap iste
          </button>
        `;

        document
          .getElementById("request-bill-button")
          ?.addEventListener("click", requestBill);

        return;
      }

      const orders = Array.isArray(data.orders) ? data.orders : [];
      const tableNumber = data.table?.tableNumber || data.table?.table_number || "";

      paymentTableLabel.textContent = tableNumber
        ? `Masa ${tableNumber} için ödeme`
        : "Masan için ödeme";

      if (!orders.length) {
        paymentState.innerHTML = `
          <div class="payment-empty">
            Şu anda ödenmeyi bekleyen bir hesabın yok.
          </div>
          <button id="request-bill-button" class="payment-request-button" type="button">
            Hesap iste
          </button>
        `;

        document
          .getElementById("request-bill-button")
          ?.addEventListener("click", requestBill);

        return;
      }

      const total = Number(data.totalAmount || data.total_amount || 0);

      paymentState.innerHTML = `
        <div class="payment-order-list">
          ${orders
            .map(
              (order) => `
                <div class="payment-order-item">
                  <span>Sipariş #${order.id}</span>
                  <strong>${formatPrice(order.total_amount)}</strong>
                </div>
              `
            )
            .join("")}
        </div>

        <div class="payment-total">
          <span>Toplam</span>
          <span>${formatPrice(total)}</span>
        </div>
      `;

      paymentForm.hidden = false;
    } catch (error) {
      paymentState.innerHTML = `
        <div class="payment-error">
          Hesap bilgisi alınamadı. Lütfen tekrar dene.
        </div>
      `;
    }
  };

  const requestBill = async () => {
    const button = document.getElementById("request-bill-button");

    if (button) {
      button.disabled = true;
      button.textContent = "Hesap isteniyor...";
    }

    try {
      const response = await MenuMindRouter.apiFetch(
        `/api/tables/qr/${tableToken}/request-bill`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Hesap istenemedi.");
      }

      await loadBill();
    } catch (error) {
      paymentState.innerHTML = `
        <div class="payment-error">
          ${error.message}
        </div>
      `;
    }
  };

  const submitDemoPayment = async (event) => {
    event.preventDefault();

    const cardHolder = document
      .getElementById("demo-card-holder")
      .value.trim();

    const cardNumber = document
      .getElementById("demo-card-number")
      .value.trim();

    const expiry = document.getElementById("demo-card-expiry").value.trim();
    const cvv = document.getElementById("demo-card-cvv").value.trim();

    paymentSubmit.disabled = true;
    paymentSubmit.textContent = "Ödeme işleniyor...";

    try {
      const response = await MenuMindRouter.apiFetch(
        `/api/tables/qr/${tableToken}/demo-payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cardHolder,
            cardNumber,
            expiry,
            cvv,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Demo ödeme tamamlanamadı.");
      }

      paymentForm.reset();
      paymentForm.hidden = true;

      paymentState.innerHTML = `
        <div class="payment-success">
          <strong>Ödeme başarıyla tamamlandı.</strong><br>
          ${data.message || "Masa hesabın kapatıldı. Bizi tercih ettiğin için teşekkürler."}
        </div>
      `;

      clearActiveCart();
      syncCustomerAccess();
    } catch (error) {
      paymentState.innerHTML = `
        <div class="payment-error">
          ${error.message}
        </div>
      `;
    } finally {
      paymentSubmit.disabled = false;
      paymentSubmit.textContent = "Demo ödemeyi tamamla";
    }
  };

  paymentAccess.addEventListener("click", openPaymentModal);
  closePaymentModal.addEventListener("click", closeModal);

  document.querySelectorAll("[data-close-payment]").forEach((element) => {
    element.addEventListener("click", closeModal);
  });

  paymentForm.addEventListener("submit", submitDemoPayment);
})();

// -------------------- MÜŞTERİ SİPARİŞ TAKİBİ --------------------

(() => {
  const tableToken = new URLSearchParams(window.location.search).get("table");
  const trackingAccess = document.getElementById("order-tracking-access");
  const trackingModal = document.getElementById("order-tracking-modal");
  const closeTrackingModal = document.getElementById(
    "close-order-tracking-modal"
  );
  const trackingState = document.getElementById("order-tracking-state");
  const trackingTableLabel = document.getElementById(
    "order-tracking-table-label"
  );
  const refreshTrackingButton = document.getElementById(
    "refresh-order-tracking"
  );

  if (!tableToken || !trackingAccess || !trackingModal) {
    return;
  }

  const statusInfo = {
    yeni: {
      label: "Siparişin alındı",
      description: "Garson siparişini mutfağa yönlendirecek.",
      className: "new",
    },
    "hazırlanıyor": {
      label: "Hazırlanıyor",
      description: "Mutfağımız siparişini hazırlıyor.",
      className: "preparing",
    },
    hazır: {
      label: "Hazır",
      description: "Siparişin servise hazırlandı.",
      className: "ready",
    },
    "teslim edildi": {
      label: "Teslim edildi",
      description: "Afiyet olsun! Hesap için Hesabım düğmesini kullanabilirsin.",
      className: "delivered",
    },
    "hesap istendi": {
      label: "Hesap istendi",
      description: "Ödemen için hesap hazırlanıyor.",
      className: "bill-requested",
    },
  };

  const progressSteps = ["yeni", "hazırlanıyor", "hazır", "teslim edildi"];
  let refreshTimer = null;

  const formatPrice = (value) =>
    `${Number(value).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} TL`;

  const formatTime = (value) =>
    new Date(value).toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
    });

  const renderProgress = (status) => {
    const activeIndex =
      status === "hesap istendi"
        ? progressSteps.length
        : progressSteps.indexOf(status);

    return `
      <div class="tracking-progress" aria-label="Sipariş ilerleme durumu">
        ${progressSteps
          .map(
            (step, index) => `
              <span class="tracking-progress__step ${
                index <= activeIndex ? "is-complete" : ""
              }" title="${escapeHtml(statusInfo[step].label)}"></span>
            `
          )
          .join("")}
      </div>
    `;
  };

  const renderOrders = (orders) => {
    if (!orders.length) {
      trackingState.innerHTML = `
        <div class="tracking-empty">
          <strong>Takip edilecek açık siparişin yok.</strong><br>
          Sipariş verdiğinde güncel durumunu buradan görebilirsin.
        </div>
      `;
      return;
    }

    trackingState.innerHTML = orders
      .map((order) => {
        const info = statusInfo[order.status] || {
          label: order.status,
          description: "Sipariş durumu güncelleniyor.",
          className: "new",
        };
        const items = Array.isArray(order.items) ? order.items : [];

        return `
          <article class="customer-order-card customer-order-card--${info.className}">
            <div class="customer-order-card__header">
              <div>
                <span>Sipariş #${order.id}</span>
                <strong>${escapeHtml(info.label)}</strong>
              </div>
              <time>${formatTime(order.created_at)}</time>
            </div>

            ${renderProgress(order.status)}
            <p class="customer-order-card__description">${escapeHtml(
              info.description
            )}</p>

            <div class="customer-order-card__items">
              ${items
                .map(
                  (item) =>
                    `<span>${Number(item.quantity)}× ${escapeHtml(
                      item.name
                    )}</span>`
                )
                .join("")}
            </div>

            <strong class="customer-order-card__total">${formatPrice(
              order.total_amount
            )}</strong>
          </article>
        `;
      })
      .join("");
  };

  const loadTracking = async () => {
    trackingState.innerHTML = "Siparişlerin yükleniyor...";
    refreshTrackingButton.disabled = true;

    try {
      const response = await MenuMindRouter.apiFetch(
        `/api/tables/qr/${encodeURIComponent(tableToken)}/orders`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Sipariş bilgileri alınamadı.");
      }

      trackingTableLabel.textContent = data.tableNumber
        ? `Masa ${data.tableNumber} için açık siparişlerin`
        : "Açık siparişlerin";
      renderOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (error) {
      trackingState.innerHTML = `
        <div class="tracking-error">${escapeHtml(error.message)}</div>
      `;
    } finally {
      refreshTrackingButton.disabled = false;
    }
  };

  const openTrackingModal = async () => {
    trackingModal.hidden = false;
    document.body.style.overflow = "hidden";
    await loadTracking();
    refreshTimer = window.setInterval(loadTracking, 15000);
  };

  const closeTracking = () => {
    trackingModal.hidden = true;
    document.body.style.overflow = "";

    if (refreshTimer) {
      window.clearInterval(refreshTimer);
      refreshTimer = null;
    }
  };

  trackingAccess.addEventListener("click", openTrackingModal);
  closeTrackingModal.addEventListener("click", closeTracking);
  refreshTrackingButton.addEventListener("click", loadTracking);

  document.querySelectorAll("[data-close-order-tracking]").forEach((element) => {
    element.addEventListener("click", closeTracking);
  });
})();
