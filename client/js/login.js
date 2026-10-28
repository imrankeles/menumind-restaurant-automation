const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const loginButton = document.querySelector("#login-submit-button");

function showMessage(message, type = "error") {
  loginMessage.textContent = message;
  loginMessage.className = `login-message ${type}`;
}

async function redirectIfLoggedIn() {
  try {
    const response = await fetch("/api/auth/me");
    const data = await response.json();

    if (data.user) {
      window.location.href =
  data.user.role === "admin" ? "/admin.html" : "/waiter.html";
    }
  } catch {
    // Sunucu kapalıysa kullanıcı formu kullanmaya devam edebilir.
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = loginForm.email.value.trim();
  const password = loginForm.password.value;

  loginButton.disabled = true;
  loginButton.textContent = "Giriş yapılıyor...";
  showMessage("", "");

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Giriş yapılamadı.");
    }

    showMessage(
      `${data.user.fullName}, giriş başarılı. Panele yönlendiriliyorsun.`,
      "success"
    );

    setTimeout(() => {
      window.location.href =
  data.user.role === "admin" ? "/admin.html" : "/waiter.html";
    }, 500);
  } catch (error) {
    showMessage(error.message);
    loginButton.disabled = false;
    loginButton.innerHTML = `Giriş yap <span>→</span>`;
  }
});

redirectIfLoggedIn();