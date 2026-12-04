-- Posts can now come from any article URL (Create pins from URLs), not only WordPress,
-- and keep every photo found on the page for the pin editor's photo picker.
alter table posts alter column wp_id drop not null;
alter table posts add column if not exists images text[] not null default '{}';
create unique index if not exists posts_url_key on posts (url);
-- Earlier posts: their featured image is the first photo to choose from
update posts set images = array[image_url] where image_url is not null and images = '{}';
