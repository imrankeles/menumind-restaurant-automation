const router = require("express").Router();
const path = require("path");

const clientDirectory = path.join(__dirname, "../../../client");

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

// Uygulamanın okunabilir, merkezi sayfa rotaları.
router.get(["/", "/ana-sayfa"], sendClientPage("index.html"));

router.get(["/giris", "/login.html"], (req, res) => {
  if (req.session.user) {
    return res.redirect(dashboardPathFor(req.session.user));
  }

  return res.sendFile(path.join(clientDirectory, "login.html"));
});

router.get(
  ["/garson", "/waiter.html"],
  requirePageRole("waiter", "admin"),
  sendClientPage("waiter.html"),
);

router.get(["/yonetici", "/admin.html"], requirePageRole("admin"), sendClientPage("admin.html"));

module.exports = router;
