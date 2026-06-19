alter table internal_tasks add column if not exists description text not null default '';

alter table offline_sync add column if not exists schema_version integer not null default 1;
alter table offline_sync add column if not exists device_id text not null default '';

create index if not exists idx_internal_tasks_status on internal_tasks(status);
create index if not exists idx_incidents_status on incidents(status);
create index if not exists idx_pending_approvals_status on pending_approvals(status);
create index if not exists idx_pharmacovigilance_reports_status on pharmacovigilance_reports(follow_up_status);
