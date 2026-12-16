-- One type pair for every saved template: titles in Bubbly (Chewy), all other text in Poppins. Boxes already in Bubbly or the uploaded brand font keep it.
update templates set boxes = (
  select coalesce(jsonb_agg(case
    when b->>'font' in ('brand', 'bubble') then b
    when b->>'kind' = 'headline' then b || '{"font": "bubble"}'
    when b->>'kind' in ('subline', 'tagline', 'text', 'url') then b || '{"font": "poppins"}'
    else b end order by i), '[]')
  from jsonb_array_elements(boxes) with ordinality as t(b, i)
);
