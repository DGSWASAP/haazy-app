const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const babel = require("@babel/core");

module.exports = function createLoader(mocks = {}, globals = {}) {
  const cache = new Map();
  const root = path.resolve(__dirname, "../..");
  function load(file) {
    const filename = path.resolve(root, file);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const source = babel.transformSync(fs.readFileSync(filename, "utf8"), {
      babelrc: false,
      configFile: false,
      plugins: [
        ["@babel/plugin-transform-react-jsx", { runtime: "automatic" }],
        "@babel/plugin-transform-modules-commonjs",
      ],
    }).code;
    const requireFile = name => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name.startsWith(".")) return load(path.resolve(path.dirname(filename), `${name}.js`));
      return require(name);
    };
    vm.runInNewContext(
      `(function(require,module,exports){${source}\n})`,
      {
        console,
        process,
        Date,
        AbortController,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        ...globals,
      },
      { filename }
    )(requireFile, module, module.exports);
    return module.exports;
  }
  return load;
};
