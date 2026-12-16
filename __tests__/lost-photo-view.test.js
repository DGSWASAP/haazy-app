const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("web lost photos release the right URL on replacement, blur, failed preview and unmount", async () => {
  let focused = true;
  const pending = [];
  const createUrl = jest.fn(blob => "blob:" + blob.name);
  const revoke = jest.fn();
  const load = createLoader(
    {
      "react-native": {
        View: "View",
        Text: "Text",
        Image: "Image",
        Modal: "Modal",
        Pressable: "Pressable",
        ActivityIndicator: "ActivityIndicator",
        StyleSheet: { create: s => s },
        Platform: { OS: "web" },
      },
      "expo-router": {
        // eslint-disable-next-line react-hooks/exhaustive-deps
        useFocusEffect: callback =>
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      },
      "../../constants/images": { IMAGES: { LOGO: 1 } },
      "../../screens/lostFound/styles": { useLostTheme: () => ({ styles: {}, palette: {} }) },
      "../PrimaryButton": { PrimaryButton: "PrimaryButton" },
      "../PhotoTiles": { photoTileStyles: {} },
      "../../services/api/lostFound/lostFoundApi": {
        getLostPhoto: (item, id, token, signal) =>
          new Promise(resolve => pending.push({ signal, resolve })),
      },
    },
    { URL: { createObjectURL: createUrl, revokeObjectURL: revoke } }
  );
  const Photo = load("src/components/lostFound/LostPhoto.js").default;
  const render = id => React.createElement(Photo, { itemId: "1", photo: { id }, index: 0 });
  let tree;
  const image = () => tree.root.findByType("Image").props;
  const press = () => act(async () => tree.root.findByType("Pressable").props.onPress());
  try {
    await act(async () => {
      tree = create(render("1"));
    });
    await act(async () => tree.update(render("2")));
    expect(pending[0].signal.aborted).toBe(true);
    await act(async () => pending[1].resolve({ name: "second" }));
    const firstImage = image();
    expect(firstImage.source.uri).toBe("blob:second");
    await act(async () => pending[0].resolve({ name: "stale" }));
    expect(createUrl).toHaveBeenCalledTimes(1);
    await act(async () => tree.update(render("3")));
    expect(revoke.mock.calls).toEqual([["blob:second"]]);
    await act(async () => pending[2].resolve({ name: "third" }));
    await act(async () => firstImage.onError());
    expect(image().source.uri).toBe("blob:third");
    await press();
    const full = tree.root.findByType("Modal").findByType("Image");
    expect(full.props.source.uri).toBe("blob:third");
    await act(async () => full.props.onError());
    expect(revoke).toHaveBeenLastCalledWith("blob:third");
    expect(tree.root.findByType("Pressable").props.accessibilityLabel).toContain("다시 불러오기");
    await press();
    await act(async () => pending[3].resolve({ name: "retried" }));
    await press();
    focused = false;
    await act(async () => tree.update(render("3")));
    expect(tree.root.findAllByType("Image")).toHaveLength(0);
    expect(revoke).toHaveBeenLastCalledWith("blob:retried");
    focused = true;
    await act(async () => tree.update(render("3")));
    await act(async () => pending[4].resolve({ name: "focused" }));
    expect(image().source.uri).toBe("blob:focused");
  } finally {
    await act(async () => tree?.unmount());
  }
  expect(revoke.mock.calls).toEqual([
    ["blob:second"],
    ["blob:third"],
    ["blob:retried"],
    ["blob:focused"],
  ]);
});
