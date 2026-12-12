import { AuthorModeration } from "../../../src/components/community/PostModeration";
import { useIdentityRevision } from "../../../src/providers/CurrentUserProvider";

export default function MyPostModeration() {
  return <AuthorModeration key={useIdentityRevision()} />;
}
