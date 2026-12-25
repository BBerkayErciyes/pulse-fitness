import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import type { LegalDocumentId } from "./documents";

// WORKING DRAFTS. Bracketed placeholders ([COMPANY NAME] etc.) must be
// filled in and the texts reviewed by a lawyer before relying on them; see
// LEGAL_TEXTS_ARE_DRAFTS in ./documents.ts.
//
// Both languages of a document share one version: change them together.

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const DISTANCE_SALES_TR = (
  <>
    <Section title="1. Taraflar">
      <p>
        <strong>Satıcı:</strong> [ŞİRKET UNVANI], [ADRES], MERSİS No: [MERSİS NO], Vergi Dairesi/No: [VERGİ DAİRESİ / NO],
        E-posta: [E-POSTA], Telefon: [TELEFON].
      </p>
      <p>
        <strong>Alıcı:</strong> Pulse Fitness üyelik sistemine kayıt olan ve üyelik satın alan kişi (&ldquo;Üye&rdquo;).
        Üyenin kayıt sırasında beyan ettiği ad, soyad ve e-posta bilgileri esas alınır.
      </p>
    </Section>
    <Section title="2. Konu">
      <p>
        Bu sözleşme, Üyenin Satıcıya ait internet sitesi üzerinden elektronik ortamda satın aldığı spor salonu üyelik
        hizmetinin satışı ve ifasına ilişkin olarak 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli
        Sözleşmeler Yönetmeliği uyarınca tarafların hak ve yükümlülüklerini düzenler.
      </p>
    </Section>
    <Section title="3. Hizmetin niteliği ve bedeli">
      <p>
        Hizmet, seçilen pakete (aylık veya yıllık) göre salona sınırsız giriş hakkını kapsar. Paket bedeli, vergiler dahil
        olarak ödeme sayfasında gösterilir. Abonelik, Üye iptal edene kadar seçilen dönem sonunda aynı bedelle otomatik
        olarak yenilenir; bedel değişiklikleri yürürlüğe girmeden önce Üyeye bildirilir.
      </p>
    </Section>
    <Section title="4. Ödeme">
      <p>
        Ödemeler, Satıcının anlaşmalı ödeme kuruluşu (Stripe) aracılığıyla kredi/banka kartı ile alınır. Kart bilgileri
        Satıcı tarafından saklanmaz.
      </p>
    </Section>
    <Section title="5. Cayma hakkı">
      <p>
        Üye, sözleşmenin kurulduğu tarihten itibaren 14 gün içinde herhangi bir gerekçe göstermeksizin cayma hakkına
        sahiptir. Cayma süresi içinde hizmetten yararlanılmaya başlanmışsa, Mesafeli Sözleşmeler Yönetmeliği uyarınca
        kullanılan süreye karşılık gelen bedel iade tutarından düşülebilir. [CAYMA VE İADE KOŞULLARINI HUKUK
        DANIŞMANINIZLA NETLEŞTİRİN.] Cayma bildirimi [E-POSTA] adresine yapılabilir.
      </p>
    </Section>
    <Section title="6. İptal ve dondurma">
      <p>
        Üye, aboneliğini üye panelinden dilediği zaman iptal edebilir; iptal, ödenmiş dönemin sonunda geçerli olur. Yıllık
        paket sahipleri, panelde belirtilen sürelerle üyeliklerini dondurabilir; dondurma süresince ücret alınmaz ve
        salona giriş yapılamaz.
      </p>
    </Section>
    <Section title="7. Uyuşmazlık">
      <p>
        Uyuşmazlıklarda, Ticaret Bakanlığınca ilan edilen parasal sınırlar dahilinde Üyenin yerleşim yerindeki Tüketici
        Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.
      </p>
    </Section>
    <Section title="8. Yürürlük">
      <p>Üye, bu sözleşmeyi kayıt sırasında elektronik ortamda onaylamakla tüm koşulları kabul etmiş sayılır.</p>
    </Section>
  </>
);

const KVKK_TR = (
  <>
    <Section title="1. Veri sorumlusu">
      <p>
        6698 sayılı Kişisel Verilerin Korunması Kanunu (&ldquo;KVKK&rdquo;) uyarınca veri sorumlusu [ŞİRKET UNVANI]
        ([ADRES]) olup, kişisel verileriniz aşağıda açıklanan kapsamda işlenmektedir.
      </p>
    </Section>
    <Section title="2. İşlenen kişisel veriler">
      <ul className="list-disc space-y-1 pl-5">
        <li>Kimlik ve iletişim: ad, soyad, e-posta, telefon numarası</li>
        <li>Müşteri işlem: üyelik paketi, abonelik durumu, ödeme kayıtları (kart bilgisi saklanmaz)</li>
        <li>Fiziksel mekan güvenliği: turnike giriş kayıtları (tarih, saat, turnike)</li>
        <li>İşlem güvenliği: IP adresi, tarayıcı bilgisi, onay zaman damgaları</li>
        <li>Sağlık beyanı: yalnızca spora engel bir durumunuz olmadığına dair beyanınızın varlığı (sağlık verisi detayı tutulmaz)</li>
      </ul>
    </Section>
    <Section title="3. İşleme amaçları ve hukuki sebepler">
      <p>
        Verileriniz; üyelik sözleşmesinin kurulması ve ifası (KVKK m.5/2-c), hukuki yükümlülüklerin yerine getirilmesi
        (m.5/2-ç), salon güvenliğinin ve giriş kontrolünün sağlanması ile hizmet kalitesinin artırılması gibi meşru
        menfaatler (m.5/2-f) kapsamında işlenir. Sağlık beyanınıza ilişkin kayıt, açık rızanıza (m.6/2) dayanır.
      </p>
    </Section>
    <Section title="4. Aktarım">
      <p>
        Verileriniz yalnızca hizmetin sunulması için gerekli olduğu ölçüde; ödeme hizmet sağlayıcısı (Stripe), barındırma
        ve veritabanı hizmet sağlayıcıları (Vercel, Supabase) ve e-posta gönderim hizmeti (Resend) ile paylaşılır. Bu
        sağlayıcıların bir kısmı yurt dışında bulunduğundan aktarım KVKK m.9 kapsamında yapılır. [YURT DIŞI AKTARIM
        DAYANAĞINI HUKUK DANIŞMANINIZLA NETLEŞTİRİN.]
      </p>
    </Section>
    <Section title="5. Saklama süresi">
      <p>
        Veriler, üyelik süresince ve ilgili mevzuatta öngörülen zamanaşımı süreleri boyunca saklanır; süre sonunda silinir,
        yok edilir veya anonim hale getirilir.
      </p>
    </Section>
    <Section title="6. Haklarınız">
      <p>
        KVKK m.11 uyarınca verilerinizin işlenip işlenmediğini öğrenme, düzeltilmesini veya silinmesini isteme, itiraz etme
        ve zararın giderilmesini talep etme haklarına sahipsiniz. Başvurularınızı [E-POSTA / KEP ADRESİ] üzerinden
        iletebilirsiniz.
      </p>
    </Section>
    <Section title="7. Açık rıza">
      <p>
        Onay kutusunu işaretleyerek bu aydınlatma metnini okuduğunuzu ve sağlık beyanınıza ilişkin kaydın işlenmesine
        açık rıza verdiğinizi beyan edersiniz. Rızanızı dilediğiniz zaman geri alabilirsiniz.
      </p>
    </Section>
  </>
);

const HEALTH_TR = (
  <>
    <Section title="Beyan">
      <p>
        Pulse Fitness salonlarında spor yapmama engel olabilecek bir sağlık sorunum (kalp-damar hastalığı, yüksek tansiyon,
        astım, epilepsi, hamilelik, yakın zamanda geçirilmiş ameliyat vb.) bulunmadığını; böyle bir durum varsa doktorumdan
        spor yapabileceğime dair onay aldığımı beyan ederim.
      </p>
    </Section>
    <Section title="Sorumluluk">
      <p>
        Sağlık durumumda değişiklik olması halinde salon yönetimini bilgilendireceğimi, antrenmanlarımı kendi
        sorumluluğumda ve ekipmanları kullanım talimatlarına uygun şekilde yapacağımı kabul ederim. Beyanımın gerçeğe
        aykırı olmasından doğacak sonuçlardan [ŞİRKET UNVANI] sorumlu tutulamaz. [SORUMLULUK KAPSAMINI HUKUK
        DANIŞMANINIZLA NETLEŞTİRİN.]
      </p>
    </Section>
    <Section title="Kayıt">
      <p>
        Bu beyan yalnızca onayladığım tarih ve saatle birlikte kaydedilir; herhangi bir sağlık bilgisi veya rapor
        istenmez ve saklanmaz.
      </p>
    </Section>
  </>
);

const DISTANCE_SALES_EN = (
  <>
    <Section title="1. Parties">
      <p>
        <strong>Seller:</strong> [COMPANY NAME], [ADDRESS], MERSIS No: [MERSIS NO], Tax office/No: [TAX OFFICE / NO],
        E-mail: [E-MAIL], Phone: [PHONE].
      </p>
      <p>
        <strong>Buyer:</strong> the person who signs up to the Pulse Fitness membership system and buys a membership
        (the &ldquo;Member&rdquo;). The first name, last name and e-mail address given at sign-up apply.
      </p>
    </Section>
    <Section title="2. Subject">
      <p>
        This agreement sets out the rights and obligations of the parties for the sale and performance of the gym
        membership that the Member buys electronically on the Seller&rsquo;s website, in accordance with the Turkish
        Consumer Protection Law No. 6502 and the Regulation on Distance Contracts.
      </p>
    </Section>
    <Section title="3. Service and price">
      <p>
        The service covers unlimited entry to the gym for the chosen plan (monthly or yearly). The price of the plan is
        shown on the payment page, taxes included. Until the Member cancels it, the subscription renews automatically at
        the end of each period at the same price; the Member is informed of price changes before they take effect.
      </p>
    </Section>
    <Section title="4. Payment">
      <p>
        Payments are taken by credit or debit card through the Seller&rsquo;s payment provider (Stripe). The Seller does
        not store card details.
      </p>
    </Section>
    <Section title="5. Right of withdrawal">
      <p>
        The Member may withdraw within 14 days of the conclusion of the agreement without giving a reason. If the service
        has already been used within this period, the price of the time used may be deducted from the refund in accordance
        with the Regulation on Distance Contracts. [CLARIFY THE WITHDRAWAL AND REFUND TERMS WITH YOUR LEGAL ADVISER.]
        Notice of withdrawal can be sent to [E-MAIL].
      </p>
    </Section>
    <Section title="6. Cancellation and freezing">
      <p>
        The Member can cancel the subscription in the member panel at any time; the cancellation takes effect at the end
        of the paid period. Holders of a yearly plan can freeze their membership for the time stated in the panel; during
        a freeze nothing is charged and entry to the gym is not possible.
      </p>
    </Section>
    <Section title="7. Disputes">
      <p>
        Within the monetary limits announced by the Turkish Ministry of Trade, the consumer arbitration committees and
        consumer courts at the Member&rsquo;s place of residence have jurisdiction.
      </p>
    </Section>
    <Section title="8. Entry into force">
      <p>By accepting this agreement electronically at sign-up, the Member is deemed to have accepted all its terms.</p>
    </Section>
  </>
);

const KVKK_EN = (
  <>
    <Section title="1. Data controller">
      <p>
        Under the Turkish Personal Data Protection Law No. 6698 (&ldquo;KVKK&rdquo;), the data controller is [COMPANY
        NAME] ([ADDRESS]). Your personal data is processed as described below.
      </p>
    </Section>
    <Section title="2. Personal data processed">
      <ul className="list-disc space-y-1 pl-5">
        <li>Identity and contact: first name, last name, e-mail address, phone number</li>
        <li>Customer transactions: membership plan, subscription status, payment records (card details are not stored)</li>
        <li>Security of the premises: turnstile entry logs (date, time, turnstile)</li>
        <li>Transaction security: IP address, browser information, time stamps of consents</li>
        <li>Health declaration: only the fact that you declared no condition that prevents exercise (no health details are kept)</li>
      </ul>
    </Section>
    <Section title="3. Purposes and legal grounds">
      <p>
        Your data is processed to conclude and perform the membership agreement (KVKK Art. 5/2-c), to comply with legal
        obligations (Art. 5/2-ç) and for legitimate interests such as the security of the gym, entry control and better
        service (Art. 5/2-f). The record of your health declaration is based on your explicit consent (Art. 6/2).
      </p>
    </Section>
    <Section title="4. Transfer">
      <p>
        Your data is shared only as far as the service requires: with the payment provider (Stripe), the hosting and
        database providers (Vercel, Supabase) and the e-mail service (Resend). As some of these providers are located
        abroad, the transfer takes place under KVKK Art. 9. [CLARIFY THE BASIS FOR TRANSFERS ABROAD WITH YOUR LEGAL
        ADVISER.]
      </p>
    </Section>
    <Section title="5. Retention">
      <p>
        The data is kept for the duration of the membership and the limitation periods set by law; after that it is
        deleted, destroyed or made anonymous.
      </p>
    </Section>
    <Section title="6. Your rights">
      <p>
        Under KVKK Art. 11 you have the right to learn whether your data is processed, to have it corrected or deleted,
        to object and to claim compensation for damage. You can send your requests to [E-MAIL / REGISTERED E-MAIL
        ADDRESS].
      </p>
    </Section>
    <Section title="7. Explicit consent">
      <p>
        By ticking the box you declare that you have read this notice and give your explicit consent to the processing of
        the record of your health declaration. You can withdraw your consent at any time.
      </p>
    </Section>
  </>
);

const HEALTH_EN = (
  <>
    <Section title="Declaration">
      <p>
        I declare that I have no health problem that could prevent me from exercising at Pulse Fitness gyms
        (cardiovascular disease, high blood pressure, asthma, epilepsy, pregnancy, recent surgery and the like), or that,
        if I do, my doctor has confirmed that I may exercise.
      </p>
    </Section>
    <Section title="Responsibility">
      <p>
        I agree to inform the gym management if my state of health changes, and to train at my own responsibility and use
        the equipment according to its instructions. [COMPANY NAME] cannot be held responsible for the consequences of an
        untrue declaration. [CLARIFY THE SCOPE OF LIABILITY WITH YOUR LEGAL ADVISER.]
      </p>
    </Section>
    <Section title="Record">
      <p>
        Only the date and time at which I accept this declaration are recorded; no health information or report is
        requested or stored.
      </p>
    </Section>
  </>
);

const LEGAL_CONTENT: Record<Locale, Record<LegalDocumentId, ReactNode>> = {
  en: { "mesafeli-satis": DISTANCE_SALES_EN, kvkk: KVKK_EN, "saglik-beyani": HEALTH_EN },
  tr: { "mesafeli-satis": DISTANCE_SALES_TR, kvkk: KVKK_TR, "saglik-beyani": HEALTH_TR },
};

export const legalContent = (locale: Locale, id: LegalDocumentId) => LEGAL_CONTENT[locale][id];
