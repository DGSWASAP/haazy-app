import { Redirect } from "expo-router";
import { useCurrentUser } from "../src/providers/CurrentUserProvider";
import { ROUTES } from "../src/routes/routes";

export default function Index() {
    const { status } = useCurrentUser();

    if (status === "authenticated") {
        return <Redirect href={ROUTES.HOME} />;
    }

    return <Redirect href={ROUTES.LOGIN} />;
}
