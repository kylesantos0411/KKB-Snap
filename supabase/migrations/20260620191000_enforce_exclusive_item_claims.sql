delete from public.item_claims claims
using public.item_claims newer
where claims.item_id = newer.item_id
  and (
    claims.created_at > newer.created_at
    or (claims.created_at = newer.created_at and claims.id > newer.id)
  );

create unique index if not exists item_claims_one_participant_per_item
  on public.item_claims (item_id);
