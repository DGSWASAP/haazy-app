const React = require("react");

// Exercise the same header and per-item render callbacks as the native list.
module.exports = function CommentList(props) {
  const { data, keyExtractor, renderItem, ListHeaderComponent } = props;
  return React.createElement(
    "FlatList",
    props,
    ListHeaderComponent,
    data.map((item, index) =>
      React.createElement(
        React.Fragment,
        { key: keyExtractor(item, index) },
        renderItem({ item, index })
      )
    )
  );
};
