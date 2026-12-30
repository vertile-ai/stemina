DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM email_alias AS a
    INNER JOIN "user" AS u ON lower(trim(a.email)) = lower(trim(u.email))
    WHERE a.user_id <> u.id
  ) THEN
    RAISE EXCEPTION 'email_alias overlaps another user.email; resolve the product database before enabling the guard';
  END IF;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION vertile_assert_user_email_available()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  normalized text := lower(trim(NEW.email));
BEGIN
  IF normalized LIKE '%@no-email.invalid' THEN
    RETURN NEW;
  END IF;

  -- The two tables have separate unique indexes. Lock the normalized address before checking the other table so
  -- a concurrent signup and alias verification cannot both observe the address as free and commit.
  PERFORM pg_advisory_xact_lock(hashtextextended(normalized, 0));
  IF EXISTS (
    SELECT 1
    FROM email_alias AS a
    WHERE lower(trim(a.email)) = normalized AND a.user_id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'email already belongs to another identity' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION vertile_assert_alias_email_available()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  normalized text := lower(trim(NEW.email));
BEGIN
  IF normalized LIKE '%@no-email.invalid' THEN
    RETURN NEW;
  END IF;

  -- Use the same transaction lock as the user trigger; this serializes both directions of the cross-table check.
  PERFORM pg_advisory_xact_lock(hashtextextended(normalized, 0));
  IF EXISTS (
    SELECT 1
    FROM "user" AS u
    WHERE lower(trim(u.email)) = normalized AND u.id <> NEW.user_id
  ) THEN
    RAISE EXCEPTION 'email already belongs to another identity' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS vertile_user_email_cross_unique ON "user";
CREATE CONSTRAINT TRIGGER vertile_user_email_cross_unique
AFTER INSERT OR UPDATE OF email ON "user"
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW EXECUTE FUNCTION vertile_assert_user_email_available();
--> statement-breakpoint
DROP TRIGGER IF EXISTS vertile_alias_email_cross_unique ON email_alias;
CREATE CONSTRAINT TRIGGER vertile_alias_email_cross_unique
AFTER INSERT OR UPDATE OF email, user_id ON email_alias
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW EXECUTE FUNCTION vertile_assert_alias_email_available();
