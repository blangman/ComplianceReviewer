import "server-only";
import { cookies } from "next/headers";
import { DEFAULT_PERSONA_ID, PERSONA_COOKIE, personaById, type Persona } from "./personas";

/** The demo persona for this request (cookie), falling back to the reviewer. */
export async function currentPersona(): Promise<Persona> {
  const id = (await cookies()).get(PERSONA_COOKIE)?.value;
  return personaById(id) ?? personaById(DEFAULT_PERSONA_ID)!;
}
