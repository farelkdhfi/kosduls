import { Faq } from '../components/Faq'
import { PageTitle } from '../components/PageTitle'
import { faqItems } from '../lib/faq'

export function FaqPage() {
  return (
    <div className="shell grid gap-10 pt-10 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
      <PageTitle title="Tanya jawab">Hal yang biasanya ingin diketahui sebelum dan selama menyewa.</PageTitle>
      <Faq items={faqItems} />
    </div>
  )
}
