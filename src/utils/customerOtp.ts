export const CUSTOMER_OTP_LENGTH = 8;

export function normalizeCustomerOtp(value: string): string {
  return value.replace(/\D/g, '').slice(0, CUSTOMER_OTP_LENGTH);
}

export function isValidCustomerOtp(value: string): boolean {
  return new RegExp(`^\\d{${CUSTOMER_OTP_LENGTH}}$`).test(value);
}

export function createSupabaseOtpVerificationRequest(
  email: string,
  token: string,
  anonKey: string,
): RequestInit {
  return {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, token, type: 'email' }),
  };
}
