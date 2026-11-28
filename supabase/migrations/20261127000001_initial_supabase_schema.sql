-- Initial Supabase schema for Goalie Gen user accounts, drill catalog metadata,
-- favorites, and ratings.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text CHECK (display_name IS NULL OR char_length(display_name) <= 120),
  roles text[] NOT NULL DEFAULT '{}' CHECK (
    roles <@ ARRAY['coach', 'goalie_coach', 'club_director', 'goalie', 'parent']::text[]
  ),
  club_name text CHECK (club_name IS NULL OR char_length(club_name) <= 160),
  team_name text CHECK (team_name IS NULL OR char_length(team_name) <= 160),
  accepted_terms_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.drills (
  slug text PRIMARY KEY,
  name text NOT NULL,
  description text,
  drill_creation_date date NOT NULL,
  drill_updated_date date,
  is_active boolean NOT NULL DEFAULT true,
  team_drill boolean NOT NULL DEFAULT false,
  skill_levels text[] NOT NULL DEFAULT '{}',
  age_levels text[] NOT NULL DEFAULT '{}',
  fundamental_skills text[] NOT NULL DEFAULT '{}',
  skating_skills text[] NOT NULL DEFAULT '{}',
  equipment text[] NOT NULL DEFAULT '{}',
  space_required text[] NOT NULL DEFAULT '{}',
  game_situations text[] NOT NULL DEFAULT '{}',
  has_image boolean NOT NULL DEFAULT false,
  has_video boolean NOT NULL DEFAULT false,
  video_url text,
  progression_count smallint NOT NULL DEFAULT 0 CHECK (progression_count >= 0),
  favorite_count integer NOT NULL DEFAULT 0 CHECK (favorite_count >= 0),
  rating_count integer NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  rating_sum integer NOT NULL DEFAULT 0 CHECK (rating_sum >= 0),
  average_rating numeric(3, 2) CHECK (
    average_rating IS NULL OR (average_rating >= 1 AND average_rating <= 5)
  ),
  synced_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.drill_favorites (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  drill_slug text NOT NULL REFERENCES public.drills(slug) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, drill_slug)
);

CREATE INDEX drill_favorites_drill_slug_idx ON public.drill_favorites (drill_slug);

CREATE TABLE public.drill_ratings (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  drill_slug text NOT NULL REFERENCES public.drills(slug) ON UPDATE CASCADE ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, drill_slug)
);

CREATE INDEX drill_ratings_drill_slug_idx ON public.drill_ratings (drill_slug);

-- ---------------------------------------------------------------------------
-- Least-privilege grants
-- ---------------------------------------------------------------------------

REVOKE ALL ON TABLE public.profiles, public.drills, public.drill_favorites, public.drill_ratings
  FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON TABLE public.drills TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.drill_favorites TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.drill_ratings TO authenticated;

-- ---------------------------------------------------------------------------
-- Row-Level Security
-- ---------------------------------------------------------------------------

ALTER TABLE public.drills ENABLE ROW LEVEL SECURITY;

CREATE POLICY "drills_select_public"
  ON public.drills
  FOR SELECT
  TO anon, authenticated
  USING (true);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select_own"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

ALTER TABLE public.drill_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "drill_favorites_select_own"
  ON public.drill_favorites
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "drill_favorites_insert_own"
  ON public.drill_favorites
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "drill_favorites_delete_own"
  ON public.drill_favorites
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

ALTER TABLE public.drill_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "drill_ratings_select_own"
  ON public.drill_ratings
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "drill_ratings_insert_own"
  ON public.drill_ratings
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "drill_ratings_update_own"
  ON public.drill_ratings
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "drill_ratings_delete_own"
  ON public.drill_ratings
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Private trigger functions & triggers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_drills_updated_at
  BEFORE UPDATE ON public.drills
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_drill_ratings_updated_at
  BEFORE UPDATE ON public.drill_ratings
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_display_name text;
  v_accepted_terms_raw text;
  v_accepted_terms_at timestamptz := NULL;
BEGIN
  v_display_name := NULLIF(
    btrim(
      left(
        coalesce(
          CASE
            WHEN jsonb_typeof(NEW.raw_user_meta_data -> 'display_name') = 'string'
              THEN NULLIF(btrim(NEW.raw_user_meta_data ->> 'display_name'), '')
            ELSE NULL
          END,
          CASE
            WHEN jsonb_typeof(NEW.raw_user_meta_data -> 'full_name') = 'string'
              THEN NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), '')
            ELSE NULL
          END,
          CASE
            WHEN jsonb_typeof(NEW.raw_user_meta_data -> 'name') = 'string'
              THEN NULLIF(btrim(NEW.raw_user_meta_data ->> 'name'), '')
            ELSE NULL
          END,
          ''
        ),
        120
      )
    ),
    ''
  );

  IF jsonb_typeof(NEW.raw_user_meta_data -> 'accepted_terms_at') = 'string' THEN
    v_accepted_terms_raw := NULLIF(btrim(NEW.raw_user_meta_data ->> 'accepted_terms_at'), '');
    IF v_accepted_terms_raw IS NOT NULL THEN
      BEGIN
        v_accepted_terms_at := v_accepted_terms_raw::timestamptz;
      EXCEPTION WHEN others THEN
        v_accepted_terms_at := NULL;
      END;
    END IF;
  END IF;

  INSERT INTO public.profiles (id, display_name, accepted_terms_at)
  VALUES (NEW.id, v_display_name, v_accepted_terms_at)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();

CREATE OR REPLACE FUNCTION private.sync_drill_favorite_stats()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_slug text;
BEGIN
  v_slug := CASE WHEN TG_OP = 'DELETE' THEN OLD.drill_slug ELSE NEW.drill_slug END;

  PERFORM 1
  FROM public.drills
  WHERE slug = v_slug
  FOR NO KEY UPDATE;

  IF FOUND THEN
    UPDATE public.drills
    SET favorite_count = (
      SELECT COUNT(*)::integer
      FROM public.drill_favorites
      WHERE drill_slug = v_slug
    )
    WHERE slug = v_slug;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_drill_favorite_stats() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER sync_drill_favorite_stats_trigger
  AFTER INSERT OR DELETE ON public.drill_favorites
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_drill_favorite_stats();

CREATE OR REPLACE FUNCTION private.sync_drill_rating_stats()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_slug text;
  v_slugs text[];
  v_count integer;
  v_sum integer;
  v_average numeric(3, 2);
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_slugs := ARRAY[NEW.drill_slug];
  ELSIF TG_OP = 'DELETE' THEN
    v_slugs := ARRAY[OLD.drill_slug];
  ELSIF NEW.drill_slug IS DISTINCT FROM OLD.drill_slug THEN
    IF OLD.drill_slug < NEW.drill_slug THEN
      v_slugs := ARRAY[OLD.drill_slug, NEW.drill_slug];
    ELSE
      v_slugs := ARRAY[NEW.drill_slug, OLD.drill_slug];
    END IF;
  ELSE
    v_slugs := ARRAY[NEW.drill_slug];
  END IF;

  FOREACH v_slug IN ARRAY v_slugs LOOP
    PERFORM 1
    FROM public.drills
    WHERE slug = v_slug
    FOR NO KEY UPDATE;

    IF FOUND THEN
      SELECT
        COUNT(*)::integer,
        COALESCE(SUM(rating), 0)::integer,
        CASE
          WHEN COUNT(*) > 0 THEN ROUND(AVG(rating)::numeric, 2)::numeric(3, 2)
          ELSE NULL
        END
      INTO v_count, v_sum, v_average
      FROM public.drill_ratings
      WHERE drill_slug = v_slug;

      UPDATE public.drills
      SET
        rating_count = v_count,
        rating_sum = v_sum,
        average_rating = v_average
      WHERE slug = v_slug;
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_drill_rating_stats() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER sync_drill_rating_stats_trigger
  AFTER INSERT OR UPDATE OF rating, drill_slug OR DELETE ON public.drill_ratings
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_drill_rating_stats();
