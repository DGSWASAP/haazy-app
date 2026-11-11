import { Redirect } from "expo-router";
import SessionGate from "../src/components/SessionGate";
import { ROUTES } from "../src/routes/routes";

export default function Index() {
  return (
    <SessionGate>
      <Redirect href={ROUTES.HOME} />
    </SessionGate>
  );
}
