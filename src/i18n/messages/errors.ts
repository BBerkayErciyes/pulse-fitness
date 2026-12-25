// Separate from the other texts because global-error.tsx has to carry both languages.
export const enErrors = {
  title: "Something went wrong",
  code: "Error code: {digest}",
  text: "The page could not be loaded. Try again; if it keeps happening, come back in a few minutes.",
  appText: "The app could not be opened. Try again in a few seconds.",
  retry: "Try again",
};
export const trErrors: typeof enErrors = {
  title: "Bir şeyler ters gitti",
  code: "Hata kodu: {digest}",
  text: "Sayfa yüklenemedi. Tekrar dene; sorun sürerse birkaç dakika sonra yeniden gel.",
  appText: "Uygulama açılamadı. Birkaç saniye sonra tekrar dene.",
  retry: "Tekrar dene",
};
