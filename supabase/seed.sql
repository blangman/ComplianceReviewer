-- Demo data for ClearPath Review. Fictional people, partners and company.
-- Rules mirror src/lib/prescreen/rule-catalog.ts (regenerate if the catalog changes).
-- The review queue itself is seeded in Level 1 from fixtures/ads (see PLAN.md).

insert into app_users (id, name, email, role) values
  ('00000000-0000-4000-8000-000000000001', 'Maya Chen', 'maya.chen@clearpath.example', 'marketer'),
  ('00000000-0000-4000-8000-000000000002', 'Leo Park', 'leo.park@clearpath.example', 'marketer'),
  ('00000000-0000-4000-8000-000000000003', 'Jordan Ellis', 'jordan.ellis@clearpath.example', 'reviewer'),
  ('00000000-0000-4000-8000-000000000004', 'Priya Raman', 'priya.raman@clearpath.example', 'senior_reviewer'),
  ('00000000-0000-4000-8000-000000000005', 'Sam Ortiz', 'sam.ortiz@clearpath.example', 'admin');

insert into partners (id, name, kind) values
  ('00000000-0000-4000-9000-000000000001', 'ClearPath Growth Marketing', 'in_house_team'),
  ('00000000-0000-4000-9000-000000000002', 'Larkspur Lending Guide', 'affiliate'),
  ('00000000-0000-4000-9000-000000000003', 'Copperleaf Credit Reviews', 'affiliate'),
  ('00000000-0000-4000-9000-000000000004', 'Pennywhistle Finance', 'affiliate'),
  ('00000000-0000-4000-9000-000000000005', 'LoanLens Reviews', 'affiliate'),
  ('00000000-0000-4000-9000-000000000006', 'Tina Budgets (creator)', 'affiliate');

insert into rules (id, title, severity, products, channels, sources, citation) values
  ('REGZ-CE-TRIGGER', 'Closed-end trigger term without required disclosures', 'high', array['personal_loan', 'mortgage_prequal']::product[], null, null, '12 CFR 1026.24(d)'),
  ('REGZ-RATE-AS-APR', 'Rate not stated as an APR', 'high', array['personal_loan', 'mortgage_prequal']::product[], null, null, '12 CFR 1026.24(c)'),
  ('REGZ-OE-TRIGGER', 'Credit card cost term without required disclosures', 'high', array['credit_card']::product[], null, null, '12 CFR 1026.16(b)'),
  ('REGZ-PROMO-RATE', 'Introductory rate missing required context', 'high', array['credit_card']::product[], null, null, '12 CFR 1026.16(g)'),
  ('REGZ-DEFERRED-INTEREST', 'Deferred-interest wording', 'high', array['credit_card']::product[], null, null, '12 CFR 1026.16(h)'),
  ('REGZ-FIXED-MISUSE', '"Fixed" used for terms that can change', 'medium', array['credit_card', 'mortgage_prequal']::product[], null, null, '12 CFR 1026.16(f); 1026.24(i)'),
  ('REGZ-AVAILABLE-TERMS', 'Advertised terms not actually available', 'high', null, null, null, '12 CFR 1026.16(a); 1026.24(a)'),
  ('REGZ-DWELLING-MISLEADING', 'Misleading mortgage advertising terms', 'high', array['mortgage_prequal']::product[], null, null, '12 CFR 1026.24(i)'),
  ('UDAAP-GUARANTEE', 'Guaranteed or universal approval claim', 'high', null, null, null, '12 U.S.C. 5531, 5536'),
  ('UDAAP-NO-CREDIT-CHECK', '"No credit check" claim', 'high', null, null, null, '12 U.S.C. 5531, 5536'),
  ('UDAAP-CREDIT-IMPACT', 'Unqualified credit-score impact claim', 'medium', null, null, null, '12 U.S.C. 5531, 5536'),
  ('UDAAP-FREE', '"Free" or "no fees" while fees exist', 'high', null, null, null, '12 U.S.C. 5531, 5536; FTC Act §5'),
  ('UDAAP-INSTANT', 'Instant approval or funding claim', 'medium', null, null, null, '12 U.S.C. 5531, 5536'),
  ('UDAAP-SUPERLATIVE', 'Unsubstantiated superlative', 'medium', null, null, null, 'FTC Act §5'),
  ('UDAAP-URGENCY', 'False or vague urgency', 'low', null, null, null, 'FTC Act §5'),
  ('UDAAP-GOV-AFFILIATION', 'Implied government affiliation', 'high', null, null, null, '12 U.S.C. 5531, 5536'),
  ('UDAAP-TESTIMONIAL', 'Testimonial with atypical results or rate claims', 'medium', null, null, null, '16 CFR Part 465; FTC Act §5'),
  ('FCRA-PRESCREEN', 'Prescreened offer without opt-out notice', 'high', array['personal_loan', 'credit_card']::product[], null, null, '15 U.S.C. 1681m(d); 12 CFR 1022.54'),
  ('REGB-DISCOURAGE', 'Language that discourages on a prohibited basis', 'high', null, null, null, '12 CFR 1002.4(b)'),
  ('MTG-NMLS', 'Company NMLS ID missing', 'high', array['mortgage_prequal']::product[], null, null, 'SAFE Act; state licensing law'),
  ('MTG-EHO', 'Equal Housing Opportunity statement missing', 'medium', array['mortgage_prequal']::product[], null, null, 'Fair housing advertising guidance'),
  ('MTG-PREQUAL-WORDING', 'Prequalification described as pre-approval', 'high', array['mortgage_prequal']::product[], null, null, 'UDAAP; 12 CFR 1026.24(i)'),
  ('AFF-DISCLOSURE', 'Paid relationship not disclosed', 'high', null, null, array['affiliate']::source[], '16 CFR Part 255'),
  ('AFF-STALE-TERMS', 'Terms undated or not matching the product sheet', 'high', null, null, array['affiliate']::source[], '12 CFR 1026.24(a); UDAAP'),
  ('AFF-BRAND', 'Affiliate implies it is ClearPath', 'medium', null, null, array['affiliate']::source[], 'Affiliate agreement; UDAAP'),
  ('AFF-UNAPPROVED-CLAIM', 'Claim not in ClearPath-approved copy', 'medium', null, null, array['affiliate']::source[], 'UDAAP'),
  ('EMAIL-CANSPAM', 'Email missing CAN-SPAM elements', 'high', null, array['email']::channel[], null, '15 U.S.C. 7704; 16 CFR Part 316'),
  ('SMS-TCPA', 'Text message missing brand ID or opt-out', 'high', null, array['sms']::channel[], null, '47 CFR 64.1200'),
  ('SOCIAL-SPACE', 'Required disclosures hidden on social', 'medium', null, array['social']::channel[], null, 'FTC .com Disclosures');

insert into library_items (kind, product, channel, title, body, approved_by, approved_at) values
  ('disclosure', 'personal_loan', null, 'Personal loan representative example',
   'Example: a $10,000 loan over 36 months at 12.99% APR has 36 monthly payments of $337. APRs range from 7.99% to 35.99%. Origination fee of 0%–8%, deducted from proceeds.',
   '00000000-0000-4000-8000-000000000004', now()),
  ('disclosure', 'credit_card', null, 'Rewards card intro APR and costs',
   '0% intro APR on purchases for 15 months, then 19.99%–29.99% variable APR. Balance transfers: 0% intro APR for 15 months, then 19.99%–29.99% variable APR; 5% fee (min $5). Cash advances: 29.99% variable APR; 5% fee (min $10). Annual fee: $0.',
   '00000000-0000-4000-8000-000000000004', now()),
  ('disclosure', 'mortgage_prequal', null, 'Mortgage footer',
   'ClearPath Home Lending · NMLS #1234567 · Equal Housing Opportunity. Prequalification is not a commitment to lend.',
   '00000000-0000-4000-8000-000000000004', now()),
  ('disclosure', null, 'email', 'CAN-SPAM footer',
   'This is an advertisement from ClearPath Financial. ClearPath Financial, 100 Example Plaza, Suite 400, Columbus, OH 43215. Unsubscribe or manage preferences: clearpath.example/unsubscribe',
   '00000000-0000-4000-8000-000000000004', now()),
  ('disclosure', null, 'sms', 'SMS opt-out', 'ClearPath: … Reply STOP to opt out.', '00000000-0000-4000-8000-000000000004', now()),
  ('disclosure', null, null, 'Affiliate disclosure',
   'Advertiser disclosure: we''re paid by ClearPath when you apply through our links.', '00000000-0000-4000-8000-000000000004', now()),
  ('claim', 'personal_loan', null, 'Soft-pull rate check',
   'Checking your rate uses a soft inquiry and won''t affect your credit score; a hard inquiry happens only if you accept an offer.',
   '00000000-0000-4000-8000-000000000004', now()),
  ('claim', 'credit_card', null, 'Rewards rate', 'Earn 1.5% cash back on purchases.', '00000000-0000-4000-8000-000000000004', now());

insert into routing_policies (mode, sample_rate) values ('human_approval', 0);
