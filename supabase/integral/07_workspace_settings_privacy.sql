begin;
create or replace function public.bp_workspace_settings()
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
 select jsonb_build_object('company',s.company,'trade',s.trade,'phone',s.phone,'email',s.email,'adresse',s.adresse,'siret',s.siret,'tva_num',s.tva_num,'logo',s.logo,'website',s.website,'tva',s.tva,'devis_couleur',s.devis_couleur,'devis_acompte',s.devis_acompte,'devis_conditions',s.devis_conditions,'devis_mentions',s.devis_mentions,'teams',s.teams,'categories',s.categories,'accent_color',s.accent_color,'metrics',s.metrics,'plan',s.plan,'trial_start',s.trial_start,'trial_ends_at',s.trial_ends_at,'subscription_status',s.subscription_status,'assurance_decennale',s.assurance_decennale,'rcp',s.rcp,'qualibat',s.qualibat)
 from public.settings s where auth.uid() is not null and s.user_id=public.get_team_owner_id(auth.uid()) and bp_private.shared_access(s.user_id,false,false);
$$;
revoke all on function public.bp_workspace_settings() from public,anon,authenticated;
grant execute on function public.bp_workspace_settings() to authenticated;
alter policy bp_settings_scope on public.settings using (user_id=auth.uid());
commit;