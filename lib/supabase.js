import { createClient } from "@supabase/supabase-js";

// The publishable key is public by design (it ships in the browser bundle); RLS guards the data.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hmkyunasckqrgapfxyit.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_eTYe_p4hLUNJMo45WQ-HiQ_7u0GmbX0"
);
