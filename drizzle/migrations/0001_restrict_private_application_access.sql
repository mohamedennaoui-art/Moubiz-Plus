CREATE TABLE public.allowed_emails (email text PRIMARY KEY CHECK (email = lower(btrim(email))));
GRANT ALL ON public.allowed_emails TO service_role;
ALTER TABLE public.allowed_emails ENABLE ROW LEVEL SECURITY;
INSERT INTO public.allowed_emails (email) VALUES ('moubizplus@gmail.com'), ('mohamed.ennaoui@gmail.com');
CREATE FUNCTION public.is_allowed_user() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (SELECT 1 FROM auth.users AS u JOIN public.allowed_emails AS a ON a.email = lower(btrim(u.email)) WHERE u.id = (SELECT auth.uid()) AND u.email_confirmed_at IS NOT NULL)
$$;
REVOKE EXECUTE ON FUNCTION public.is_allowed_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_allowed_user() TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated, anon;
DROP POLICY "Users read own data" ON public.user_data;
CREATE POLICY "Users read own data" ON public.user_data FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id AND (SELECT public.is_allowed_user()));
DROP POLICY "Users insert own data" ON public.user_data;
CREATE POLICY "Users insert own data" ON public.user_data FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id AND (SELECT public.is_allowed_user()));
DROP POLICY "Users update own data" ON public.user_data;
CREATE POLICY "Users update own data" ON public.user_data FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id AND (SELECT public.is_allowed_user())) WITH CHECK ((SELECT auth.uid()) = user_id AND (SELECT public.is_allowed_user()));
DROP POLICY "Users read own roles" ON public.user_roles;
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id AND (SELECT public.is_allowed_user()));