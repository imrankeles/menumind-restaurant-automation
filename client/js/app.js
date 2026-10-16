const preferenceButtons = document.querySelectorAll(".preference-button");
const preferenceMessage = document.querySelector("#preference-message");
const menuList = document.querySelector("#menu-list");

const messages = {
  hafif: "Hafif seçenekleri incelemek için menü asistanı hazırlanıyor.",
  doyurucu: "Doyurucu seçenekleri incelemek için menü asistanı hazırlanıyor.",
  vegan: "Vegan seçenekleri incelemek için menü asistanı hazırlanıyor.",
  pisimis: "Pişmiş içerikli seçenekleri incelemek için menü asistanı hazırlanıyor.",
};

preferenceButtons.forEach((button) => {
  button.addEventListener("click", () => {
    preferenceButtons.forEach((item) => item.classList.remove("active"));
    button.classList.add("active");

    const selectedPreference = button.dataset.preference;
    preferenceMessage.textContent = messages[selectedPreference];
  });
});

async function loadMenu() {
  try {
    const response = await fetch("/api/menu");

    if (!response.ok) {
      throw new Error("Menu verisi alinamadi.");
    }

    const menuItems = await response.json();

    menuList.innerHTML = menuItems
      .map(
        (item) => `
          <article class="menu-card">
            <p class="menu-category">${item.category}</p>
            <h3>${item.name}</h3>
            <p class="menu-description">${item.description}</p>
            <p class="menu-allergens">
              ${
                item.allergens.length > 0
                  ? `Alerjen: ${item.allergens.join(", ")}`
                  : "Belirtilen alerjen bulunmuyor."
              }
            </p>
            <p class="menu-price">${item.price} TL</p>
          </article>
        `
      )
      .join("");
  } catch (error) {
    menuList.innerHTML = "<p>Menu yuklenirken bir hata olustu.</p>";
  }
}

loadMenu();