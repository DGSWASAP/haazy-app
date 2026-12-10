const createLoader = require("../tests/helpers/load-module.cjs");

describe("Path Aliases Support", () => {
  const load = createLoader();

  test("resolves @routes/* alias", () => {
    const { ROUTES } = load("@routes/routes");
    expect(ROUTES).toBeDefined();
    expect(ROUTES.HOME).toBe("/features/(tabs)/home/Home");
  });

  test("resolves @constants/* alias", () => {
    const { PALETTE } = load("@constants/theme/color");
    expect(PALETTE).toBeDefined();
    expect(PALETTE.green).toBe("#05BA6B");
  });

  test("resolves @services/* alias", () => {
    const mypageApi = load("@services/api/mypageApi");
    expect(mypageApi.getMyProfile).toBeDefined();
  });

  test("resolves @/* alias mapped to src/ and root", () => {
    const { ROUTES } = load("@/routes/routes");
    expect(ROUTES).toBeDefined();
    expect(ROUTES.MYCONFIG).toBe("/features/mypage/myconfig");

    const packageJson = load("@/package.json");
    expect(packageJson.name).toBe("haazy-rn");
  });

  test("resolves ~/ alias mapped to src/ and root", () => {
    const { ROUTES } = load("~/routes/routes");
    expect(ROUTES).toBeDefined();
    expect(ROUTES.MYPOINT).toBe("/features/mypage/mypoint");
  });
});
