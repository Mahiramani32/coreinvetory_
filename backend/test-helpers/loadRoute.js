// Test helpers. They let us test the route handlers without a running server or a real MySQL:
//  - loadRoute() loads a route file with express, the database and the auth middleware replaced by fakes
//  - callHandler() calls one handler directly and returns { code, body }
const Module = require("node:module");
const path = require("node:path");

function loadRoute(routeFile, db) {
  const handlers = {};

  const fakeExpress = () => {};
  fakeExpress.Router = () => {
    const router = {};
    for (const method of ["get", "post", "put", "delete"]) {
      // the last function passed to router.post("/x", verifyToken, handler) is the real handler
      router[method] = (route, ...fns) => {
        handlers[`${method.toUpperCase()} ${route}`] = fns[fns.length - 1];
      };
    }
    return router;
  };

  const original = Module._load;
  Module._load = function (request, parent, ...rest) {
    if (request === "express") return fakeExpress;
    if (request.endsWith("config/db")) return db;
    if (request.endsWith("middleware/auth")) {
      return { verifyToken: () => {}, adminOnly: () => {} };
    }
    return original.call(this, request, parent, ...rest);
  };

  try {
    const file = path.join(__dirname, "..", "routes", routeFile);
    delete require.cache[file]; // always bind to the db passed in for this test
    require(file);
  } finally {
    Module._load = original;
  }
  return handlers;
}

function callHandler(handler, { body = {}, params = {}, query = {}, user = { id: 5, role: "admin" } } = {}) {
  return new Promise((resolve, reject) => {
    const res = {
      code: 200,
      status(c) {
        this.code = c;
        return this;
      },
      json(payload) {
        resolve({ code: this.code, body: payload });
      },
    };
    Promise.resolve(handler({ body, params, query, user }, res)).catch(reject);
  });
}

module.exports = { loadRoute, callHandler };
