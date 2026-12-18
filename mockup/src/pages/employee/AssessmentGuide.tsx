import { ChevronDown } from 'lucide-react'
import { Card } from '@/components/ui/card'

export function AssessmentGuide() {
  return (
    <section aria-labelledby="assessment-guide-title" lang="id">
      <Card>
        <div className="space-y-3 px-5 py-5 sm:px-6">
          <h2 id="assessment-guide-title" className="text-lg font-semibold text-primary">Hi LippoLanders!</h2>
          <div className="max-w-4xl space-y-3 text-sm leading-relaxed text-slate-700">
            <p>Kami mengundang Bapak/Ibu untuk berpartisipasi dalam <strong>360 Feedback</strong>.</p>
            <p>
              Melalui survei ini, Bapak/Ibu dapat memberikan apresiasi dan umpan balik yang konstruktif kepada Superior,
              Peers, dan Direct Reports, khususnya terkait kompetensi, perilaku, dan keahlian yang ditunjukkan sepanjang tahun 2026.
            </p>
            <p>
              Umpan balik Bapak/Ibu bersifat rahasia, sehingga kami berharap survei ini diisi dengan sejujur-jujurnya agar
              dapat mendorong pertumbuhan, meningkatkan kualitas kerja, dan memaksimalkan potensi para LippoLanders.
            </p>
          </div>
        </div>
        <details className="group border-t">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-b-xl px-5 py-3 text-sm font-semibold text-primary hover:bg-accent group-open:rounded-b-none sm:px-6 [&::-webkit-details-marker]:hidden">
            Panduan pengisian
            <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="space-y-4 px-5 pb-5 text-sm leading-relaxed text-slate-700 sm:px-6">
            <p>Agar proses penilaian berjalan lancar, mohon ikuti langkah berikut.</p>
            <ol className="grid list-decimal gap-5 pl-5 marker:font-semibold marker:text-primary md:grid-cols-3 md:gap-8">
              <li className="min-w-0">
                <h3 className="font-semibold text-slate-900">Superior (Atasan)</h3>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  <li>Pilih nama atasan pada kategori Superior.</li>
                  <li>Klik Start Assessment, lalu jawab seluruh pertanyaan hingga selesai.</li>
                  <li>Penilaian terhadap atasan <strong>wajib</strong> diisi.</li>
                </ul>
              </li>
              <li className="min-w-0">
                <h3 className="font-semibold text-slate-900">Peers (Rekan Kerja)</h3>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  <li>Pilih minimal 1 (satu) nama pada kategori Peers.</li>
                  <li>Klik Start Assessment pada nama rekan yang ingin dinilai.</li>
                  <li>Berikan penilaian berdasarkan pengalaman dan interaksi kerja Bapak/Ibu dengan rekan tersebut.</li>
                </ul>
              </li>
              <li className="min-w-0">
                <h3 className="font-semibold text-slate-900">Direct Reports (Bawahan Langsung)</h3>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  <li>Klik Start Assessment pada setiap nama di kategori Direct Reports.</li>
                  <li>Lengkapi penilaian untuk seluruh bawahan langsung yang terdaftar.</li>
                </ul>
              </li>
            </ol>
            <p className="rounded-lg bg-accent px-3 py-2 text-accent-foreground">
              <strong>Catatan:</strong> mohon pastikan semua penilaian di atas sudah selesai sebelum Bapak/Ibu menutup halaman assessment.
            </p>
            <p>Terima kasih atas partisipasi dan komitmen Bapak/Ibu dalam membangun budaya kerja yang lebih baik di LippoLand.</p>
            <p className="font-semibold text-primary">#SalamLippoLanders</p>
          </div>
        </details>
      </Card>
    </section>
  )
}
