const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const babel = require(process.env.BABEL_CORE || "@babel/core");

function load(path, mocks) {
  const source = process.env.SIGNUP_BASELINE
    ? execFileSync("git", ["show", ":" + path], { encoding: "utf8" })
    : fs.readFileSync(path, "utf8");
  const js = babel.transformSync(source, {
    babelrc: false, configFile: false,
    plugins: [["@babel/plugin-transform-react-jsx", {runtime: "automatic"}],
      "@babel/plugin-transform-modules-commonjs"],
  }).code;
  const module = { exports: {} };
  vm.runInNewContext("(function(require,module,exports){" + js + "\n})", {
    URL, AbortController, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  })(name => mocks[name] ?? {}, module, module.exports);
  return module.exports;
}

const path = "src/services/api/";
const policy = version => ({
  terms: {status: "CONFIGURED", url: "https://example.test/terms"},
  privacy: {status: "CONFIGURED", url: "https://example.test/privacy"},
  termsVersion: version,
});
function harness(initial = policy("v1")) {
  let response = initial;
  let post = () => ({accessToken:"mock-token"});
  let open = async () => {};
  const calls = [];
  const request = async (url, token, options) => {
    calls.push({url, options});
    if (url === "/api/info/public") {
      if (response instanceof Error) throw response;
      return response;
    }
    return url === "/signup" ? post() : { accessToken: "mock-token" };
  };
  const auth = load(path+"auth/auth.js", {
    "../api": {request, retryPreviousSessionLogouts() {}},
    "../../session": {saveSession: async () => true},
    "../../../constants/api": {API_ENDPOINTS: {
      SIGNUP:"/signup", LOGIN:{BASE:"/login", GOOGLE:"/google-login"},
    }},
  });
  const guides = load(path+"settings/guidesApi.js", {"../api":{request}});
  let cursor = 0, focus, nodes = [], slots = [];
  const pending = [];
  const jsx = (type, props) => {nodes.push({type, props}); return props;};
  const verification = {email:"mock@dgsw.hs.kr",emailVerificationToken:"mock"};
  const router = {canDismiss:()=>false,replace(){},push(){}};
  const react = {
    useState(init) {
      const i=cursor++;
      if (!(i in slots)) slots[i]=typeof init === "function" ? init() : init;
      return [slots[i], value => {slots[i]=typeof value === "function" ? value(slots[i]) : value;}];
    },
    useRef(init) {const i=cursor++; return slots[i] ??= {current:init};},
    useCallback(fn) {return fn;},
    useEffect(fn, deps) {
      const i=cursor++, prev=slots[i];
      if (!prev || deps.some((value,j)=>value!==prev.deps[j])) {
        slots[i]={deps};
        pending.push(fn);
      }
    },
  };
  const mocks = {
    "react/jsx-runtime":{jsx,jsxs:jsx}, react,
    "expo-router":{useRouter:()=>router,useFocusEffect:fn=>{focus=fn;}},
    "react-native":{Text:"Text",Linking:{openURL:()=>open()},StyleSheet:{create:x=>x},Platform:{OS:"web"}},
    "../../components/auth/AuthButton":{AuthButton:"button"},
    "../../components/auth/FormField":{FormField:"field"},
    "../../components/auth/ErrorText":{ErrorText:"error"},
    "../../components/auth/styles":{styles:{}},
    "../../constants/regex":{REGEX:{NAME:/./,PASSWORD:/./,VERIFICATION_CODE:/./}},
    "../../constants/theme/color":{Colors:{light:{}},SEMANTIC:{}},
    "../../routes/routes":{ROUTES:{GUIDES:"guides"}},
    "../../services/api/auth/auth":auth,
    "../../services/api/settings/guidesApi":guides,
    "../../services/signupVerification":{getSignupVerification:()=>verification,clearSignupVerification(){}},
  };
  let Screen;
  function render() {cursor=0;nodes=[];Screen();}
  return {
    calls, auth, guides, reply(value){response=value;},
    onPost(fn){post=fn;}, onOpen(fn){open=fn;},
    async mount(name="SignupScreen") {
      Screen=load("src/screens/auth/"+name+".js",mocks).default;
      render(); focus?.(); pending.splice(0).forEach(fn=>fn()); await new Promise(setImmediate); render();
    },
    render,
    button(){return nodes.find(x=>x.type==="button"&&x.props.title==="회원가입").props;},
    checkbox(){return nodes.find(x=>x.props.accessibilityRole==="checkbox")?.props;},
    fill(){
      for(const x of nodes.filter(x=>x.type==="field"))
        x.props.onChangeText?.(x.props.label==="이름"?"홍길동":"Password1!");
      render();
    },
    nodes(){return nodes;},
  };
}

test("signup requires consent and forwards the version through the real request boundary", async()=>{
  const h=harness();
  await h.mount(); h.fill();
  assert.equal(h.button().disabled,true);
  await h.button().onPress();
  assert.equal(h.calls.some(x=>x.url==="/signup"),false);
  assert.equal(h.checkbox().accessibilityState.checked,false);
  h.checkbox().onPress(); h.render();
  await h.button().onPress();
  assert.equal(h.calls.find(x=>x.url==="/signup").options.body.termsVersion,"v1");
});

test("policy drift clears consent and blocks the POST", async()=>{
  const h=harness();
  await h.mount(); h.fill(); h.checkbox().onPress(); h.render();
  h.reply(policy("v2"));
  await h.button().onPress(); h.render();
  assert.equal(h.calls.some(x=>x.url==="/signup"),false);
  assert.equal(h.checkbox().accessibilityState.checked,false);
});

test("missing terms URL blocks signup",async()=>{
  const h=harness({...policy("v1"),terms:{status:"CONFIGURED",url:null}});
  await h.mount(); h.fill();
  assert.equal(h.button().disabled,true);
  assert.equal(h.checkbox().disabled,true);
});

test("the deployed unversioned guide keeps signup disabled and explains the missing version", async () => {
  const { terms, privacy } = policy("v1");
  const h = harness({ terms, privacy });
  await h.mount();
  h.fill();
  assert.equal(h.button().disabled, true);
  assert.equal(h.checkbox().disabled, true);
  assert.ok(h.nodes().some(node => node.props.message === "가입에 필요한 이용약관 버전을 확인할 수 없습니다."));
  await h.button().onPress();
  assert.equal(h.calls.some(call => call.url === "/signup"), false);
});

test("email verification shows the privacy notice before sending",async()=>{
  const h=harness();
  await h.mount("EmailVerificationScreen");
  assert.ok(h.nodes().some(x=>x.props.children==="개인정보 처리방침 보기"));
  assert.equal(h.calls.length,0);
});

test("email and Google login keep their existing request fields",async()=>{
  const h=harness();
  await h.auth.login(" mock@dgsw.hs.kr ","mock-password");
  await h.auth.googleLogin("mock-id");
  assert.deepEqual(JSON.parse(JSON.stringify(h.calls.map(x=>x.options.body))),[
    {email:"mock@dgsw.hs.kr",password:"mock-password"},{googleIdToken:"mock-id"},
  ]);
});

test("POST policy rejection requires fresh consent", async()=>{
  const h=harness();
  await h.mount(); h.fill(); h.checkbox().onPress(); h.render();
  h.onPost(() => {
    h.reply(policy("v2"));
    throw Object.assign(new Error("policy"), { status: 400, data: { code: "VALIDATION_FAILED" } });
  });
  await h.button().onPress(); h.render();
  assert.equal(h.checkbox().accessibilityState.checked,false);
  assert.equal(h.button().disabled,true);
  assert.equal(h.calls.filter(x=>x.url==="/api/info/public").length,3);
});

test("a verification error preserves consent and does not trigger a policy lookup", async () => {
  const h = harness();
  await h.mount();
  h.fill();
  h.checkbox().onPress();
  h.render();
  h.onPost(() => {
    throw Object.assign(new Error("이메일을 다시 인증해주세요."), {
      status: 400,
      data: { code: "EMAIL_VERIFICATION_REQUIRED" },
    });
  });
  await h.button().onPress();
  h.render();
  assert.equal(h.checkbox().accessibilityState.checked, true);
  assert.equal(h.calls.filter(call => call.url === "/api/info/public").length, 2);
  assert.ok(h.nodes().some(node => node.props.message === "이메일을 다시 인증해주세요."));
});

test("an unavailable policy recheck preserves consent and the original validation error", async () => {
  const h = harness();
  await h.mount();
  h.fill();
  h.checkbox().onPress();
  h.render();
  h.onPost(() => {
    h.reply(new Error("네트워크 오류"));
    throw Object.assign(new Error("입력값을 확인해주세요."), {
      status: 400,
      data: { code: "VALIDATION_FAILED" },
    });
  });
  await h.button().onPress();
  h.render();
  assert.equal(h.checkbox().accessibilityState.checked, true);
  assert.ok(h.nodes().some(node => node.props.message === "입력값을 확인해주세요."));
});

test("a late link failure cannot reset a submission in progress", async()=>{
  const h=harness();
  await h.mount(); h.fill(); h.checkbox().onPress(); h.render();
  let fail;
  h.onOpen(()=>new Promise((_,reject)=>{fail=reject;}));
  const link=h.nodes().find(x=>x.props.accessibilityLabel==="서비스 이용약관");
  const opened=link.props.onPress();
  let finish;
  h.onPost(()=>new Promise(resolve=>{finish=resolve;}));
  const submitted=h.button().onPress();
  await new Promise(setImmediate);
  fail(new Error("open failed"));
  await opened;
  h.render();
  assert.equal(h.checkbox().accessibilityState.checked,true);
  finish({});
  await submitted;
});
