/** Kullanıcıya olduğu gibi gösterilebilecek hata. Diğer hatalar genel bir mesajla gizlenir. */
export class AppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppError";
  }
}

/** Yönetici yapılandırma eksikliği. Yönetim ekranlarında olduğu gibi gösterilir; kullanıcıya sadeleştirilir. */
export class ConfigError extends AppError {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export function userMessage(err: unknown, fallback = "Beklenmeyen bir hata oluştu. Lütfen tekrar dene."): string {
  if (err instanceof AppError) return err.message;
  return fallback;
}
