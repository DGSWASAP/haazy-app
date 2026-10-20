/* 로그인/회원가입(Auth) 공통 Style */

import { StyleSheet } from "react-native";
import { LAYOUT } from "../../constants/layout/layout";
import { SEMANTIC } from "../../constants/theme/color";

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 50,
    paddingTop: 75,
  },
  logo_container: {
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    width: 200,
    height: 200,
  },
  scroll: {
    padding: 24,
    paddingTop: LAYOUT.spacing.xl,
    gap: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    marginBottom: 32,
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
    color: SEMANTIC.primary,
  },
});
