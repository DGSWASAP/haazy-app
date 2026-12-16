const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const babel = require("@babel/core");

module.exports = function createLoader(mocks = {}, globals = {}) {
  const cache = new Map();
  const asyncStore = new Map();
  const root = path.resolve(__dirname, "../..");

  function resolveAlias(specifier) {
    if (specifier.startsWith("@components/")) {
      return path.resolve(root, "src/components", specifier.slice("@components/".length));
    }
    if (specifier.startsWith("@constants/")) {
      return path.resolve(root, "src/constants", specifier.slice("@constants/".length));
    }
    if (specifier.startsWith("@services/")) {
      return path.resolve(root, "src/services", specifier.slice("@services/".length));
    }
    if (specifier.startsWith("@routes/")) {
      return path.resolve(root, "src/routes", specifier.slice("@routes/".length));
    }
    if (specifier.startsWith("@screens/")) {
      return path.resolve(root, "src/screens", specifier.slice("@screens/".length));
    }
    if (specifier.startsWith("@app/")) {
      return path.resolve(root, "app", specifier.slice("@app/".length));
    }
    if (specifier.startsWith("@assets/")) {
      return path.resolve(root, "assets", specifier.slice("@assets/".length));
    }
    if (specifier.startsWith("@/") || specifier.startsWith("~/")) {
      const rest = specifier.slice(2);
      const srcTarget = path.resolve(root, "src", rest);
      if (
        fs.existsSync(srcTarget) ||
        fs.existsSync(srcTarget + ".js") ||
        fs.existsSync(path.join(srcTarget, "index.js"))
      ) {
        return srcTarget;
      }
      return path.resolve(root, rest);
    }
    return null;
  }

  function load(file) {
    const aliased = resolveAlias(file);
    const target = aliased || file;
    const resolved = path.isAbsolute(target) ? target : path.resolve(root, target);
    const filename =
      fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()
        ? path.join(resolved, "index.js")
        : resolved.endsWith(".js") || resolved.endsWith(".json")
          ? resolved
          : `${resolved}.js`;

    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);

    if (filename.endsWith(".json")) {
      module.exports = JSON.parse(fs.readFileSync(filename, "utf8"));
      return module.exports;
    }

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
      if (name === "@expo/vector-icons/createIconSet") return () => "IconSet";
      // Package-level icon fixtures also cover individual icon entry points.
      if (name.startsWith("@expo/vector-icons/") && mocks["@expo/vector-icons"])
        return mocks["@expo/vector-icons"][name.split("/").at(-1)];
      if (name === "expo-location") return {};
      if (name === "expo-file-system") {
        return {
          File: class {
            constructor(uri) {
              this.uri = uri;
              this.name = uri.split("/").at(-1);
              this.type = this.name.endsWith(".png") ? "image/png" : "image/jpeg";
            }
            async bytes() {
              return Uint8Array.of(1);
            }
          },
        };
      }
      if (name === "expo-secure-store") {
        return {
          getItemAsync: async k => asyncStore.get(k) || null,
          setItemAsync: async (k, v) => asyncStore.set(k, String(v)),
          deleteItemAsync: async k => asyncStore.delete(k),
        };
      }
      if (name === "@react-native-async-storage/async-storage") {
        const asyncMock = {
          getItem: async k => asyncStore.get(k) || null,
          setItem: async (k, v) => asyncStore.set(k, String(v)),
          removeItem: async k => asyncStore.delete(k),
          clear: async () => asyncStore.clear(),
        };
        return { ...asyncMock, default: asyncMock };
      }
      if (name === "react-native") {
        return {
          Platform: { OS: "web", select: v => (v ? v.web || v.default : "web") },
          StyleSheet: {
            create: v => v,
            flatten: value =>
              Array.isArray(value)
                ? Object.assign({}, ...value.flat(Infinity).filter(Boolean))
                : value,
          },
          Text: "Text",
          View: "View",
          Image: "Image",
          Pressable: "Pressable",
          Keyboard: { addListener: () => ({ remove: () => {} }) },
        };
      }
      if (/\.(png|jpe?g|svg|gif|webp|ttf)$/i.test(name)) return name;
      const aliasTarget = resolveAlias(name);
      if (aliasTarget) {
        return load(aliasTarget);
      }
      if (name.startsWith("."))
        return load(
          path.resolve(path.dirname(filename), name.endsWith(".js") ? name : `${name}.js`)
        );
      return require(name);
    };

    vm.runInNewContext(
      `(function(require,module,exports){${source}\n})`,
      {
        console,
        process,
        Date,
        URL,
        AbortController,
        fetch,
        TextDecoder,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        globalThis: {
          localStorage: {
            getItem: k => asyncStore.get(k) || null,
            setItem: (k, v) => asyncStore.set(k, String(v)),
            removeItem: k => asyncStore.delete(k),
          },
          ...globals.globalThis,
        },
        ...globals,
      },
      { filename }
    )(requireFile, module, module.exports);
    return module.exports;
  }
  return load;
};
