-- Pin descriptions now end with hashtags; the old default voice forbade them. Only rows still on that default change.
alter table settings alter column voice set default 'Warm, practical travel-blog voice. No clickbait.';
update settings set voice = 'Warm, practical travel-blog voice. No clickbait.' where voice = 'Warm, practical travel-blog voice. No hashtags. No clickbait.';
