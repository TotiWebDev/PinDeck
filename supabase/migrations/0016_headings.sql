-- The article's section headings (h2 and h3), read with its text; Gemini gets them as an outline of the whole article.
-- null = not read yet (articles read before this get read again the next time pins are written).
alter table posts add column if not exists headings text[];
