begin;

-- Source: mockup/src/data/questionnaire.ts. Stable UUIDs keep the initial template reproducible.
insert into public.questionnaire_versions (id, version, title, published_at, change_note, scale)
values ('36000000-0000-4000-8000-000000000100', 1, '360 Degree Feedback Survey',
  '2026-01-05T02:00:00Z', 'Initial template', '[{"score":1,"label":"Sangat di bawah ekspektasi"},{"score":2,"label":"Di bawah ekspektasi"},{"score":3,"label":"Memenuhi ekspektasi"},{"score":4,"label":"Melebihi ekspektasi"},{"score":5,"label":"Sangat melebihi ekspektasi"}]'::jsonb);

insert into public.questions (id, version_id, position, type, title, short_title, description, behavioral_examples)
values
  ('36000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000100', 1, 'text', 'Area Kekuatan', null,
    'Sebutkan kompetensi, keterampilan, atau perilaku yang secara konsisten ditunjukkan oleh atasan Anda dan kontribusinya terhadap bisnis. Berikan 1–2 contoh spesifik dari enam bulan terakhir.',
    '{}'),
  ('36000000-0000-4000-8000-000000000002', '36000000-0000-4000-8000-000000000100', 2, 'text', 'Area Perbaikan', null,
    'Identifikasi 1–2 kompetensi, keterampilan, atau perilaku yang perlu dikembangkan oleh atasan Anda. Jelaskan bagaimana perbaikan tersebut dalam enam bulan ke depan dapat meningkatkan dampaknya terhadap tim atau pencapaian target.',
    '{}'),
  ('36000000-0000-4000-8000-000000000003', '36000000-0000-4000-8000-000000000100', 3, 'rating', 'Agility', null,
    'Kemampuan beradaptasi dengan cepat terhadap perubahan dan memanfaatkan peluang melalui inovasi serta perbaikan berkelanjutan.',
    array['Mampu beradaptasi', 'Berpikiran terbuka', 'Tangguh dalam menghadapi tantangan', 'Memiliki rasa ingin tahu yang tinggi', 'Berani mencoba hal baru', 'Berkomitmen pada perbaikan berkelanjutan']),
  ('36000000-0000-4000-8000-000000000004', '36000000-0000-4000-8000-000000000100', 4, 'rating', 'Customer Focus', null,
    'Kemampuan memahami kebutuhan pelanggan, memberikan solusi, dan secara aktif melibatkan pelanggan internal maupun eksternal.',
    array['Berorientasi pada pelanggan', 'Memiliki empati', 'Membangun hubungan jangka panjang', 'Mampu memberikan solusi', 'Dapat diandalkan']),
  ('36000000-0000-4000-8000-000000000005', '36000000-0000-4000-8000-000000000100', 5, 'rating', 'Excellence', null,
    'Kemampuan mempertahankan kualitas kerja melalui perencanaan, pengorganisasian, serta pencapaian standar kerja yang tinggi.',
    array['Memberikan hasil terbaik', 'Memberikan respons dengan cepat', 'Memiliki integritas tinggi', 'Memahami tujuan di balik setiap tindakan']),
  ('36000000-0000-4000-8000-000000000006', '36000000-0000-4000-8000-000000000100', 6, 'rating', 'Stewardship', null,
    'Kemampuan mengelola dan menyinergikan sumber daya untuk memberikan dampak positif yang berkelanjutan bagi para pemangku kepentingan.',
    array['Mengelola sumber daya secara berkelanjutan', 'Menghormati orang lain', 'Membangun kolaborasi yang kuat', 'Memiliki semangat kerja sama tim']),
  ('36000000-0000-4000-8000-000000000007', '36000000-0000-4000-8000-000000000100', 7, 'rating', 'Emotional Intelligence and Communication', 'EI & Communication',
    'Kemampuan menunjukkan kematangan emosi, mengelola hubungan interpersonal secara efektif, dan menciptakan lingkungan kerja yang inklusif sehingga setiap orang merasa dihargai dan dipahami.',
    '{}'),
  ('36000000-0000-4000-8000-000000000008', '36000000-0000-4000-8000-000000000100', 8, 'rating', 'Leadership', null,
    'Kemampuan menginspirasi, melibatkan, membimbing, mengembangkan, dan mengarahkan anggota tim untuk mencapai tujuan organisasi.',
    '{}'),
  ('36000000-0000-4000-8000-000000000009', '36000000-0000-4000-8000-000000000100', 9, 'rating', 'Business Acumen', null,
    'Kemampuan memahami situasi bisnis, mengambil keputusan yang tepat, dan melakukan tindakan efektif untuk menghasilkan dampak positif bagi bisnis.',
    '{}'),
  ('36000000-0000-4000-8000-000000000010', '36000000-0000-4000-8000-000000000100', 10, 'text', 'Umpan Balik Tambahan', null,
    'Apabila terdapat umpan balik yang belum tercakup dalam pertanyaan sebelumnya, silakan tuliskan pada kolom ini.',
    '{}');

insert into public.app_settings (id, min_response_threshold) values (true, 3);
notify pgrst, 'reload schema';

commit;
