/*
  MenuMind sayfa yönlendirme katmanı
  - Sayfa adreslerini tek merkezde tutar.
  - Giriş sonrası güvenli geri dönüş yapar.
  - İstemci tarafında rol kontrolü sağlar.
  API uçlarındaki rol kontrolleri ise güvenlik için sunucuda ayrıca uygulanır.
*/
(function createMenuMindRouter() {
  const routes = {
    home: "/",
    login: "/giris",
    waiter: "/garson",
    admin: "/yonetici",
  };

  const roleRoutes = {
    waiter: routes.waiter,
    admin: routes.admin,
  };

  let csrfPromise = null;

  function getCsrfToken() {
    if (!csrfPromise) {
      csrfPromise = fetch("/api/auth/csrf", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("Güvenlik doğrulaması alınamadı.");
          return (await response.json()).csrfToken;
        })
        .catch((error) => {
          csrfPromise = null;
          throw error;
        });
    }
    return csrfPromise;
  }

  async function apiFetch(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    if (["GET", "HEAD", "OPTIONS"].includes(method)) return fetch(url, options);

    const headers = new Headers(options.headers);
    async function send() {
      headers.set("X-CSRF-Token", await getCsrfToken());
      return fetch(url, { ...options, headers });
    }

    let response = await send();
    if (response.status === 403) {
      const data = await response.clone().json().catch(() => null);
      if (data?.code === "CSRF_INVALID") {
        csrfPromise = null;
        response = await send();
      }
    }
    if (response.ok && (url === "/api/auth/login" || url === "/api/auth/logout")) {
      csrfPromise = null;
    }
    return response;
  }

  function go(path, { replace = false } = {}) {
    const method = replace ? "replace" : "assign";
    window.location[method](path);
  }

  function dashboardFor(user) {
    return roleRoutes[user?.role] || routes.home;
  }

  function getSafeReturnTo(user) {
    const returnTo = new URLSearchParams(window.location.search).get(
      "returnTo"
    );

    const allowedReturnRoutes = new Set([routes.waiter, routes.admin]);

    if (!returnTo || !returnTo.startsWith("/") || !allowedReturnRoutes.has(returnTo)) {
      return null;
    }

    if (returnTo === routes.admin && user?.role !== "admin") {
      return null;
    }

    if (returnTo === routes.waiter && !["waiter", "admin"].includes(user?.role)) {
      return null;
    }

    return returnTo;
  }

  function redirectAfterLogin(user) {
    go(getSafeReturnTo(user) || dashboardFor(user), { replace: true });
  }

  async function getCurrentUser() {
    const response = await fetch("/api/auth/me");

    if (!response.ok) {
      throw new Error("Oturum bilgisi alınamadı.");
    }

    const data = await response.json();
    return data.user || null;
  }

  async function requireRole(allowedRoles) {
    try {
      const user = await getCurrentUser();

      if (!user) {
        const returnTo = encodeURIComponent(
          `${window.location.pathname}${window.location.search}`
        );
        go(`${routes.login}?returnTo=${returnTo}`, { replace: true });
        return null;
      }

      if (!allowedRoles.includes(user.role)) {
        go(dashboardFor(user), { replace: true });
        return null;
      }

      return user;
    } catch {
      go(routes.login, { replace: true });
      return null;
    }
  }

  async function redirectIfAuthenticated() {
    try {
      const user = await getCurrentUser();

      if (user) {
        redirectAfterLogin(user);
      }
    } catch {
      // Sunucu kapalıysa giriş formu ekranda kalır.
    }
  }

  async function logout() {
    if (!window.confirm("Çıkış yapmak istediğinizden emin misiniz?")) {
      return false;
    }

    try {
      const response = await apiFetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error("Çıkış yapılamadı.");
      }
      go(`${routes.login}?cikis=1`, { replace: true });
      return true;
    } catch {
      window.alert("Çıkış yapılamadı. Lütfen bağlantını kontrol edip tekrar dene.");
      return false;
    }
  }

  // Tarayıcı geri düğmesi önbellekteki eski personel ekranını gösterirse
  // sayfayı yeniden açıp sunucudaki oturum kontrolünü çalıştır.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && [routes.waiter, routes.admin].includes(window.location.pathname)) {
      window.location.reload();
    }
  });

  window.MenuMindRouter = {
    routes,
    apiFetch,
    go,
    dashboardFor,
    getCurrentUser,
    redirectAfterLogin,
    redirectIfAuthenticated,
    requireRole,
    logout,
  };
})();
