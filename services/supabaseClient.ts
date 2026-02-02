import { createClient } from '@supabase/supabase-js';
import { logger } from "./logger";

const SUPABASE_URL = 'https://doxuelinhplsaojmkffg.supabase.co';
const SUPABASE_KEY = 'REMOVED';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);