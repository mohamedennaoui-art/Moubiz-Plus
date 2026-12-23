REVOKE ALL ON public.allowed_emails FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT public.is_allowed_user() AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
DO $$
DECLARE owner_id uuid; second_id uuid; denied_id uuid; n integer;
BEGIN
 SELECT id INTO owner_id FROM auth.users WHERE email = 'moubizplus@gmail.com';
 SELECT id INTO second_id FROM auth.users WHERE email = 'mohamed.ennaoui@gmail.com';
 SELECT id INTO denied_id FROM auth.users WHERE email NOT IN ('moubizplus@gmail.com','mohamed.ennaoui@gmail.com') AND email_confirmed_at IS NOT NULL LIMIT 1;
 IF owner_id IS NULL OR second_id IS NULL OR denied_id IS NULL THEN RAISE EXCEPTION 'Missing verification account'; END IF;
 PERFORM set_config('role', 'authenticated', true);
 PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
 IF NOT public.is_allowed_user() THEN RAISE EXCEPTION 'Owner denied'; END IF;
 SELECT count(*) INTO n FROM public.user_data;
 IF n <> 1 THEN RAISE EXCEPTION 'Owner data isolation failed: %', n; END IF;
 IF NOT public.has_role(owner_id,'admin'::public.app_role) THEN RAISE EXCEPTION 'Owner administrator access denied'; END IF;
 PERFORM set_config('request.jwt.claim.sub', second_id::text, true);
 IF NOT public.is_allowed_user() THEN RAISE EXCEPTION 'Second account denied'; END IF;
 SELECT count(*) INTO n FROM public.user_data;
 IF n <> 1 THEN RAISE EXCEPTION 'Second account data isolation failed'; END IF;
 IF public.has_role(second_id,'admin'::public.app_role) THEN RAISE EXCEPTION 'Second account unexpectedly admin'; END IF;
 PERFORM set_config('request.jwt.claim.sub', denied_id::text, true);
 IF public.is_allowed_user() THEN RAISE EXCEPTION 'Other account allowed'; END IF;
 SELECT count(*) INTO n FROM public.user_data;
 IF n <> 0 THEN RAISE EXCEPTION 'Other account can read business data'; END IF;
 SELECT count(*) INTO n FROM public.user_roles;
 IF n <> 0 THEN RAISE EXCEPTION 'Other account can read roles'; END IF;
 IF public.has_role(owner_id,'admin'::public.app_role) THEN RAISE EXCEPTION 'Other account can query roles via RPC'; END IF;
 BEGIN
 INSERT INTO public.user_data(user_id,data) VALUES (denied_id,'{}'::jsonb);
 RAISE EXCEPTION 'Other account insert unexpectedly permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 UPDATE public.user_data SET data = data WHERE user_id = denied_id;
 GET DIAGNOSTICS n = ROW_COUNT;
 IF n <> 0 THEN RAISE EXCEPTION 'Other account update unexpectedly permitted'; END IF;
 IF has_table_privilege('authenticated','public.allowed_emails','select') THEN RAISE EXCEPTION 'Allowlist exposed'; END IF;
 IF has_function_privilege('anon','public.has_role(uuid,public.app_role)','execute') THEN RAISE EXCEPTION 'Role RPC exposed to visitors'; END IF;
 PERFORM set_config('role', 'none', true);
END $$;