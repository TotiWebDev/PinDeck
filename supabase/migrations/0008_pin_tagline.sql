-- A third generated line for the pin image (e.g. "In Hiriketiya", "Italy"), drawn in "tagline" boxes.
alter table pins add column if not exists tagline text not null default '';
