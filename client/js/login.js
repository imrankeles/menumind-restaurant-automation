const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const loginButton = document.querySelector("#login-submit-button");

function showMessage(message, type = "error") {
  loginMessage.textContent = message;
  loginMessage.className = `login-message ${type}`;
}

async function redirectIfLoggedIn() {
  await MenuMindRouter.redirectIfAuthenticated();
}

const credentialFields = [loginForm.elements.email, loginForm.elements.password];

function clearCredentials() {
  loginForm.reset();
  for (const field of credentialFields) {
    field.readOnly = document.activeElement !== field;
  }
}

for (const field of credentialFields) {
  field.addEventListener("focus", () => {
    field.readOnly = false;
  });
}

clearCredentials();
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    clearCredentials();
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = loginForm.email.value.trim();
  const password = loginForm.password.value;

  if (!email || !password) {
    showMessage("E-posta adresini ve şifreni gir.");
    return;
  }

  loginButton.disabled = true;
  loginButton.textContent = "Giriş yapılıyor...";
  showMessage("", "");

  try {
    const response = await MenuMindRouter.apiFetch("/api/auth/login", {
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
      MenuMindRouter.redirectAfterLogin(data.user);
    }, 500);
  } catch (error) {
    showMessage(error.message);
    loginButton.disabled = false;
    loginButton.innerHTML = `Giriş yap <span>→</span>`;
  }
});

redirectIfLoggedIn();
