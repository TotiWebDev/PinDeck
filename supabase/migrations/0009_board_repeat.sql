-- Days before the same article may go to the same board again (0 = never repeat a board).
alter table settings add column if not exists board_repeat_days int not null default 30;
