import type { Question, QuestionnaireVersion, RatingScaleItem } from '@/types'

/**
 * Initial assessment template — "360 Degree Feedback Survey".
 * Wording, order, required flags and behavioural examples are the source
 * questionnaire and must be preserved as written (Bahasa Indonesia).
 */

export const RATING_SCALE: RatingScaleItem[] = [
  { score: 1, label: 'Sangat di bawah ekspektasi' },
  { score: 2, label: 'Di bawah ekspektasi' },
  { score: 3, label: 'Memenuhi ekspektasi' },
  { score: 4, label: 'Melebihi ekspektasi' },
  { score: 5, label: 'Sangat melebihi ekspektasi' },
]

/** Expectation benchmark = "Memenuhi ekspektasi". */
export const BENCHMARK = 3

export const QUESTION_IDS = {
  strengths: 'q1',
  improvements: 'q2',
  agility: 'q3',
  customerFocus: 'q4',
  excellence: 'q5',
  stewardship: 'q6',
  eiCommunication: 'q7',
  leadership: 'q8',
  businessAcumen: 'q9',
  additional: 'q10',
} as const

export const INITIAL_QUESTIONS: Question[] = [
  {
    id: 'q1',
    type: 'text',
    title: 'Area Kekuatan',
    required: true,
    description:
      'Sebutkan kompetensi, keterampilan, atau perilaku yang secara konsisten ditunjukkan oleh atasan Anda dan kontribusinya terhadap bisnis. Berikan 1–2 contoh spesifik dari enam bulan terakhir.',
    behavioralExamples: [],
  },
  {
    id: 'q2',
    type: 'text',
    title: 'Area Perbaikan',
    required: true,
    description:
      'Identifikasi 1–2 kompetensi, keterampilan, atau perilaku yang perlu dikembangkan oleh atasan Anda. Jelaskan bagaimana perbaikan tersebut dalam enam bulan ke depan dapat meningkatkan dampaknya terhadap tim atau pencapaian target.',
    behavioralExamples: [],
  },
  {
    id: 'q3',
    type: 'rating',
    title: 'Agility',
    required: true,
    description:
      'Kemampuan beradaptasi dengan cepat terhadap perubahan dan memanfaatkan peluang melalui inovasi serta perbaikan berkelanjutan.',
    behavioralExamples: [
      'Mampu beradaptasi',
      'Berpikiran terbuka',
      'Tangguh dalam menghadapi tantangan',
      'Memiliki rasa ingin tahu yang tinggi',
      'Berani mencoba hal baru',
      'Berkomitmen pada perbaikan berkelanjutan',
    ],
  },
  {
    id: 'q4',
    type: 'rating',
    title: 'Customer Focus',
    required: true,
    description:
      'Kemampuan memahami kebutuhan pelanggan, memberikan solusi, dan secara aktif melibatkan pelanggan internal maupun eksternal.',
    behavioralExamples: [
      'Berorientasi pada pelanggan',
      'Memiliki empati',
      'Membangun hubungan jangka panjang',
      'Mampu memberikan solusi',
      'Dapat diandalkan',
    ],
  },
  {
    id: 'q5',
    type: 'rating',
    title: 'Excellence',
    required: true,
    description:
      'Kemampuan mempertahankan kualitas kerja melalui perencanaan, pengorganisasian, serta pencapaian standar kerja yang tinggi.',
    behavioralExamples: [
      'Memberikan hasil terbaik',
      'Memberikan respons dengan cepat',
      'Memiliki integritas tinggi',
      'Memahami tujuan di balik setiap tindakan',
    ],
  },
  {
    id: 'q6',
    type: 'rating',
    title: 'Stewardship',
    required: true,
    description:
      'Kemampuan mengelola dan menyinergikan sumber daya untuk memberikan dampak positif yang berkelanjutan bagi para pemangku kepentingan.',
    behavioralExamples: [
      'Mengelola sumber daya secara berkelanjutan',
      'Menghormati orang lain',
      'Membangun kolaborasi yang kuat',
      'Memiliki semangat kerja sama tim',
    ],
  },
  {
    id: 'q7',
    type: 'rating',
    title: 'Emotional Intelligence and Communication',
    shortTitle: 'EI & Communication',
    required: true,
    description:
      'Kemampuan menunjukkan kematangan emosi, mengelola hubungan interpersonal secara efektif, dan menciptakan lingkungan kerja yang inklusif sehingga setiap orang merasa dihargai dan dipahami.',
    behavioralExamples: [],
  },
  {
    id: 'q8',
    type: 'rating',
    title: 'Leadership',
    required: true,
    description:
      'Kemampuan menginspirasi, melibatkan, membimbing, mengembangkan, dan mengarahkan anggota tim untuk mencapai tujuan organisasi.',
    behavioralExamples: [],
  },
  {
    id: 'q9',
    type: 'rating',
    title: 'Business Acumen',
    required: true,
    description:
      'Kemampuan memahami situasi bisnis, mengambil keputusan yang tepat, dan melakukan tindakan efektif untuk menghasilkan dampak positif bagi bisnis.',
    behavioralExamples: [],
  },
  {
    id: 'q10',
    type: 'text',
    title: 'Umpan Balik Tambahan',
    required: true,
    description:
      'Apabila terdapat umpan balik yang belum tercakup dalam pertanyaan sebelumnya, silakan tuliskan pada kolom ini.',
    behavioralExamples: [],
  },
]

export const INITIAL_QUESTIONNAIRE: QuestionnaireVersion = {
  id: 'qv-1',
  version: 1,
  title: '360 Degree Feedback Survey',
  status: 'published',
  publishedAt: '2026-01-05T02:00:00.000Z',
  changeNote: 'Initial template',
  scale: RATING_SCALE,
  questions: INITIAL_QUESTIONS,
}
