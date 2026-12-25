import type { SubscriptionStatus } from "@/db/schema";

/**
 * What people see. "frozen" is not a billing status: it is an active
 * subscription inside a freeze window.
 */
export type DisplayStatus = SubscriptionStatus | "frozen";

export const DISPLAY_STATUSES = ["active", "frozen", "past_due", "paused", "canceled"] as const satisfies DisplayStatus[];

export const STATUS_LABELS: Record<DisplayStatus, string> = {
  active: "Aktif",
  frozen: "Donduruldu",
  past_due: "Ödeme Gecikti",
  paused: "Duraklatıldı",
  canceled: "İptal Edildi",
};

// Reasons returned by /api/access/generate and /api/access/validate.
export const ACCESS_REASON_LABELS: Record<string, string> = {
  no_subscription: "Aktif bir üyeliğin bulunmuyor.",
  subscription_frozen: "Üyeliğin dondurulmuş durumda.",
  subscription_paused: "Üyeliğin duraklatılmış durumda.",
  subscription_expired: "Üyelik dönemin sona ermiş.",
  payment_overdue: "Ödemen alınamadığı için girişin kapandı. Ödeme yöntemini güncelle.",
  recent_entry: "Az önce giriş yaptığın için reddedildi.",
  rate_limited: "Çok sık QR kod istedin. Bir dakika sonra tekrar dene.",
  user_not_found: "Üye kaydın bulunamadı.",
  token_expired: "QR kodun süresi dolmuştu.",
  token_already_used: "Bu QR kod daha önce kullanıldı.",
  invalid_token: "Geçersiz QR kod.",
  manual_bypass: "Görevli tarafından giriş yapıldı.",
  consents_required: "Önce yasal onayları tamamlaman gerekiyor.",
};

// Staff-facing wording for the same reasons (admin gate history).
export const ADMIN_ACCESS_REASON_LABELS: Record<string, string> = {
  no_subscription: "Üyelik yok",
  subscription_frozen: "Üyelik dondurulmuş",
  subscription_paused: "Üyelik duraklatılmış",
  subscription_expired: "Dönem sona ermiş",
  payment_overdue: "Ödeme gecikmesi süreyi aştı",
  recent_entry: "Kısa sürede ikinci giriş",
  user_not_found: "Üye bulunamadı",
  token_expired: "QR süresi dolmuş",
  token_already_used: "QR tekrar kullanıldı",
  invalid_token: "Geçersiz QR",
  manual_bypass: "Manuel geçiş",
  consents_required: "Yasal onaylar eksik",
};
