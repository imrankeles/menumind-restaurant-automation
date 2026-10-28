const menuList = document.querySelector("#menu-list");
const cuisineFilters = document.querySelector("#cuisine-filters");
const menuTitle = document.querySelector("#menu-title");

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

let latestMenuRequest = 0;
let currentTableSession = null;

const productsById = new Map();
let cart = JSON.parse(localStorage.getItem("menumindCart") || "[]");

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

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatPrice(price) {
  return `${Number(price).toFixed(0)} TL`;
}

function saveCart() {
  localStorage.setItem("menumindCart", JSON.stringify(cart));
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
      const allergens = item.allergens?.length
        ? `Alerjen: ${item.allergens.join(", ")}`
        : "Belirtilen alerjen bulunmuyor.";

      return `
        <article class="menu-card">
          <p class="menu-card-category">
            ${escapeHtml(item.cuisine)} · ${escapeHtml(item.category)}
          </p>

          <h3>${escapeHtml(item.name)}</h3>

          <p class="menu-card-description">
            ${escapeHtml(item.description)}
          </p>

          <p class="menu-card-allergen">
            ${escapeHtml(allergens)}
          </p>

          <div class="menu-card-footer">
            <strong>${formatPrice(item.price)}</strong>

            <button
              class="add-to-cart-button"
              type="button"
              data-product-id="${item.id}"
            >
              Sepete ekle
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
          data-cuisine="${escapeHtml(cuisine.name)}"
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

  menuTitle.textContent = cuisineName
    ? `${cuisineName} menüsü`
    : "Bugün ne yemek istersin?";

  setActiveCuisine(cuisineName);

  try {
    const url = cuisineName
      ? `/api/menu?cuisine=${encodeURIComponent(cuisineName)}`
      : "/api/menu";

    const response = await fetch(url);
    const products = await response.json();

    if (!response.ok) {
      throw new Error("Menü getirilemedi.");
    }

    if (requestId !== latestMenuRequest) {
      return;
    }

    renderMenu(products);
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
    const response = await fetch("/api/chat", {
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
    const response = await fetch("/api/cuisines");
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

function renderCart() {
  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);

  cartCount.textContent = itemCount;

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

  const total = cart.reduce(
    (sum, item) => sum + Number(item.price) * item.quantity,
    0
  );

  cartTotal.textContent = formatPrice(total);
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
    const response = await fetch(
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

    renderTableSession();
  } catch (error) {
    currentTableSession = null;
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
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tableToken: currentTableSession.token,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Sipariş oluşturulamadı.");
    }

    cart = [];
    saveCart();
    renderCart();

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

renderCart();
renderTableSession();
initializeTableSession();
loadCuisines();
loadMenu();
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
      const response = await fetch(`/api/tables/qr/${tableToken}/bill`);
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
      const response = await fetch(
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
      const response = await fetch(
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

      localStorage.removeItem("menumind-cart");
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

  paymentAccess.hidden = false;
  paymentAccess.addEventListener("click", openPaymentModal);
  closePaymentModal.addEventListener("click", closeModal);

  document.querySelectorAll("[data-close-payment]").forEach((element) => {
    element.addEventListener("click", closeModal);
  });

  paymentForm.addEventListener("submit", submitDemoPayment);
})();