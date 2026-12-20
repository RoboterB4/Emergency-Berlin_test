ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS video_url text;
