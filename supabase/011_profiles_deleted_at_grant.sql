-- auth.js and the profile loader read deleted_at to distinguish
-- permanent deleted-account tombstones from active accounts.
grant select (deleted_at) on public.profiles to authenticated;
