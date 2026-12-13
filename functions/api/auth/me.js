import { json } from "../../../lib/http.js";
import { currentUser } from "../../../lib/auth.js";

export async function onRequestGet(context) {
  const user = await currentUser(context);
  if (!user) return json({ user: null }, 200);
  return json({ user });
}
