/* 로그인/회원가입(Auth) 공통 Style */

import { StyleSheet } from "react-native";
import { LAYOUT } from "../../constants/layout/layout";
import { SEMANTIC } from "../../constants/theme/color";
import { Fonts } from "../../constants/theme/typography";

export const styles = StyleSheet.create({
  backButton: {
    position: "absolute",
    top: 0,
    left: 24,
    zIndex: 10,
    padding: 8,
  },
  container: {
    flex: 1,
    paddingHorizontal: 50,
  },
  logo_container: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 45,
  },
  logo: {
    width: 200,
    height: (200 * 75) / 196,
  },
  scroll: {
    padding: LAYOUT.spacing.lg,
    paddingTop: LAYOUT.spacing.md,
    gap: 50,
  },
  title_container: {
    alignSelf: "flex-start",
  },
  title: {
    fontSize: 26,
    fontFamily: Fonts.title,
  },
  form_container: {
    gap: 20,
  },
  error_container: {
    marginBottom: LAYOUT.spacing.sm,
    padding: 0,
    margin: 0,
  },
  confirm_container: {
    verticalAlign: "bottom",
    paddingBlockEnd: 50,
  },
  footer: {
    marginTop: 24,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
  },
  footerText: {
    fontSize: 14,
  },
  link: {
    fontWeight: "600",
    color: SEMANTIC.secondary,
  },
  background_icon: {
    width: 300,
    aspectRatio: 1,
  },
});
