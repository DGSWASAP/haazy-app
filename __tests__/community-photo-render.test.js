const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;
const path = "/community/posts/1/photos/2";

test.each(["web", "ios", "android"])(
  "renders a private local photo source on %s and clears it on logout",
  async platform => {
    const jpeg = { type: "image/jpeg", size: 3, bytes: Uint8Array.of(255, 216, 255) };
    const fetchPhoto = jest.fn().mockResolvedValue(jpeg);
    const revoke = jest.fn();
    let notify;
    const load = createLoader(
      {
        "expo-router": { useFocusEffect: effect => React.useEffect(effect, [effect]) },
        "expo-image": { Image: "ExpoImage" },
        "react-native": {
          ActivityIndicator: "ActivityIndicator",
          Platform: { OS: platform },
          Text: "Text",
        },
        "../../services/api/community/communityApi": { getCommunityPhoto: fetchPhoto },
        "../../services/session": {
          subscribeSession: listener => {
            notify = listener;
            return jest.fn();
          },
        },
        "./CommunityUI": { Action: "Action" },
      },
      { URL: { createObjectURL: () => "blob:local-photo", revokeObjectURL: revoke } }
    );
    const Photo = load("src/components/community/CommunityPhoto.js").default;
    let view;
    try {
      await act(async () => {
        view = create(React.createElement(Photo, { path, postId: "1", label: "사진" }));
      });
      expect(fetchPhoto).toHaveBeenCalledWith("1", path, expect.anything());
      const image = view.root.findByType("ExpoImage");
      expect(image.props.source).toEqual({
        uri: platform === "web" ? "blob:local-photo" : "data:image/jpeg;base64,/9j/",
      });
      expect(image.props.cachePolicy).toBe("none");
      await act(async () => notify(null, { reason: "logout" }));
      expect(view.root.findAllByType("ExpoImage")).toHaveLength(0);
      if (platform === "web") expect(revoke).toHaveBeenCalledWith("blob:local-photo");
      expect(fetchPhoto.mock.calls[0][2].aborted).toBe(true);
    } finally {
      if (view) await act(async () => view.unmount());
    }
  }
);
