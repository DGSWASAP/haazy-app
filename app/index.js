import { Redirect } from "expo-router";
import { ROUTES } from "../src/routes/routes";

export default function Index() {
  return <Redirect href={ROUTES.ERRANDS} />;
}
