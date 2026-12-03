import { currentPersona } from "@/lib/session";
import { PersonaSelect } from "./persona-select";

export async function PersonaSwitcher() {
  const me = await currentPersona();
  return <PersonaSelect currentId={me.id} />;
}
