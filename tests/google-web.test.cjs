const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("./helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function setup({ clientId = "web-client.apps.googleusercontent.com", sdkLoaded = true } = {}) {
  let config;
  let script;
  let tree;
  let failConfig = false;
  let focused = true;
  const tokens = [];
  const rendered = [];
  const node = { replaceChildren() {} };
  const google = {
    initialize: value => {
      config = value;
    },
    renderButton: (container, options) => rendered.push({ container, options }),
  };
  const browser = sdkLoaded ? { google: { accounts: { id: google } } } : {};
  const load = createLoader(
    {
      "@react-navigation/native": { useIsFocused: () => focused },
      "../../services/api/auth/auth": {
        getGoogleConfig: async () => {
          if (failConfig) throw new Error("offline");
          return { clientId };
        },
      },
      "./AuthButton": { AuthButton: props => React.createElement("button", props) },
      "./ErrorText": { ErrorText: props => React.createElement("error", props) },
    },
    {
      window: browser,
      document: {
        createElement: () => ({ remove() {} }),
        head: {
          appendChild: value => {
            script = value;
          },
        },
      },
    }
  );
  const Component = load("src/components/auth/GoogleLoginButton.web.js").default;
  const props = { disabled: false, onLogin: async getToken => tokens.push(await getToken()) };
  return {
    tokens,
    rendered,
    get config() {
      return config;
    },
    get tree() {
      return tree;
    },
    async mount() {
      await act(async () => {
        tree = create(React.createElement(Component, props), { createNodeMock: () => node });
      });
    },
    async update(changes) {
      Object.assign(props, changes);
      await act(async () => tree.update(React.createElement(Component, props)));
    },
    async focus(value) {
      focused = value;
      await act(async () => tree.update(React.createElement(Component, props)));
    },
    async unmount() {
      await act(async () => tree.unmount());
    },
    async failScript() {
      await act(async () => script.onerror());
    },
    async loadScript() {
      browser.google = { accounts: { id: google } };
      await act(async () => script.onload());
    },
    failConfig() {
      failConfig = true;
    },
  };
}

test("web official Google button forwards credentials and ignores disabled or unmounted callbacks", async () => {
  const ui = setup();
  await ui.mount();
  assert.equal(ui.config.client_id, "web-client.apps.googleusercontent.com");
  assert.equal(ui.config.auto_select, false);
  assert.equal(ui.rendered.length, 1);
  await act(async () => ui.config.callback({ credential: "web-id-token" }));
  assert.deepEqual(ui.tokens, ["web-id-token"]);
  await ui.update({ disabled: true });
  assert.equal(ui.tree.root.findByType("div").props.inert, true);
  await ui.config.callback({ credential: "disabled-token" });
  await ui.unmount();
  await ui.config.callback({ credential: "late-token" });
  assert.deepEqual(ui.tokens, ["web-id-token"]);
});

test("web script load failure can be retried", async () => {
  const ui = setup({ sdkLoaded: false });
  await ui.mount();
  await ui.failScript();
  assert.ok(ui.tree.root.findByType("error").props.message);
  await act(async () => ui.tree.root.findByType("button").props.onPress());
  await ui.loadScript();
  assert.equal(ui.rendered.length, 1);
  assert.equal(ui.tree.root.findAllByType("error").length, 0);
  await ui.unmount();
});

for (const failure of ["missing client", "network"]) {
  test(`web ${failure} shows retry instead of initializing Google`, async () => {
    const ui = setup({ clientId: failure === "missing client" ? "" : "web-client" });
    if (failure === "network") ui.failConfig();
    await ui.mount();
    assert.equal(ui.rendered.length, 0);
    assert.ok(ui.tree.root.findByType("error").props.message);
    assert.equal(ui.tree.root.findByType("button").props.disabled, false);
    await ui.unmount();
  });
}

test("web credential callback from a previous focus cannot log in after returning", async () => {
  const ui = setup();
  await ui.mount();
  const previousCallback = ui.config.callback;
  await ui.focus(false);
  await ui.focus(true);
  await act(async () => previousCallback({ credential: "late-token" }));
  assert.deepEqual(ui.tokens, []);
  await act(async () => ui.config.callback({ credential: "current-token" }));
  assert.deepEqual(ui.tokens, ["current-token"]);
  await ui.unmount();
});
