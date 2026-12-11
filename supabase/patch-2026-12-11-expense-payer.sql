-- CẬP NHẬT RIÊNG (11/12/2026): ghi Bên chi / Người nhận cho khoản chi.
-- Chỉ điền vào ô đang TRỐNG, không ghi đè nội dung đã nhập trên web. Chạy trong Supabase → SQL Editor → Run; chạy lại được.
-- Bên chi để trống = UEH chi.

update public.records set data = data || jsonb_build_object('payee', 'Công ty TNHH Thương mại Dịch vụ In ấn Toàn'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_195' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Công ty TNHH Thương mại Dịch vụ Sản xuất Võ Hoàng Gia'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_196' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Công ty TNHH Phô tô Toàn'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_197' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Air France'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_198' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'UEH Boutique Hotel'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_199' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Công ty TNHH Du lịch Khanh'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_200' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payer', 'Christophe Tavera (tự trả, UEH hoàn lại)'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_201' and coalesce(data->>'payer', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Air France (GV tự mua, thẻ Amex)'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_201' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Christophe Tavera'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_202' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Công ty TNHH Du lịch Khanh'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_203' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Franck Pierre Martin'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_204' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Công ty TNHH Du lịch Khanh'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_205' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Fabien Rondeau'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_206' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Jean-Christophe Poutineau'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_212' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Jean-Christophe Poutineau'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_213' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Christophe Tavera'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_216' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Christophe Tavera'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_217' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Tâm'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_231' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payee', 'Phương Anh'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_233' and coalesce(data->>'payee', '') = '';
update public.records set data = data || jsonb_build_object('payer', 'Đề án và Khoa Tài chính'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_237' and coalesce(data->>'payer', '') = '';
update public.records set data = data || jsonb_build_object('payer', 'Đề án và Khoa Tài chính'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_238' and coalesce(data->>'payer', '') = '';
update public.records set data = data || jsonb_build_object('payer', 'Đề án và Khoa Tài chính'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_239' and coalesce(data->>'payer', '') = '';
update public.records set data = data || jsonb_build_object('payer', 'Ngân Trang tài trợ'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_243' and coalesce(data->>'payer', '') = '';
update public.records set data = data || jsonb_build_object('payer', 'Bảo tài trợ'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_244' and coalesce(data->>'payer', '') = '';
update public.records set data = data || jsonb_build_object('payer', 'Rennes (Bảo tạm ứng Khoa 75 triệu)'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_246' and coalesce(data->>'payer', '') = '';
update public.records set data = data || jsonb_build_object('payer', 'Bảo tài trợ'), updated_at = now()
  where kind = 'items' and id = 'p_rennes_i_expenses_248' and coalesce(data->>'payer', '') = '';
