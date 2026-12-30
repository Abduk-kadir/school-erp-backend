export const wrap = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req))
      .then(data => res.json({ success: true, data }))
      .catch(next);
  };
};
