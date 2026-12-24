function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({
        message: "Bu işlem için giriş yapmalısın.",
      });
    }

    if (!allowedRoles.includes(req.session.user.role)) {
      return res.status(403).json({
        message: "Bu sayfaya erişim yetkin yok.",
      });
    }

    next();
  };
}

module.exports = { requireRole };
