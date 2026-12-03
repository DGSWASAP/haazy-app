import { Redirect } from "expo-router";
import { ROUTES } from "../../src/routes/routes";

export default function ErrandsRedirect() {
  return <Redirect href={{ pathname: ROUTES.LOST_FOUND, params: { board: "errand" } }} />;
}
