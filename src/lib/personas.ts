// Demo personas (no real auth). IDs match supabase/seed.sql.
export type AppRole = "marketer" | "reviewer" | "senior_reviewer" | "admin";

export interface Persona {
  id: string;
  name: string;
  role: AppRole;
  blurb: string;
}

export const PERSONAS: Persona[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Maya Chen",
    role: "marketer",
    blurb: "Growth marketer: submits ads",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Leo Park",
    role: "marketer",
    blurb: "Partner manager: submits affiliate copy",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Jordan Ellis",
    role: "reviewer",
    blurb: "Compliance reviewer",
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    name: "Priya Raman",
    role: "senior_reviewer",
    blurb: "Senior compliance reviewer",
  },
  {
    id: "00000000-0000-4000-8000-000000000005",
    name: "Sam Ortiz",
    role: "admin",
    blurb: "Compliance admin",
  },
];

export const DEFAULT_PERSONA_ID = PERSONAS[2].id; // Jordan: the reviewer-first demo
export const PERSONA_COOKIE = "cp_persona";

export const ROLE_LABEL: Record<AppRole, string> = {
  marketer: "Marketer",
  reviewer: "Reviewer",
  senior_reviewer: "Senior reviewer",
  admin: "Admin",
};

export function personaById(id: string | undefined): Persona | undefined {
  return PERSONAS.find((p) => p.id === id);
}

// Mirrors the database (assert_can_review, submit_ad): admins configure, they don't review.
export const canReview = (role: AppRole) => role === "reviewer" || role === "senior_reviewer";
export const canSubmit = (role: AppRole) => role === "marketer";
