module.exports = (req, res, next) => {
  if (req.user?.role === 'testeur' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return res.status(403).json({ success: false, message: 'Action non disponible en mode démo' });
  }
  next();
};
