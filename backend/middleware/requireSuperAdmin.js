module.exports = (req, res, next) => {
  if (req.user?.role !== 'superadmin')
    return res.status(403).json({ success: false, message: 'Accès réservé au super-administrateur EKAJY' });
  next();
};
