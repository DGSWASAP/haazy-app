/* global __dirname */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const babel = require("@babel/core");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
function screen(file, services) {
    const routes = [];
    let clock = Date.now(),
        tick;
    const Native = {
        KeyboardAvoidingView: "view",
        ScrollView: "scroll",
        Text: "text",
        Platform: { OS: "web" },
    };
    const mockComponent = name =>
        function MockField(props) {
            return React.createElement(name, props);
        };
    const source = babel.transformSync(
        fs.readFileSync(path.resolve(__dirname, "../app", file), "utf8"),
        {
            babelrc: false,
            configFile: false,
            plugins: [
                ["@babel/plugin-transform-react-jsx", { runtime: "automatic" }],
                "@babel/plugin-transform-modules-commonjs",
            ],
        }
    ).code;
    const module = { exports: {} };
    const requireMock = name => {
        if (name === "react") return React;
        if (name === "react/jsx-runtime") return require("react/jsx-runtime");
        if (name === "react-native") return Native;
        if (name === "expo-router")
            return { useRouter: () => ({ replace: url => routes.push(url) }) };
        if (name.endsWith("/auth")) return services;
        if (name.endsWith("/regex")) {
            const constants = { exports: {} };
            const code = babel.transformSync(
                fs.readFileSync(path.resolve(__dirname, "../src/constants/regex.js"), "utf8"),
                {
                    babelrc: false,
                    configFile: false,
                    plugins: ["@babel/plugin-transform-modules-commonjs"],
                }
            ).code;
            vm.runInNewContext(code, { exports: constants.exports });
            return constants.exports;
        }
        if (name.endsWith("/FormField")) return { FormField: mockComponent("input") };
        if (name.endsWith("/PrimaryButton")) return { PrimaryButton: mockComponent("button") };
        if (name.endsWith("/ErrorText")) return { ErrorText: mockComponent("error") };
        throw new Error(`Unmocked ${name}`);
    };
    vm.runInNewContext(
        `(function(require,module,exports){${source}\n})`,
        {
            Date: { now: () => clock },
            setInterval: fn => {
                tick = fn;
                return 1;
            },
            clearInterval: () => {},
        },
        { filename: file }
    )(requireMock, module, module.exports);
    return {
        Component: module.exports.default,
        routes,
        advance: ms => {
            clock += ms;
            tick();
        },
    };
}
function field(tree, label) {
    return tree.root.findAllByType("input").find(x => x.props.label === label);
}
function button(tree, title) {
    return tree.root.findAllByType("button").find(x => x.props.title === title);
}
test("login sends email/password and only navigates after authentication", async () => {
    const calls = [];
    const ui = screen("login.js", { login: async (...args) => calls.push(args) });
    let tree;
    await act(async () => {
        tree = create(React.createElement(ui.Component));
    });
    assert.equal(button(tree, "로그인").props.disabled, true);
    await act(async () => {
        field(tree, "이메일").props.onChangeText("user@example.com");
        field(tree, "비밀번호").props.onChangeText("Password1!");
    });
    assert.equal(button(tree, "로그인").props.disabled, false);
    await act(async () => {
        await button(tree, "로그인").props.onPress();
    });
    assert.deepEqual(calls, [["user@example.com", "Password1!"]]);
    assert.deepEqual(ui.routes, ["/home"]);
    await act(async () => tree.unmount());
});
test("signup requires confirmed email; email edits and token expiration invalidate verification", async () => {
    const calls = [];
    const ui = screen("signup.js", {
        checkEmail: async () => ({ registered: false }),
        sendEmailVerification: async () => {},
        confirmEmailVerification: async () => ({ verificationToken: "verified", expiresIn: 900 }),
        signup: async body => calls.push(body),
    });
    let tree;
    await act(async () => {
        tree = create(React.createElement(ui.Component));
    });
    await act(async () => {
        for (const [label, value] of [
            ["이메일", "user@example.com"],
            ["이름 (최대 30자)", "Name"],
            ["닉네임 (최대 30자)", "Nick"],
            ["비밀번호 (8~72자, 영문·숫자·특수문자 포함)", "Password1!"],
            ["비밀번호 확인", "Password1!"],
        ])
            field(tree, label).props.onChangeText(value);
    });
    assert.ok(button(tree, "회원가입").props.disabled);
    await act(async () => {
        await button(tree, "인증번호 발송").props.onPress();
    });
    assert.ok(tree.root.findAllByType("button").some(x => x.props.title.includes("60초")));
    await act(async () => field(tree, "인증번호 (6자리)").props.onChangeText("123456"));
    await act(async () => {
        await button(tree, "이메일 인증").props.onPress();
    });
    assert.ok(!button(tree, "회원가입").props.disabled);
    await act(async () => {
        await button(tree, "회원가입").props.onPress();
    });
    assert.equal(calls[0].email, "user@example.com");
    assert.equal(calls[0].emailVerificationToken, "verified");
    assert.deepEqual(ui.routes, ["/login"]);
    await act(async () => ui.advance(900001));
    assert.ok(button(tree, "회원가입").props.disabled);
    await act(async () => field(tree, "이메일").props.onChangeText("other@example.com"));
    assert.ok(button(tree, "회원가입").props.disabled);
    assert.ok(button(tree, "이메일 인증").props.disabled);
    await act(async () => tree.unmount());
});
