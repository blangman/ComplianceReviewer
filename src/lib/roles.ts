export type AppRole = "marketer" | "reviewer" | "senior_reviewer" | "admin";

export const ROLE_LABEL: Record<AppRole, string> = {
  marketer: "Marketer",
  reviewer: "Reviewer",
  senior_reviewer: "Senior reviewer",
  admin: "Admin",
};

// Mirrors the database (assert_can_review, submit_ad): admins configure, they don't review.
export const canReview = (role: AppRole) => role === "reviewer" || role === "senior_reviewer";
export const canSubmit = (role: AppRole) => role === "marketer";

/** Where each role lands after signing in. */
export const homeFor = (role: AppRole) => (role === "marketer" ? "/submissions" : "/queue");

/** Demo accounts (fictional, seeded by supabase/seed.sql), shown on the sign-in page. */
export const DEMO_PASSWORD = "clearpath-demo";
export const DEMO_ACCOUNTS: { email: string; name: string; role: AppRole; does: string }[] = [
  {
    email: "maya.chen@clearpath.example",
    name: "Maya Chen",
    role: "marketer",
    does: "Submits ads",
  },
  {
    email: "leo.park@clearpath.example",
    name: "Leo Park",
    role: "marketer",
    does: "Submits affiliate copy",
  },
  {
    email: "jordan.ellis@clearpath.example",
    name: "Jordan Ellis",
    role: "reviewer",
    does: "Reviews the queue",
  },
  {
    email: "priya.raman@clearpath.example",
    name: "Priya Raman",
    role: "senior_reviewer",
    does: "Senior queue and QA",
  },
  {
    email: "sam.ortiz@clearpath.example",
    name: "Sam Ortiz",
    role: "admin",
    does: "Rules and library",
  },
];
